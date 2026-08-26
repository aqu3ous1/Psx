import * as THREE from 'three';
import { bakeLights } from '../engine/light.js';
import { materialFor, renderOrderFor, MAT } from '../game/materials.js';

/*
  Turn a GroupSet into a lit, merged, drawable THREE.Group.
  One mesh per material - a whole exterior level lands in ~15 draw calls.
*/
export function assemble(G, {
  sky = 0x8e93b8, bounce = 0x2e2b3a, lights = [], occluders = null,
  ao = null, skyIntensity = 1, clamp = 2.2, minLight = 0, onProgress = null,
} = {}) {
  const group = new THREE.Group();
  const names = [];
  G.forEach((n) => names.push(n));
  names.forEach((name, i) => {
    const b = G.groups.get(name);
    const geo = b.toGeometry();
    const def = MAT[name] || {};
    // Emissive surfaces are their own light source; baking shadows onto a
    // lit window would be nonsense.
    if (!def.emissive || def.emissive < 1) {
      bakeLights(geo, {
        sky, ground: bounce, skyIntensity, lights, occluders, ao, clamp, minLight,
      });
    }
    const m = new THREE.Mesh(geo, materialFor(name));
    m.name = name;
    m.renderOrder = renderOrderFor(name);
    group.add(m);
    onProgress?.((i + 1) / names.length, name);
  });
  return group;
}
