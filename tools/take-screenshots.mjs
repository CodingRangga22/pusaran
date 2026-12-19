// Render each shot in shots.json with headless Chrome from the game's own code and
// save raw PNGs to out-shots/. Then run tools/finish-screenshots.py to make the JPEGs,
// the 300 px previews and the contact sheet.
// Usage: node tools/take-screenshots.mjs [name ...] [--query "extra=1"]

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const game = join(root, 'game');
const outDir = join(root, 'out-shots');
mkdirSync(outDir, { recursive: true });
const args = process.argv.slice(2);
const qi = args.indexOf('--query');
const extra = qi >= 0 ? args[qi + 1] : '';
const names = args.filter((a, i) => !a.startsWith('--') && (qi < 0 || i !== qi + 1));
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).filter((s) => !names.length || names.some((n) => s.name.includes(n)));

const chromes = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'];
const chrome = chromes.find((c) => existsSync(c));
if (!chrome) throw new Error('no Chrome found');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = resolve(join(game, p));
  if (!file.startsWith(game + sep)) return void res.writeHead(403).end();
  try { if (!statSync(file).isFile()) throw 0; } catch { return void res.writeHead(404).end(); }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(8765, '127.0.0.1', ok));
const tmpRoot = process.env.PUSARAN_TMP ?? join(root, '..', 'flight-tmp');
mkdirSync(tmpRoot, { recursive: true });
const profile = mkdtempSync(join(tmpRoot, 'chrome-profile-'));
for (const s of shots) {
  const url = `http://127.0.0.1:8765/index.html${s.query}${extra ? `&${extra}` : ''}`;
  const png = join(outDir, s.name.replace(/\.jpe?g$/, '.png'));
  await promisify(execFile)(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', `--user-data-dir=${profile}`, '--window-size=1280,800', '--virtual-time-budget=20000', `--screenshot=${png}`, url], { timeout: 120000 });
  console.log(`shot ${s.name} <- ${s.query}${extra ? ` +${extra}` : ''}`);
}
server.close();
