import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const PORT = 5205;
const server = spawn('npx', ['vite','preview','--port',String(PORT),'--host','127.0.0.1','--strictPort','--outDir','dist'], {stdio:['ignore','pipe','pipe']});
async function wait(t=40000){const t0=Date.now();while(Date.now()-t0<t){try{const r=await fetch(`http://127.0.0.1:${PORT}/`);if(r.ok)return;}catch(e){}await new Promise(r=>setTimeout(r,400));}throw new Error('no server');}
const run = async () => {
  await wait();
  const b = await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-sandbox','--no-sandbox']});
  const p = await b.newPage({viewport:{width:1280,height:720}});
  await p.goto(`http://127.0.0.1:${PORT}/`,{waitUntil:'load'});
  await p.waitForFunction('window.__dbg && window.__dbg.ready',null,{timeout:90000});
  for (const lvl of ['field_approach','town_ref','house_hall','bus_seat']) {
    await p.evaluate(n=>window.__dbg.preset(n), lvl);
    await new Promise(r=>setTimeout(r,1200));
    const stats = await p.evaluate(() => new Promise(res => {
      const g = window.__dbg.game;
      const t=[]; let last=performance.now(), n=0;
      const tick=()=>{const now=performance.now();t.push(now-last);last=now;n++;
        if(n<90) requestAnimationFrame(tick); else {
          t.sort((a,b)=>a-b);
          // Walk the scene: renderer.info reports only the last pass,
          // which is the fullscreen post quad.
          let meshes = 0, tris = 0, verts = 0;
          g.scene.traverse(o => {
            if (!o.isMesh || !o.geometry) return;
            meshes++;
            const gm = o.geometry;
            const c = gm.index ? gm.index.count : gm.attributes.position.count;
            tris += c / 3;
            verts += gm.attributes.position.count;
          });
          res({med:+t[45].toFixed(1), p90:+t[81].toFixed(1),
               meshes, tris: Math.round(tris), verts,
               texs: g.R.renderer.info.memory.textures});
        }};
      requestAnimationFrame(tick);
    }));
    console.log(`${lvl.padEnd(15)} median ${String(stats.med).padStart(5)}ms  p90 ${String(stats.p90).padStart(5)}ms  meshes ${String(stats.meshes).padStart(3)}  tris ${String(stats.tris).padStart(7)}  verts ${String(stats.verts).padStart(7)}  tex ${stats.texs}`);
  }
  await b.close();
};
run().then(()=>{server.kill('SIGTERM');process.exit(0);}).catch(e=>{console.error(e.message);server.kill('SIGTERM');process.exit(1);});
