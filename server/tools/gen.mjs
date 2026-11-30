/* Makes the game's physics.js importable by the Worker.
   physics.js is a plain browser script that hangs BLB_PHYSICS on `window`;
   Workers run ES modules and allow no eval, so it is wrapped at build time:
   a local `window` object, the file as it is, and an export. The wave field
   and the tile sim inside it are pure numbers, so the server runs the exact
   same sea as the game. Run before `wrangler dev` / `wrangler deploy`. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '../../physics.js'), 'utf8');
mkdirSync(join(here, '../src/gen'), { recursive: true });
writeFileSync(join(here, '../src/gen/physics.js'),
  '// GENERATED from ../../physics.js by tools/gen.mjs — do not edit\n' +
  'const window = {};\n' + src + '\nexport default window.BLB_PHYSICS;\n');
console.log('src/gen/physics.js', (src.length / 1024).toFixed(1) + ' KB');
