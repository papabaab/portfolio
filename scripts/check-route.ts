// Flies the whole route and fails if the camera touches a component or jumps.
// Run: npx esbuild scripts/check-route.ts --bundle --platform=node --log-level=error | node
import * as THREE from 'three';
import { makeComponents } from '../src/scene/components';
import { cameraAt, distanceAt, GROUND, hop, LAST, LEGS, moment, STATIONS, travelled, way } from '../src/scene/route';

// Printed labels are drawn on a canvas, which does not exist here.
const pen: unknown = new Proxy(() => pen, { get: (_, k) => (k === 'canvas' ? {} : pen), set: () => true, apply: () => pen });
Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => pen }) } });

const assert = (ok: boolean, text: string) => { if (!ok) { console.error('FAIL', text); process.exitCode = 1; } };
let seed = 7;
const { all } = makeComponents(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
const points: THREE.Vector3[] = [];
for (const { group } of all) {
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o.name === 'spire') return; // the city is gone before the camera moves
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
  });
}
all.forEach(({ group }, i) => {
  const [b, [x, z], g] = [new THREE.Box3().setFromObject(group), STATIONS[i + 1], GROUND[i + 1]];
  const real = [b.min.x - x, b.max.x - x, b.min.z - z, b.max.z - z].map((v) => +v.toFixed(1));
  assert(real[0] >= g[0] - 0.1 && real[1] <= g[1] + 0.1 && real[2] >= g[2] - 0.1 && real[3] <= g[3] + 0.1, `station ${i + 1} covers ${real}, more than its GROUND`);
});
STATIONS.slice(1).forEach(([x, z], i) => {
  assert(Math.hypot(way(i, 1)[0] - x, way(i, 1)[1] - z) < 1e-6, `leg ${i} ends at its station`);
  assert(Math.abs(distanceAt(z) - travelled(i, 1)) < 1e-6, `distance at station ${i + 1}`);
});
assert(LEGS.length === LAST - 1, 'one leg per stop after the title');
// The crystal ball clears whatever stands on the track. Points are spread over every surface, 0.1 apart.
const solid = new Map<string, number>();
const [a, b, c, q] = [0, 0, 0, 0].map(() => new THREE.Vector3());
for (const { group } of all) group.traverse((o) => {
  if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o.name === 'spire') return;
  const { index, attributes: { position } } = o.geometry as THREE.BufferGeometry;
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    [a, b, c].forEach((v, j) => v.fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(o.matrixWorld));
    const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) * 10));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      q.copy(a).multiplyScalar(1 - (u + v) / n).addScaledVector(b, u / n).addScaledVector(c, v / n);
      const cell = `${Math.round(q.x * 10)},${Math.round(q.z * 10)}`;
      solid.set(cell, Math.max(solid.get(cell) ?? 0, q.y));
    }
  }
});
const [LOW, R] = [1.4, 0.68]; // how the ball flies over the open board, see createScene.ts
for (const leg of [0, 1, 2, 3, 4, 6]) { // the trips it makes; on leg 5 the phone flies instead
  let gap = { d: Infinity, at: 0 };
  for (let k = 0.04; k <= 0.9; k += 0.005) { // before and after that it stands over its own station
    const [height, share] = hop(leg, k);
    const y = Math.max(LOW, LOW + (height + R - LOW) * share);
    const [x, z] = way(leg, k);
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
      const top = solid.get(`${Math.round(x * 10) + i},${Math.round(z * 10) + j}`);
      if (top === undefined) continue;
      const d = Math.hypot(i / 10, j / 10, Math.max(0, y - top)) - R;
      if (d < gap.d) gap = { d, at: k };
    }
  }
  console.log('ball, leg', leg, 'closest', gap.d.toFixed(2), 'at', gap.at.toFixed(2));
  assert(gap.d > 0.08, `the ball touches a component on leg ${leg} at ${gap.at.toFixed(2)}`);
}
for (const [name, stretch] of [['desktop', 1], ['small', 1.2], ['phone', 1.5]] as const) {
  let last: THREE.Vector3 | undefined;
  let closest = { d: Infinity, at: 0 };
  let jump = { d: 0, at: 0 };
  for (let at = 0; at <= LAST; at += 0.005) {
    const eye = new THREE.Vector3(...cameraAt(at, stretch).eye);
    if (last && last.distanceTo(eye) > jump.d) jump = { d: last.distanceTo(eye), at };
    last = eye;
    for (const p of points) { const d = p.distanceTo(eye); if (d < closest.d) closest = { d, at }; }
  }
  console.log(name, 'closest', closest.d.toFixed(2), 'at', closest.at.toFixed(2), `(leg ${moment(closest.at).leg})`, 'biggest step', jump.d.toFixed(2), 'at', jump.at.toFixed(2));
  assert(closest.d > 0.45, `${name}: camera too close to a component at ${closest.at.toFixed(2)}`);
  assert(jump.d < 1, `${name}: camera jumps at ${jump.at.toFixed(2)}`);
}
