// Copy the USTH Hoa Lac campus export into the game (assets/campus/).
//   node tools/import-campus.mjs [source folder]
// The source is the campus project's web export (campus/export_web.py): campus.glb, scene.json,
// trees.json and trees.glb (the tree prototypes). Default: %USERPROFILE%/OneDrive/Documents/Campus Hoa Lac
// USTH/web. Run it again after a re-export; the game reads scene.json's "version" to bust the browser cache of
// the other files.
import { copyFileSync, mkdirSync, statSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';

const FILES = ['campus.glb', 'scene.json', 'trees.json', 'trees.glb'];
const src = resolve(process.argv[2] || join(homedir(), 'OneDrive', 'Documents', 'Campus Hoa Lac USTH', 'web'));
const dst = resolve(import.meta.dirname, '..', 'assets', 'campus');

for (const f of FILES) {
    try { statSync(join(src, f)); }
    catch { console.error(`missing ${join(src, f)}: nothing copied`); process.exit(1); }
}
mkdirSync(dst, { recursive: true });
for (const f of FILES) {
    copyFileSync(join(src, f), join(dst, f));
    console.log(`${f.padEnd(11)} ${(statSync(join(dst, f)).size / 1024).toFixed(0).padStart(6)} KiB`);
}
const scene = JSON.parse(readFileSync(join(dst, 'scene.json'), 'utf8'));
console.log(`version ${scene.version}, ${scene.buildings.length} buildings -> ${dst}`);
