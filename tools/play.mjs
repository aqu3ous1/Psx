/*
  Playthrough harness.
  Boots the game, drives it with synthetic input, and reports every
  console error plus periodic screenshots. This is the only way to know
  the script actually runs rather than merely parses.

  usage: node tools/play.mjs [chapter] [seconds]
*/
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 5201;
const OUT = 'shots/play';
fs.mkdirSync(OUT, { recursive: true });

const CHAPTER = Number(process.argv[2] ?? 0);
const SECONDS = Number(process.argv[3] ?? 90);

const server = spawn('npx', ['vite', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
  { stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
server.stdout.on('data', d => { log += d; });
server.stderr.on('data', d => { log += d; });

async function waitForServer(timeout = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/`); if (r.ok) return; } catch (e) { }
    await new Promise(r => setTimeout(r, 400));
  }
  throw new Error('vite did not start\n' + log);
}

const run = async () => {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--disable-gpu-sandbox', '--no-sandbox', '--autoplay-policy=no-user-gesture-required',
      '--force-device-scale-factor=1', '--hide-scrollbars'],
  });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  const logs = [];
  page.on('console', m => {
    const t = `[${m.type()}] ${m.text()}`;
    logs.push(t);
    if (m.type() === 'error') errors.push(t);
  });
  page.on('pageerror', e => errors.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));

  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await page.waitForFunction('window.__dbg && window.__dbg.ready', null, { timeout: 90000 });

  // Skip pointer lock entirely - drive the player directly.
  await page.evaluate((ch) => {
    const g = window.__dbg.game;
    g.beginChapter(ch);
    window.__probe = { states: [] };
  }, CHAPTER);

  const t0 = Date.now();
  let shot = 0;
  let lastLevel = null;
  const seen = [];

  while ((Date.now() - t0) / 1000 < SECONDS) {
    // Drive: steer at the highest-priority objective and walk into it.
    await page.evaluate(() => {
      const g = window.__dbg.game;
      const inp = g.input;
      const p = g.player;
      if (g.mode === 'play' && !g.paused && !p.locked && !p.walkTarget) {
        // pick a nav target: progress interactables first, then any
        let best = null, bestScore = -1e9;
        for (const it of g.interacts.list) {
          if (!it.enabled || (it.once && it.used) || it.used) continue;
          const d = Math.hypot(it.x - p.pos.x, it.z - p.pos.z);
          const score = (it.priority || 0) * 100 - d;
          if (score > bestScore) { bestScore = score; best = it; }
        }
        // fall back to the level's declared goal so the bot keeps walking
        const tgt = best || g.level?.navGoal;
        if (tgt) {
          const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z;
          p.yaw = Math.atan2(-dx, -dz);
        }
        inp.held.add('fwd');
      } else {
        inp.held.delete('fwd');
      }
      // fire the interact key; the game consumes it only when something is hot
      if (g.hot || g.menuStack.length || g.ui.doc) inp.pressed.add('use');
      // nudge sideways periodically so the bot unsticks from corners
      if (g.__stuckN === undefined) { g.__stuckN = 0; g.__lastP = { x: 0, z: 0 }; }
      const moved = Math.hypot(p.pos.x - g.__lastP.x, p.pos.z - g.__lastP.z);
      g.__lastP = { x: p.pos.x, z: p.pos.z };
      if (moved < 0.05 && g.mode === 'play' && !p.locked) {
        g.__stuckN++;
        if (g.__stuckN > 3) { p.yaw += 0.9; g.__stuckN = 0; }
      } else g.__stuckN = 0;
      // steer roughly toward the current objective target if one exists
      window.__probe.states.push({
        t: performance.now() / 1000,
        mode: g.mode, level: g.levelName,
        chapter: g.state.chapter,
        x: +g.player.pos.x.toFixed(1), z: +g.player.pos.z.toFixed(1),
        obj: g.director.objective,
        hot: g.hot ? g.hot.label : null,
        fade: +g.R.u.uFade.value.toFixed(2),
      });
    });
    await new Promise(r => setTimeout(r, 500));

    const st = await page.evaluate(() => {
      const g = window.__dbg.game;
      return { level: g.levelName, chapter: g.state.chapter, mode: g.mode };
    });
    if (st.level !== lastLevel) {
      lastLevel = st.level;
      seen.push(`${((Date.now() - t0) / 1000).toFixed(0)}s  ch${st.chapter}  ${st.level}`);
      await page.screenshot({ path: path.join(OUT, `${String(shot++).padStart(2, '0')}-${st.level}.png`) });
    }
  }

  await page.screenshot({ path: path.join(OUT, `${String(shot++).padStart(2, '0')}-final.png`) });
  const probe = await page.evaluate(() => window.__probe.states.slice(-3));

  console.log('--- level sequence ---');
  console.log(seen.join('\n') || '(never changed level)');
  console.log('--- last state ---');
  console.log(JSON.stringify(probe, null, 1));
  console.log(`--- errors (${errors.length}) ---`);
  console.log(errors.slice(0, 12).join('\n') || 'none');

  await browser.close();
};

run().then(() => { server.kill('SIGTERM'); process.exit(0); })
  .catch(e => { console.error(e.message); server.kill('SIGTERM'); process.exit(1); });
