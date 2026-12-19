// PUSARAN hand-in (Node 22, standard library only). Copies the playable game/ and the
// screenshots/ beside this file to the output folder and writes dossier.json with the
// vendored make.fun library. Deterministic: it reads no clock, host, path or random source,
// so two runs write the same bytes.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts      (the grader uses /output)

import { cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: four screenshots of at most 256 KiB, a game folder of at most
// 993 entries and 48 MiB, paths of at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy one folder fresh, so a stale file from an earlier run never rides along. */
function copyFolder(name: string): void {
  rmSync(join(out, name), { recursive: true, force: true });
  cpSync(join(here, name), join(out, name), { recursive: true });
}

/** Files and folders under `dir`, counted the way the gate counts game/. */
function countEntries(dir: string): { entries: number; bytes: number } {
  let entries = 0, bytes = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    entries++;
    const p = join(dir, e.name);
    if (e.isDirectory()) { const sub = countEntries(p); entries += sub.entries; bytes += sub.bytes; }
    else bytes += statSync(p).size;
  }
  return { entries, bytes };
}

mkdirSync(out, { recursive: true });
copyFolder('game');
copyFolder('screenshots');

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const game = countEntries(join(out, 'game'));
  const shots = readdirSync(join(out, 'screenshots')).sort();
  console.log(`dossier.json ${dossier.byteLength} bytes · game/ ${game.entries} entries, ${game.bytes} bytes · screenshots ${shots.join(', ')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  process.exitCode = 1;
}
