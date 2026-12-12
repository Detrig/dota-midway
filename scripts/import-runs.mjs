import { readdir, readFile, writeFile } from 'node:fs/promises';

globalThis.window = globalThis;
await import('../catalog.js');
const game = globalThis.MIDWAY;
const cache = new URL('../.cache/', import.meta.url);
const read = (file) => readFile(new URL(file, cache), 'utf8');
const library = JSON.parse(await read('community-library.json'));
const source = 'https://midwaymadness.org';
const heroes = new Map(game.heroes.map((hero) => [hero.id, hero]));
const available = new Map(game.heroes.map((hero) => [hero.id, new Set([
  ...hero.items, ...hero.relics, ...hero.components, ...Object.values(hero.limited),
  ...game.shop.limited, ...game.shop.tools,
])]));
const souvenirIdsByName = new Map(Object.values(game.souvenirs).map(({ name, id }) => [name, id]));
const reports = {};
const seen = new Set();
const teamRuns = new Map();
const publicationPattern = /^[a-f0-9]{32}$/;

function addRun(match, { hero, slot, equipment, souvenirs }, partialSouvenirs = false) {
  const { difficulty, publication } = match;
  if (!Number.isInteger(difficulty) || difficulty < 3 || match.sample ||
      !publicationPattern.test(publication?.id || '') || !heroes.has(hero)) return;
  const pool = heroes.get(hero);
  const chosen = [...new Set(souvenirs.filter((id) => game.souvenirs[id]))];
  const buildEligible = difficulty >= 4 && chosen.some((id) => pool.main.includes(id) || pool.flex.includes(id));
  const stats = partialSouvenirs ? match.teammateStats : match.build.stats;
  const total = stats?.hero_damage;
  const boss = stats?.boss_damage;
  const minutes = match.seconds / 60;
  const damage = Number.isFinite(total) && total >= 0 && Number.isFinite(boss) && boss >= 0 &&
    Number.isFinite(minutes) && minutes > 0 ? { boss, perMinute: Math.round(total / minutes) } : undefined;
  if (!buildEligible && !damage) return;
  const listedGear = equipment.filter((id) => available.get(hero).has(id));
  const gear = listedGear.slice(0, 6);
  if (gear.length === 0) return;
  const identity = [match.matchId, match.endedAt, slot, hero].join('|');
  if (seen.has(identity)) return;
  seen.add(identity);
  const reportPath = '/en/publications/' + publication.id + '/';
  const url = source + reportPath + (slot === match.featured ? '' : '?slot=' + slot);
  (reports[hero] ??= []).push({
    difficulty, gear, souvenirs: chosen, url,
    ...(damage ? { damage } : {}),
    ...(damage && listedGear.length > gear.length ? { listedGear } : {}),
    ...(partialSouvenirs ? { partialSouvenirs } : {}),
    ...(gear.length < equipment.length ? { omittedItems: equipment.length - gear.length } : {}),
  });
}

for (const match of library.matches) {
  const { difficulty, publication } = match;
  const lineup = [...new Set((match.players || []).map(({ hero }) => hero))].sort();
  if (!match.sample && Number.isInteger(difficulty) && difficulty >= 3 &&
      lineup.length === 4 && match.players.length === 4 && lineup.every((hero) => heroes.has(hero)) &&
      publicationPattern.test(publication?.id || '')) {
    const key = [match.matchId, match.endedAt, ...lineup].join('|');
    const timing = match.bossTiming;
    const bossMs = timing?.state === 'verified' && timing.method?.startsWith('cogliacci_') && timing.durationMs > 0
      ? timing.durationMs : undefined;
    if (!teamRuns.has(key) || (!teamRuns.get(key).bossMs && bossMs)) {
      teamRuns.set(key, {
        lineup, difficulty, url: source + '/en/publications/' + publication.id + '/',
        ...(bossMs ? { bossMs } : {}),
      });
    }
  }
  if (match.build?.equipment && match.build?.souvenirs) addRun(match, match.build);
}

