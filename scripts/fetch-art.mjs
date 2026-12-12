import { access, mkdir, writeFile } from 'node:fs/promises';
import { cdn, fetchBytes } from './refresh.mjs';

globalThis.window = globalThis;
await import('../catalog.js');
const game = globalThis.MIDWAY;
const output = new URL('../assets/', import.meta.url);
const archive = 'https://huggingface.co/datasets/Sqls1/dota2-images/resolve/main/';
const assets = new Map();

function add(id, art, type) {
  const match = art?.vpk?.replace(/\.vtex_c$/, '.png');
  const fromArchive = match ? [archive + match] : [];
  const original = art?.candidates || [];
  const urls = type === 'hero' ? [...original, ...fromArchive] : [...fromArchive, ...original];
  if (/^item_recipe_/.test(id)) urls.push(cdn + 'items/recipe.png');
  if (id.startsWith('item_dc_')) urls.push(cdn + 'items/' + id.slice(8) + '.png');
  assets.set(id + '.png', [...new Set(urls)]);
}

for (const hero of game.heroes) {
  add('hero-' + hero.id, hero.portrait, 'hero');
  for (const ability of hero.abilities) add(ability.id, ability.art, 'ability');
}
for (const item of Object.values(game.items)) add(item.id, item.art, 'item');
for (const souvenir of Object.values(game.souvenirs)) add(souvenir.id, souvenir.art, 'souvenir');

assets.set('carnival.png', [
  'https://clan.fastly.steamstatic.com/images/3703047/22899be7a400f1b3da2bf9b0f267e93a4566c922.png',
]);
assets.set('dota-logo.png', [archive + 'panorama/images/topbar/dota_logo_simple_psd.png']);

await mkdir(output, { recursive: true });
const queue = [...assets];
const missing = [];
let found = 0;
async function worker() {
  while (queue.length) {
    const [file, urls] = queue.shift();
    const destination = new URL(file, output);
    try {
      await access(destination);
      found += 1;
      continue;
    } catch {
      // Only missing assets are fetched on subsequent runs.
    }
    let downloaded = false;
    for (const url of urls) {
      try {
        const image = await fetchBytes(url, 10000);
        const png = image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
        if (!png || image.length < 200) continue;
        await writeFile(destination, image);
        downloaded = true;
        found += 1;
        break;
      } catch {
        // Try the same game asset from the next source.
      }
    }
    if (!downloaded) missing.push(file);
    const processed = found + missing.length;
    if (processed % 100 === 0) console.log(processed + ' / ' + assets.size);
  }
}
await Promise.all(Array.from({ length: 14 }, worker));
const report = { downloaded: found, total: assets.size, missing: missing.sort() };
await writeFile(new URL('../.cache/asset-report.json', import.meta.url), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (missing.length) process.exitCode = 1;
