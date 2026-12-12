import { readFile, writeFile } from 'node:fs/promises';
import { cdn, ranking, raw, revision } from './refresh.mjs';

const root = new URL('../', import.meta.url);
const cache = new URL('.cache/', root);
const read = (file) => readFile(new URL(file, cache), 'utf8');
const readJson = async (file) => JSON.parse(await read(file));
const unique = (values) => [...new Set(values)];

function parseFile(input, kind) {
  const pattern = /<!--[\s\S]*?-->|\/\/[^\r\n]*|#base\s+"[^"]*"|"(?:\\[\s\S]|[^"\\])*"|[{}\[\]=,]|[^\s{}\[\]=,"]+/g;
  const tokens = [...input.replace(/^\uFEFF/, '').matchAll(pattern)]
    .map(([token]) => token)
    .filter((token) => !token.startsWith('//') && !token.startsWith('<!--') && !token.startsWith('#base'));
  let cursor = 0;
  const decode = (token) => token?.startsWith('"')
    ? token.slice(1, -1).replace(/\\(["\\])/g, '$1').replace(/\\n/g, '\n') : token;

  function value() {
    const next = tokens[cursor++];
    if (next === '{') return record('}');
    if (next !== '[') return decode(next);
    const entries = [];
    while (cursor < tokens.length && tokens[cursor] !== ']') {
      if (tokens[cursor] === ',') cursor += 1;
      else entries.push(value());
    }
    cursor += 1;
    return entries;
  }
  function record(end) {
    const result = {};
    while (cursor < tokens.length && tokens[cursor] !== end) {
      const key = decode(tokens[cursor++]);
      if (['=', ',', '}'].includes(key) || key?.startsWith('[$')) continue;
      if (tokens[cursor] === '=') cursor += 1;
      result[key] = value();
    }
    if (end) cursor += 1;
    return result;
  }

  return kind === 'kv3' ? value() : record();
}

const htmlText = (html) => (html || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&')
  .replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').trim();

function parseRanking(html) {
  const stats = {};
  for (const [, row] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const name = htmlText(row.match(/<span class="truncate max-sm:max-w-\[29vw\]">([^<]+)<\/span>/)?.[1]);
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, cell]) => htmlText(cell));
    if (!name || cells.length < 6) continue;
    const score = Number(cells[0].replace('−', '-'));
    const winRate = Number.parseFloat(cells[1]);
    const pickRate = Number.parseFloat(cells[2]);
    if ([score, winRate, pickRate].every(Number.isFinite)) {
      const tier = score >= 6 ? 'S' : score >= 2.5 ? 'A' : score >= 0 ? 'B' : 'C';
      stats[name] = { score, winRate, pickRate, tier };
    }
  }
  return {
    stats,
    updated: html.match(/Updated (\d{1,2}) Dec, (\d{2}:\d{2}) UTC/)?.slice(1).join(' декабря, '),
  };
}

const files = [
  'pool.txt', 'rules.txt', 'mode-en.txt', 'spells-en.txt', 'addon-en.txt', 'heroes.txt',
  'abilities.txt', 'abilities-custom.txt', 'base-items.txt', 'items.txt', 'relics.txt',
  'augments.txt', 'souvenir-augments.txt', 'pak-index.txt', 'tier.html',
];
const [
  poolText, rulesText, modeText, spellText, addonText, heroesText,
  abilitiesText, customAbilitiesText, baseItemsText, itemsText, relicsText,
  augmentsText, souvenirAugmentsText, pakIndex, rankingHtml,
] = await Promise.all(files.map(read));
const [heroApi, itemApi, openItems] = await Promise.all([
  readJson('heroes-en.json'), readJson('item-list.json'), readJson('open-items.json'),
]);

const pool = parseFile(poolText, 'kv3');
const rules = parseFile(rulesText, 'kv3');
const shop = Object.values(rules).find((entry) => entry?.m_LimitedTimeOfferItems);
if (!shop) throw new Error('В файле игровой лавки не найдено ограниченное предложение.');
const localized = Object.fromEntries([spellText, modeText, addonText].flatMap((source) =>
  Object.entries(parseFile(source).lang?.Tokens || {}).map(([key, val]) => [key.toLowerCase(), val])));
const itemNames = Object.fromEntries(itemApi.result.data.itemabilities.map((row) => [row.name, row.name_loc]));
const baseItems = parseFile(baseItemsText).DOTAAbilities;
const modeItems = parseFile(itemsText).DOTAAbilities;
const rawSouvenirs = parseFile(relicsText).DOTAAbilities;
const abilityOverrides = { ...parseFile(abilitiesText).DOTAAbilities, ...parseFile(customAbilitiesText).DOTAAbilities };
const heroOverrides = parseFile(heroesText).DOTAHeroes;
const heroNames = Object.fromEntries(heroApi.result.data.heroes.map((row) =>
  [row.name, { name: row.name_loc, attribute: row.primary_attr }]));
const stats = parseRanking(rankingHtml);
const heroes = Object.values(pool).filter((entry) => entry?.m_sHeroName);
const contents = (group) => group?.m_vecItemNames ?? [];
const limited = contents(shop.m_LimitedTimeOfferItems);
const tools = [...contents(shop.m_LimitedTimeOfferAugmentUpgraders), ...contents(shop.m_LimitedTimeOfferAugmentCleansers)];
const limitedTargets = getLimitedTargets(shop.m_mapLimitedTimeOfferUpgrades);
const allRelics = new Set(heroes.flatMap((hero) => contents(hero.m_Antiques)));
const vpkPaths = new Set([...pakIndex.matchAll(/^(panorama\/images\/[^ ]+\.vtex_c) CRC:/gm)]
  .map(([, path]) => path));
const activeSouvenirs = new Set(heroes.flatMap((hero) =>
  [...contents(hero.m_Souvenirs), ...contents(hero.m_FlexSouvenirPool)]));
const starterHeroes = new Set(['bex','crystal_maiden','dark_seer','gyrocopter','hoodwink','kunkka','legion_commander','lina','shredder']);
const asNumber = (value) => /^\s*-?\d+(\.\d+)?\s*$/.test(value ?? '') ? Number(value) : undefined;
const localizedValue = (id, suffix = '') => localized[('dota_tooltip_ability_' + id + suffix).toLowerCase()];
const label = (id) => id.replace(/^(item_|npc_dota_hero_)/, '').replace(/_/g, ' ')
  .replace(/\b[a-z]/g, (c) => c.toUpperCase());

function getLimitedTargets(mapping = {}) {
  const result = {};
  for (const [source, entry] of Object.entries(mapping)) {
    for (const [hero, target] of Object.entries(entry.m_mapHeroToUpgrade || {})) {
      (result[hero] ??= {})[source] = target;
    }
  }
  return result;
}

function assetTexture(id, definition, type) {
  const texture = definition?.AbilityTextureName || id.replace(/^item_/, '');
  const kind = /\/spellicons\//.test(texture) || type === 'ability' ? 'spellicons' : 'items';
  const file = texture.replace(/^file:\/\/\{images\}\/(?:spellicons|items)\//, '')
    .replace(/^item_dark_carnival_game_mode\//, 'dark_carnival_game_mode/').replace(/\.png$/, '');
  const vpk = 'panorama/images/' + kind + '/' + file + '_png.vtex_c';
  const candidates = [cdn + (kind === 'spellicons' ? 'abilities' : 'items') + '/' + file + '.png'];
  if (kind === 'items' && file.includes('/')) {
    if (type !== 'souvenir') candidates.push(cdn + 'items/' + file.split('/').at(-1).replace(/^dc_/, '') + '.png');
  }
  return { candidates, vpk: vpkPaths.has(vpk) ? vpk : undefined };
}

function description(id, definition = {}) {
  const text = localizedValue(id, '_Description');
  if (!text) return undefined;
  const properties = definition.AbilityValues || {};
  const filled = text.replace(/%([a-zA-Z0-9_]+)%(%%)?/g, (original, key, percent) => {
    const value = properties[key] ?? definition[key];
    const actual = typeof value === 'object' ? value.value : value;
    return typeof actual === 'string' ? actual + (percent ? '%' : '') : '…' + (percent ? '%' : '');
  });
  return htmlText(filled.replace(/<br\s*\/?>/gi, '\n')).replace(/%%/g, '%');
}

const recipes = {};
for (const itemSet of [baseItems, modeItems]) {
  const touched = new Set();
  for (const definition of Object.values(itemSet)) {
    if (!definition?.ItemResult || !definition.ItemRequirements) continue;
    const result = definition.ItemResult;
    if (!touched.has(result)) recipes[result] = [];
    touched.add(result);
    for (const requirements of Object.values(definition.ItemRequirements)) {
      const parts = requirements.split(';').map((part) => part.trim().replace(/\*$/, ''))
        .filter((part) => part.startsWith('item_') && part !== result);
      if (parts.length) recipes[result].push({ parts, gold: asNumber(definition.ItemCost) });
    }
  }
}
for (const [key, information] of Object.entries(openItems)) {
  if (!recipes['item_' + key] && information.components?.length) {
    recipes['item_' + key] = [{ parts: information.components.map((id) => 'item_' + id) }];
  }
}
for (const [key, value] of Object.entries(modeItems)) {
  if (!value?._base || !key.startsWith('item_') || key.startsWith('item_recipe_') || recipes[key]) continue;
  if (recipes[value._base]) recipes[key] = recipes[value._base];
}

const itemCatalog = {};
const souvenirCatalog = {};
function addItem(id) {
  if (itemCatalog[id]) return;
  const definition = { ...baseItems[id], ...modeItems[id] };
  const neutral = id.replace(/^item_(dc_)?/, '');
  const fallback = openItems[id.slice(5)] || openItems[neutral];
  const craft = recipes[id];
  const name = localizedValue(id) || itemNames[id] || fallback?.dname || label(id);
  const texture = assetTexture(id, definition, 'item');
  const catalogEntry = {
    id, name, category: allRelics.has(id) || definition.IsAntique === '1' ? 'relic' : 'item',
    cost: asNumber(definition.ItemCost) ?? fallback?.cost ?? undefined,
    description: modeItems[id] ? description(id, definition) : undefined,
    recipes: craft,
    art: texture,
  };
  itemCatalog[id] = catalogEntry;
  for (const part of unique((craft || []).flatMap((route) => route.parts))) addItem(part);
}

for (const id of [...limited, ...tools, ...Object.values(limitedTargets).flatMap(Object.values)]) addItem(id);
const souvenirAugments = indexAffixes(parseFile(souvenirAugmentsText).DOTAAbilities);
const skillAugments = indexAffixes(parseFile(augmentsText).DOTAAbilities);
const sortedSouvenirs = [...activeSouvenirs].sort();
for (const id of sortedSouvenirs) {
  const def = rawSouvenirs[id];
  if (!def) throw new Error('Сувенир без определения: ' + id);
  souvenirCatalog[id] = {
    id, name: localizedValue(id) || label(id), cost: asNumber(def.ItemCost),
    description: description(id, def), art: assetTexture(id, def, 'souvenir'),
    augments: souvenirAugments[id] || [],
  };
}

function indexAffixes(source) {
  const result = {};
  for (const [id, row] of Object.entries(source)) {
    for (const [target, values] of Object.entries(row?.AbilityValues || {})) {
      if (typeof values !== 'object') continue;
      const effects = Object.entries(values).flatMap(([key, value]) => {
        if (typeof value !== 'string') return [];
        const levels = value.trim().split(/\s+/);
        if (!levels.length || levels.some((level) => !/^[-+]?\d+(\.\d+)?%?$/.test(level))) return [];
        const field = localizedValue(target, '_' + key)?.replace(/[%:]/g, '').trim();
        return [{ key, label: field || label(key), levels }];
      });
      if (effects.length) (result[target] ??= []).push({ id, effects });
    }
  }
  return result;
}

const profiles = heroes.map((entry) => {
  const baseId = entry.m_sHeroName;
  const id = baseId.slice(14);
  const known = heroNames[baseId];
  const name = known?.name || label(baseId);
  const ranking = stats.stats[name];
  if (!ranking) throw new Error('Герой без статистики: ' + name);
  const items = contents(entry.m_Items);
  const relics = contents(entry.m_Antiques);
  for (const item of [...items, ...relics]) addItem(item);
  const components = new Set();
  const addParts = (parent) => {
    for (const part of (recipes[parent] || []).flatMap((recipe) => recipe.parts)) {
      if (components.has(part)) continue;
      components.add(part);
      addParts(part);
    }
  };
  for (const item of [...items, ...relics]) addParts(item);
  const variants = Object.values(heroOverrides).filter((row) => row?.override_hero === baseId);
  const extraIds = variants.flatMap((row) => Object.entries(row)
    .filter(([key, value]) => /^Ability\d+$/.test(key) && value && !value.startsWith('special_bonus'))
    .map(([, value]) => value));
  const spellIds = unique([...Object.keys(skillAugments).filter((ability) =>
    ability.startsWith(id + '_') || (id === 'shredder' && ability.startsWith('timbersaw_'))), ...extraIds])
    .filter((ability) => skillAugments[ability]?.length || localizedValue(ability));
  const abilities = spellIds.map((ability) => ({
    id: ability,
    name: localizedValue(ability) || label(ability.replace(id + '_', '')),
    description: abilityOverrides[ability] ? description(ability, abilityOverrides[ability]) : undefined,
    art: assetTexture(ability, abilityOverrides[ability], 'ability'),
    augments: skillAugments[ability] || [],
  }));
  return {
    id, name, attribute: known?.attribute, starter: starterHeroes.has(id), ...ranking,
    portrait: { candidates: [cdn + 'heroes/' + id + '.png'], vpk: 'panorama/images/heroes/npc_dota_hero_' + id + '_png.vtex_c' },
    items, relics, components: [...components].filter((part) => !items.includes(part) && !relics.includes(part)),
    limited: limitedTargets[baseId] || {},
    main: contents(entry.m_Souvenirs), flex: contents(entry.m_FlexSouvenirPool), abilities,
  };
});

const weights = Object.fromEntries(Object.entries(shop.m_mapLimitedTimeSlotTypeToWeight || {})
  .map(([id, value]) => [id.replace('EDarkCarnivalLimitedTimeSlotType_', ''), Number(value)]));

function priceFromRecipe(item, visiting = new Set()) {
  if (item.cost > 0) return item.cost;
  if (visiting.has(item.id)) return undefined;
  const path = new Set([...visiting, item.id]);
  const totals = (item.recipes || []).flatMap((route) => {
    const parts = route.parts.map((id) => priceFromRecipe(itemCatalog[id], path));
    return parts.every(Number.isFinite) ? [parts.reduce((sum, price) => sum + price, route.gold || 0)] : [];
  });
  return totals.length ? Math.min(...totals) : item.cost;
}

for (const item of Object.values(itemCatalog)) item.cost = priceFromRecipe(item);

const game = {
  source: { revision, raw, ranking, build: 7029, steamBuild: 27331355, rankingAt: stats.updated || '11 декабря' },
  heroes: profiles, items: itemCatalog, souvenirs: souvenirCatalog,
  shop: { limited, tools, weights, discount: Number(shop.m_flLimitedTimeOfferPriceDiscount) },
};
if (profiles.length !== 31 || new Set(profiles.map((hero) => hero.id)).size !== 31) {
  throw new Error('Ожидался полный список из 31 героя, получено ' + profiles.length);
}
await writeFile(new URL('catalog.js', root), 'window.MIDWAY = ' + JSON.stringify(game) + ';\n');
console.log(JSON.stringify({
  heroes: profiles.length, souvenirs: sortedSouvenirs.length, items: Object.keys(itemCatalog).length,
  augments: profiles.reduce((sum, hero) => sum + hero.abilities.reduce((n, ability) => n + ability.augments.length, 0), 0),
  limited: limited.length, date: stats.updated,
  unmatchedNames: Object.values(itemCatalog).filter((item) => item.name === label(item.id)).map((item) => item.id),
  withoutTexture: [...Object.values(souvenirCatalog), ...Object.values(itemCatalog)].filter((item) => !item.art.vpk).map((item) => item.id),
}, null, 2));
