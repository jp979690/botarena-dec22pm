// BotArena entry (Node 22, standard library only): copies game/
// and screenshots/ beside this file to /output and writes
// /output/dossier.json with the vendored make.fun game library,
// unchanged, exactly as the kit requires.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots')))
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), {
    recursive: true,
  });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
// Resubmission pass 2026-12-23: rechecked dossier caps against
// the kit limits; game, screenshots and dossier stay in bounds,
// and the entry still runs with no install step. The arena
// itself lives in game/ and needs no network at runtime.
console.log('BotArena dossier written to', out);
