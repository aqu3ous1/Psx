/*
  Focused navigation probe.
  Places the player at a start point, walks a heading for N seconds, and
  reports the path. Used to prove a specific route is physically
  walkable, which a wandering bot cannot establish.

  usage: node tools/probe.mjs <level> <x> <z> <yaw> <seconds> [torch]
*/
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 5203;
const [level, sx, sz, yaw, secs] = process.argv.slice(2);

const server = spawn('npx',
  ['vite', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort', '--outDir', 'dist'],
  { stdio: ['ignore', 'pipe', 'pipe'] });

async function waitForServer(t = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < t) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/`); if (r.ok) return; } catch (e) { }
    await new Promise(r => setTimeout(r, 400));
  }
  throw new Error('server did not start');
}

const run = async () => {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--disable-gpu-sandbox', '--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await page.waitForFunction('window.__dbg && window.__dbg.ready', null, { timeout: 90000 });

  await page.evaluate(async ([lvl, x, z, y]) => {
    const g = window.__dbg.game;
    await g.loadLevel(lvl, lvl === 'house' ? { lightsOn: false } : {});
    g.mode = 'play';
    g.paused = false;
    g.closeAllMenus();
    g.R.u.uFade.value = 0;
    // all doors open, so the probe tests the route not the puzzle
    if (g.level.doors) for (const d of g.level.doors) g.level.openDoor(d.id);
    g.player.teleport(x, z, y);
    window.__path = [];
  }, [level, Number(sx), Number(sz), Number(yaw)]);

  const N = Math.round(Number(secs) * 4);
  for (let i = 0; i < N; i++) {
    await page.evaluate((y) => {
      const g = window.__dbg.game;
      g.player.yaw = y;
      g.input.held.add('fwd');
      const p = g.player.pos;
      window.__path.push([+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]);
    }, Number(yaw));
    await new Promise(r => setTimeout(r, 250));
  }

  const path = await page.evaluate(() => window.__path);
  // print every 4th sample
  console.log(`probe ${level} from (${sx},${sz}) yaw ${yaw} for ${secs}s`);
  for (let i = 0; i < path.length; i += 4) {
    console.log(`  ${String(i / 4).padStart(3)}s  x=${String(path[i][0]).padStart(7)}  y=${String(path[i][1]).padStart(7)}  z=${String(path[i][2]).padStart(7)}`);
  }
  const last = path[path.length - 1];
  console.log(`  END   x=${last[0]}  y=${last[1]}  z=${last[2]}`);
  if (errs.length) console.log('ERRORS: ' + errs.join('\n'));
  await browser.close();
};

run().then(() => { server.kill('SIGTERM'); process.exit(0); })
  .catch(e => { console.error(e.message); server.kill('SIGTERM'); process.exit(1); });
