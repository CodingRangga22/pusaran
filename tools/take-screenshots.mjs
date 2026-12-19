// Render each shot in shots.json with headless Chrome from the game's own code and
// save raw PNGs to out-shots/. Then run tools/finish-screenshots.py to make the JPEGs,
// the 300 px previews and the contact sheet.
// Every shot is also loaded once more to read its text-fit report (ui-fit.js): any label
// that spills out of its panel, card or button, or runs into another, fails the run.
// Usage: node tools/take-screenshots.mjs [name ...] [--query "extra=1"] [--shots list.json] [--out dir] [--no-png]

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const game = join(root, 'game');
const oi = process.argv.indexOf('--out');
const outDir = oi >= 0 ? resolve(process.argv[oi + 1]) : join(root, 'out-shots');
mkdirSync(outDir, { recursive: true });
const args = process.argv.slice(2);
const qi = args.indexOf('--query');
const extra = qi >= 0 ? args[qi + 1] : '';
const si = args.indexOf('--shots');
const valueAt = new Set([qi + 1, si + 1, args.indexOf('--out') + 1].filter((i) => i > 0));
const names = args.filter((a, i) => !a.startsWith('--') && !valueAt.has(i));
const noPng = args.includes('--no-png');
const shots = JSON.parse(readFileSync(si >= 0 ? resolve(args[si + 1]) : join(root, 'shots.json'), 'utf8')).filter((s) => !names.length || names.some((n) => s.name.includes(n)));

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
let fitFails = 0;
const run = promisify(execFile);
for (const s of shots) {
  const url = `http://127.0.0.1:8765/index.html${s.query}${extra ? `&${extra}` : ''}`;
  const png = join(outDir, s.name.replace(/\.jpe?g$/, '.png'));
  const flags = ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', `--user-data-dir=${profile}`, '--window-size=1280,800', '--virtual-time-budget=20000'];
  if (!noPng) await run(chrome, [...flags, `--screenshot=${png}`, url], { timeout: 120000 });
  const { stdout } = await run(chrome, [...flags, '--dump-dom', url], { timeout: 120000, maxBuffer: 1 << 24 });
  const m = stdout.match(/<pre id="fit-report"[^>]*>([\s\S]*?)<\/pre>/);
  const problems = m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')) : null;
  if (!problems) { fitFails++; console.log(`FAIL ${s.name}: no fit report (the shot did not finish)`); continue; }
  if (problems.length) fitFails++;
  const a = stdout.match(/data-aircraft="([^"]*)"/);
  const box = a ? JSON.parse(a[1].replace(/&quot;/g, '"')) : null;
  const pv = stdout.match(/data-prev="([^"]*)"/);
  if (pv) console.log(`   last figure: ${pv[1].replace(/&quot;/g, '"')}`);
  // A shot that publishes the tail must have its brightest pixel there (tools/brightest-check.py).
  const prev = pv ? JSON.parse(pv[1].replace(/&quot;/g, '"')) : null;
  if (prev?.tail && !noPng && !/nosmoke/.test(s.query)) {
    writeFileSync(png.replace(/\.png$/, '.tail.json'), JSON.stringify(prev.tail));
    const r = await run('python', [join(root, 'tools', 'brightest-check.py'), png, String(prev.tail[0]), String(prev.tail[1])]).catch((e) => e);
    for (const line of String(r.stdout ?? '').trim().split('\n')) console.log(`   ${line}`);
    if (r.code) { if (!problems.length) fitFails++; problems.push({ text: 'brightest pixel', box: 'tail', why: 'not within 40 px of the tail', over: 0 }); }
  }
  const size = box ? ` · aircraft ${Math.round(box.w)}x${Math.round(box.h)} at ${Math.round(box.x)},${Math.round(box.y)}` : '';
  console.log(`${problems.length ? 'FAIL' : 'PASS'} ${s.name} <- ${s.query}${extra ? ` +${extra}` : ''} · overflow ${problems.length}${size}`);
  for (const p of problems.slice(0, 8)) console.log(`   "${p.text}" in ${p.box}: ${p.why}${p.over ? ` by ${p.over} px` : ''}`);
}
server.close();
console.log(`overflow assert: ${shots.length - fitFails}/${shots.length} shots clean`);
process.exitCode = fitFails ? 1 : 0;
