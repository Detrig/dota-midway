import { mkdir, writeFile } from 'node:fs/promises';

export const revision = '36a7355f7275e2cde0d4a96a35a610b21ade9af8';
export const raw = 'https://raw.githubusercontent.com/SteamTracking/GameTracking-Dota2/' + revision;
export const ranking = 'https://dotacounterpick.com/midway-of-madness';
export const cdn = 'https://cdn.steamstatic.com/apps/dota2/images/dota_react/';
const mode = raw + '/game/dota/pak01_dir/';
const addon = raw + '/game/dota_addons/dark_carnival/';
const cache = new URL('../.cache/', import.meta.url);

const inputs = {
  'pool.txt': mode + 'scripts/dark_carnival_game_mode_item_pool.vdata',
  'rules.txt': mode + 'scripts/dark_carnival_game_mode.vdata',
  'mode-en.txt': mode + 'resource/localization/dark_carnival_game_mode_english.txt',
  'spells-en.txt': mode + 'resource/localization/abilities_english.txt',
  'addon-en.txt': addon + 'resource/addon_english.txt',
  'heroes.txt': addon + 'scripts/npc/npc_heroes_custom.txt',
  'base-heroes.txt': mode + 'scripts/npc/npc_heroes.txt',
  'abilities.txt': addon + 'scripts/npc/npc_abilities_override.txt',
  'abilities-custom.txt': addon + 'scripts/npc/npc_abilities_custom.txt',
  'items.txt': addon + 'scripts/npc/npc_items_custom.txt',
  'base-items.txt': mode + 'scripts/npc/items.txt',
  'relics.txt': addon + 'scripts/npc/npc_items_relics.txt',
  'augments.txt': addon + 'scripts/npc/npc_items_affixes.txt',
  'souvenir-augments.txt': addon + 'scripts/npc/npc_items_souvenir_affixes.txt',
  'pak-index.txt': raw + '/game/dota/pak01_dir.txt',
  'tier.html': ranking,
  'heroes-en.json': 'https://www.dota2.com/datafeed/herolist?language=english',
  'item-list.json': 'https://www.dota2.com/datafeed/itemlist?language=english',
  'open-items.json': 'https://raw.githubusercontent.com/odota/dotaconstants/master/build/items.json',
};

export async function fetchBytes(url, timeout = 20000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error(response.status + ' ' + new URL(url).hostname);
  return Buffer.from(await response.arrayBuffer());
}

if (process.argv[1]?.endsWith('refresh.mjs')) {
  await mkdir(cache, { recursive: true });
  const targets = Object.entries(inputs).filter(([filename]) =>
    process.argv.length <= 2 || process.argv.includes(filename));
  const results = await Promise.allSettled(targets.map(async ([filename, url]) => {
    const data = await fetchBytes(url, 45000);
    await writeFile(new URL(filename, cache), data);
    console.log(filename, data.byteLength);
  }));
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      console.error(targets[index][0], result.reason.message);
      process.exitCode = 1;
    }
  }
}
