/*
  Screenshot harness.
  Boots the dev server, drives the game from the page's debug hook and
  writes PNGs to shots/. This is how the art gets reviewed - reading the
  shader source tells you nothing about whether a scene actually looks
  frightening.

  usage: node tools/shot.mjs <preset> [preset...]
*/
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 5199;
const OUT = 'shots';
fs.mkdirSync(OUT, { recursive: true });

const presets = process.argv.slice(2);
const WIDTH = Number(process.env.SHOT_W || 960);
const HEIGHT = Number(process.env.SHOT_H || 540);

const server = spawn('npx', ['vite', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOut = '';
server.stdout.on('data', d => { serverOut += d; });
server.stderr.on('data', d => { serverOut += d; });

async function waitForServer(timeout = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/`);
      if (r.ok) return true;
    } catch (e) { /* not up yet */ }
    await new Promise(r => setTimeout(r, 400));
  }
  throw new Error('vite did not start:\n' + serverOut);
}

const run = async () => {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
    args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--disable-gpu-sandbox', '--no-sandbox', '--force-device-scale-factor=1',
      '--disable-lcd-text', '--hide-scrollbars',
    ],
  });
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  const logs = [];
  page.on('console', m => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', e => logs.push(`[pageerror] ${e.message}\n${e.stack || ''}`));

  const qs = process.env.SHOT_QS || '';
  await page.goto(`http://127.0.0.1:${PORT}/${qs}`, { waitUntil: 'load' });

  // wait for the debug hook
  try {
    await page.waitForFunction('window.__dbg && window.__dbg.ready', null, { timeout: 60000 });
  } catch (e) {
    console.log('--- console ---\n' + logs.join('\n'));
    await page.screenshot({ path: path.join(OUT, 'ERROR.png') });
    throw new Error('game never signalled ready');
  }

  const list = presets.length ? presets : await page.evaluate('window.__dbg.presets()');
  for (const name of list) {
    const ok = await page.evaluate((n) => window.__dbg.preset(n), name);
    if (!ok) { console.log(`  ! unknown preset ${name}`); continue; }
    // let a few frames render so animated material settles
    await page.evaluate(() => window.__dbg.settle(12));
    await new Promise(r => setTimeout(r, 350));
    const file = path.join(OUT, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(`  > ${file}`);
  }

  const errs = logs.filter(l => l.startsWith('[error]') || l.startsWith('[pageerror]'));
  if (errs.length) console.log('--- errors ---\n' + errs.join('\n'));
  else console.log('no console errors');

  await browser.close();
};

run()
  .then(() => { server.kill('SIGTERM'); process.exit(0); })
  .catch(e => { console.error(e.message); server.kill('SIGTERM'); process.exit(1); });