const byPublication = new Map(library.matches.filter((match) => match.publication)
  .map((match) => [match.publication.id, match]));
for (const file of await readdir(cache)) {
  const filename = file.match(/^community-([a-f0-9]{32})-slot([0-3])\.html$/);
  if (!filename) continue;
  const [, publication, slotText] = filename;
  const slot = Number(slotText);
  const match = byPublication.get(publication);
  const player = match?.players.find((person) => person.slot === slot);
  if (!player) continue;
  const html = await read(file);
  const header = html.match(/<section id="selected-report" data-report-hero="([0-3])" data-pb-hero="(\w+)" data-pb-difficulty="(\d+)"/);
  if (!header || Number(header[1]) !== slot || header[2] !== player.hero || Number(header[3]) !== match.difficulty) continue;
  const equipment = [...html.matchAll(/data-item="(item_[^"]+)" data-item-slot="(\d+)"/g)]
    .sort((a, b) => Number(a[2]) - Number(b[2])).map((entry) => entry[1]);
  const souvenirs = [...html.matchAll(/data-target="(item_dark_carnival_relic_[^"]+)"/g)].map((entry) => entry[1]);
  for (const [, name] of html.matchAll(/class="dmg-row-name">([^<]+)<\/span><span class="dmg-kind-badge" data-kind="souvenir"/g)) {
    const id = souvenirIdsByName.get(name.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&'));
    if (id) souvenirs.push(id);
  }
  const reportStats = html.match(/<dl class="stats">([\s\S]*?)<\/dl>/)?.[1] || '';
  const numericStat = (label) => {
    const value = reportStats.match(new RegExp('<dt>' + label + '</dt><dd>([\\d,]+)'))?.[1];
    return value == null ? undefined : Number(value.replace(/,/g, ''));
  };
  addRun({
    ...match,
    teammateStats: { hero_damage: numericStat('Damage'), boss_damage: numericStat('Boss damage') },
  }, { hero: player.hero, slot, equipment, souvenirs }, true);
}

const ordered = Object.entries(reports).sort(([a], [b]) => a.localeCompare(b));
const formatted = ordered.map(([hero, rows]) => '    ' + JSON.stringify(hero) + ': [\n' +
  rows.map((row) => '      ' + JSON.stringify(row)).join(',\n') + '\n    ]').join(',\n');
const matchCount = ordered.reduce((sum, [hero, rows]) => {
  const profile = heroes.get(hero);
  return sum + rows.filter(({ difficulty, souvenirs }) => difficulty >= 4 &&
    souvenirs.some((id) => profile.main.includes(id) || profile.flex.includes(id))).length;
}, 0);
const heroCount = ordered.filter(([hero, rows]) => {
  const profile = heroes.get(hero);
  return rows.some(({ difficulty, souvenirs }) => difficulty >= 4 &&
    souvenirs.some((id) => profile.main.includes(id) || profile.flex.includes(id)));
}).length;
const itemMatchCount = ordered.reduce((sum, [, rows]) => sum + rows.filter(({ damage }) => damage).length, 0);
const output = 'window.MIDWAY_RUNS = {\n' +
  '  "asOf": ' + JSON.stringify(library.asOf) + ',\n' +
  '  "source": ' + JSON.stringify(source + '/builds') + ',\n' +
  '  "matchCount": ' + matchCount + ',\n' +
  '  "heroCount": ' + heroCount + ',\n' +
  '  "itemMatchCount": ' + itemMatchCount + ',\n' +
  '  "teams": [\n' + [...teamRuns.values()].map((row) => '    ' + JSON.stringify(row)).join(',\n') + '\n  ],\n' +
  '  "heroes": {\n' + formatted + '\n  }\n};\n';
await writeFile(new URL('../run-builds.js', import.meta.url), output);
console.log({ asOf: library.asOf, buildReports: matchCount, itemReports: itemMatchCount, teamReports: teamRuns.size, heroes: heroCount });
