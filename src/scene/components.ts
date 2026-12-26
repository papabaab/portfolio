import * as THREE from 'three';
import { makeCanvas } from './studio';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { can, CODES, coil, COPPER, DARK_METAL, etched, Finish, finishMaterial, GOLD, label, leg, NYLON, paint, PLASTIC, resistor, STEEL, tiny, toroid, wires } from './parts';
import { STATIONS } from './route';

// The parts of the motherboard. Each is built round the spot where the robot, window or phones appear,
// with its landing surface at TOP and anything tall kept to the sides or behind.
export const TOP = 0.55;

export interface Component {
  group: THREE.Group;
  /** t: seconds; on: 0 asleep to 1 awake; show: how present its own display is (the city) */
  update: (t: number, on: number, show: number) => void;
}

const { PI } = Math;
type V3 = [number, number, number];
const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
const slab = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
const drum = (r: number, h: number, x: number, y: number, z: number, r2 = r) => new THREE.CylinderGeometry(r2, r, h, 40).translate(x, y, z).toNonIndexed();
const hoop = (r: number, t: number, x: number, y: number, z: number) => new THREE.TorusGeometry(r, t, 8, 64).rotateX(PI / 2).translate(x, y, z).toNonIndexed();
/** Flat plate with round holes. */
const plate = (w: number, d: number, h: number, y: number, holes: V3[], corner = 0.35) => {
  const s = new THREE.Shape();
  const [a, b] = [w / 2, d / 2];
  s.moveTo(-a + corner, -b); s.lineTo(a - corner, -b); s.lineTo(a, -b + corner); s.lineTo(a, b - corner); s.lineTo(a - corner, b); s.lineTo(-a + corner, b); s.lineTo(-a, b - corner); s.lineTo(-a, -b + corner); s.closePath();
  for (const [x, z, r] of holes) s.holes.push(new THREE.Path().absarc(x, -z, r, 0, PI * 2));
  return new THREE.ExtrudeGeometry(s, { depth: h - 0.06, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 40 }).rotateX(-PI / 2).translate(0, y + 0.03, 0);
};
/** Curved fan blades between two radii. */
const blades = (r0: number, r1: number, n: number, y: number) => {
  const one = new THREE.PlaneGeometry(1, 1, 8, 5);
  const p = one.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i) + 0.5, p.getY(i)];
    const r = r0 + (r1 - r0) * u;
    const a = v * (PI * 1.5) / n + u * 0.45;
    p.setXYZ(i, Math.cos(a) * r, y - v * 0.3, Math.sin(a) * r);
  }
  one.computeVertexNormals();
  return mergeGeometries(Array.from({ length: n }, (_, i) => one.clone().rotateY((i / n) * PI * 2)));
};

export function makeComponents(rand: () => number) {
  const dark = DARK_METAL;
  const black: Finish = ['#0d0f11', 0, 0.55];
  const shell: Finish = ['#1b1e21', 0, 0.48]; // moulded plastic
  const cast: Finish = ['#8b9399', 1, 0.5]; // cast aluminium
  const metal = STEEL;
  const resin: Finish = ['#0a2a20', 0, 0.36]; // green circuit board
  const mirror = new THREE.MeshStandardMaterial({ color: '#d3d8db', roughness: 0.07, metalness: 1 });
  const blade = new THREE.MeshStandardMaterial({ color: '#1d2226', roughness: 0.34, side: THREE.DoubleSide });

  const real = finishMaterial(); // gold, copper, wiring: see parts.ts
  const put = (parts: THREE.BufferGeometry[], x: number, y: number, z: number, turn = 0) => parts.map((g) => g.rotateY(turn).translate(x, y, z));

  const start = () => {
    const group = new THREE.Group();
    const glow = new THREE.MeshBasicMaterial({ color: '#1699E5' });
    const add = (m: THREE.Material | Finish, ...g: THREE.BufferGeometry[]) => {
      const painted = Array.isArray(m) ? g.map((x) => paint(x, m)) : m === real ? g : g.map((x) => { const y = x.index ? x.toNonIndexed() : x; y.deleteAttribute('uv'); return y; });
      const mesh = new THREE.Mesh(mergeGeometries(painted), Array.isArray(m) ? real : m);
      group.add(mesh);
      return mesh;
    };
    const wake = (on: number, more = 0) => glow.color.set('#1699E5').multiplyScalar(0.06 + on * (1.1 + more));
    return { group, glow, add, wake };
  };
  const words = (w: number, d: number, finish: Finish, text: string[], size: number, x: number, y: number, z: number) => etched(w, d, finish, text, size).translate(x, y, z);
  /** Large chip for the robot or phones to stand on. */
  const pad = (add: ReturnType<typeof start>['add'], glow: THREE.Material, w: number, text: string[]) => {
    const lid: Finish = ['#20252a', 1, 0.44];
    add(real, paint(box(w, 0.3, w, 0, 0.21, 0, 0.05), PLASTIC), paint(box(w - 0.5, 0.2, w - 0.5, 0, 0.44, 0, 0.06), lid),
      words(1.5, 0.6, lid, text, 0.13, -w / 2 + 1.1, TOP - 0.008, -w / 2 + 0.68), words(1, 0.2, lid, ['MADE FOR LEARNING'], 0.075, w / 2 - 0.85, TOP - 0.008, w / 2 - 0.42),
      ...[0, 1, 2, 3].flatMap((s) => Array.from({ length: 20 }, (_, i) => leg(0.085, 0.2, 0.26, GOLD).map((g) => g.translate((i - 9.5) * 0.158, 0, w / 2 - 0.01).rotateY((s * PI) / 2)))).flat());
    add(glow, hoop(1.02, 0.014, 0, TOP, 0));
  };

  const cooler = (): Component => {
    const { group, glow, add, wake } = start();
    add(shell, plate(6.4, 6.4, 0.34, 0.16, [[0, 0, 2.9]]), drum(0.98, 0.5, 0, 0.28, 0, 0.94));
    add(black, slab(6, 0.1, 6, 0, 0.06, 0));
    add(metal, ...[1, -1].flatMap((a) => [1, -1].map((b) => drum(0.16, 0.12, a * 2.75, 0.52, b * 2.75))));
    add(shell, ...[0, 1, 2].map((i) => slab(0.12, 0.05, 5.8, 0, 0.13, 0).rotateY((i * PI) / 3)));
    add(real, ...[1, -1].flatMap((a) => [1, -1].map((b) => paint(box(1, 0.05, 1, a * 2.62, 0.5, b * 2.62, 0.02), ['#26292c', 0, 0.8]))),
      words(1.1, 0.3, shell, ['TINKER FLOW 120'], 0.12, 0.1, 0.5335, 0.4));
    add(glow, hoop(2.84, 0.018, 0, 0.42, 0), hoop(0.8, 0.014, 0, TOP - 0.01, 0));
    const rotor = add(blade, blades(0.95, 2.72, 9, 0.32));
    // Heatsink tower beside it, joined by heat pipes
    const fins = Array.from({ length: 30 }, (_, i) => slab(2.1, 0.022, 4.2, 5.4, 0.62 + i * 0.073, -1.2));
    add(['#7c858c', 1, 0.42], ...fins);
    add(dark, box(2.3, 0.5, 4.4, 5.4, 0.3, -1.2), box(2.2, 0.1, 4.3, 5.4, 2.82, -1.2));
    add(real, words(1.5, 0.7, dark, ['TINKER COOL', '120 MM'], 0.2, 5.5, 2.8725, 0.3), ...[-2.5, -1.6, -0.7, 0.2].flatMap((z) => [4.9, 5.9].map((x) => paint(drum(0.095, 0.1, x, 2.9, z, 0.07), COPPER))));
    add(real, ...[-2.5, -1.6, -0.7, 0.2].map((z) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[3.0, 0.24, z], [4.1, 0.26, z], [4.75, 0.5, z], [4.9, 1.2, z], [4.9, 2.9, z]].map((q) => new THREE.Vector3(...(q as V3)))), 30, 0.095, 12), COPPER)),
      paint(box(2.36, 0.14, 4.46, 5.4, 0.1, -1.2), COPPER),
      ...wires([[-2.9, 0.3, 2.2], [-3.5, 0.34, 2.3], [-4, 0.12, 1.6], [-4.45, 0.2, 0.6]], ['#17181a', '#d8342b', '#f2c21c', '#2f6fd0']),
      paint(box(0.62, 0.34, 0.5, -4.45, 0.18, 0.4), NYLON), ...[-0.18, -0.06, 0.06, 0.18].map((x) => paint(slab(0.05, 0.2, 0.05, -4.45 + x, 0.4, 0.4), GOLD)),
      ...[1, -1].flatMap((a) => [1, -1].map((b) => paint(drum(0.09, 0.06, a * 2.75, 0.6, b * 2.75), GOLD))));
    let angle = 0;
    let last = 0;
    return { group, update: (t, on) => { angle -= Math.min(0.1, Math.max(0, t - last)) * (0.4 + on * 7); last = t; rotor.rotation.y = angle; wake(on); } };
  };

  const memory = (): Component => {
    const { group, glow, add, wake } = start();
    pad(add, glow, 3.5, ['MEMORY HUB', 'DKR-2010-VT']);
    const lights: THREE.MeshStandardMaterial[] = [];
    [-2.75, -3.6, -4.45, -5.3].forEach((z, i) => {
      add(black, box(9.6, 0.36, 0.34, 0, 0.18, z));
      add(NYLON, box(0.2, 0.75, 0.3, -4.75, 0.4, z), box(0.2, 0.75, 0.3, 4.75, 0.4, z), box(0.3, 0.1, 0.24, -4.68, 0.78, z), box(0.3, 0.1, 0.24, 4.68, 0.78, z));
      add(real, paint(slab(9, 1.7, 0.07, 0, 1.145, z), resin), ...Array.from({ length: 72 }, (_, k) => paint(slab(0.078, 0.24, 0.078, (k - 35.5) * 0.122, 0.48, z), GOLD)));
      const stand = (g: THREE.BufferGeometry, x: number, y: number) => g.rotateX(PI / 2).translate(x, y, z); // facing us
      if (i % 2) {
        // Module in a brushed metal jacket, with a frosted light strip on top
        const jacket: Finish = i === 1 ? ['#30363b', 1, 0.36] : ['#9aa3a9', 1, 0.34];
        const steps = new THREE.Shape();
        ([[-4.45, 0.72], [4.45, 0.72], [4.45, 1.75], [3.9, 2.02], [1.4, 2.02], [1.15, 1.9], [-1.15, 1.9], [-1.4, 2.02], [-3.9, 2.02], [-4.45, 1.75]] as [number, number][]).forEach(([x, y], n) => (n ? steps.lineTo(x, y) : steps.moveTo(x, y)));
        const side = () => new THREE.ExtrudeGeometry(steps, { depth: 0.05, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2 });
        add(real, paint(side().translate(0, 0, z + 0.07), jacket), paint(side().translate(0, 0, z - 0.12), jacket),
          ...Array.from({ length: 9 }, (_, k) => paint(new THREE.BoxGeometry(0.05, 0.72, 0.016).rotateZ(-0.5).translate(1.7 + k * 0.17, 1.35, z + 0.139), ['#0c0e10', 0.6, 0.5])),
          label(2.6, 0.7, jacket, (g) => { g.globalAlpha = 0.8; g.font = '700 0.34px "Chakra Petch", Arial, sans-serif'; g.fillText('TINKER', 0.1, 0.24); g.globalAlpha = 0.6; g.font = '600 0.13px "Chakra Petch", Arial, sans-serif'; g.fillText('DDR5  6000  CL30  2 x 16 GB', 0.11, 0.53); }).rotateX(PI / 2).translate(-2.7, 1.35, z + 0.1395));
        for (let k = 0; k < 8; k++) {
          const m = new THREE.MeshStandardMaterial({ color: '#c8d4da', roughness: 0.55, emissive: '#1699E5' });
          const bar = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.1, 0.13, 2, 0.03), m);
          bar.position.set((k - 3.5) * 1.02, 2.03 - (Math.abs(k - 3.5) < 1.2 ? 0.1 : 0), z - 0.005);
          lights.push(m);
          group.add(bar);
        }
      } else {
        add(real, ...Array.from({ length: 8 }, (_, k) => {
          const x = (k - 3.5) * 1.08;
          return [
            paint(box(0.8, 0.98, 0.13, x, 1.4, z + 0.09, 0.02), PLASTIC), paint(box(0.8, 0.98, 0.13, x, 1.4, z - 0.09, 0.02), PLASTIC),
            stand(etched(0.66, 0.6, PLASTIC, ['TNK 8Gb', 'D5 6000', 'DKR 2612', 'K4A8G'], 0.095), x, 1.5).translate(0, 0, 0.157),
            ...[-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36].flatMap((dx, n) => tiny(n % 3 === 1 ? 'r' : 'c', 0.13).geo.map((g) => g.rotateY(PI / 2).rotateX(PI / 2).translate(x + dx, 0.79, z + 0.036))),
          ];
        }).flat());
      }
    });
    return {
      group,
      update: (t, on) => {
        wake(on);
        lights.forEach((m, i) => {
          const [row, k] = [Math.floor(i / 8), i % 8];
          m.emissive.set('#1699E5').multiplyScalar(0.03 + on * (0.3 + 1.2 * Math.max(0, Math.sin(k * 0.8 + row * 1.3 - t * 3.2)) ** 6));
        });
      },
    };
  };

  /** Towers of light on a power chip: Dakar. */
  const power = (): Component & { points: [number, number, number][] } => {
    const { group, glow, add, wake } = start();
    add(metal, plate(5.4, 5.4, 0.2, 0.14, []), ...[1, -1].flatMap((a) => [1, -1].map((b) => drum(0.15, 0.07, a * 2.36, 0.37, b * 2.36, 0.13))));
    add(black, ...[1, -1].flatMap((a) => [1, -1].flatMap((b) => [0, 1].map((q) => slab(0.2, 0.012, 0.03, 0, 0.405, 0).rotateY(q * PI / 2 + a).translate(a * 2.36, 0, b * 2.36)))));
    add(black, slab(3.9, 0.04, 0.3, 0, 0.35, 2.25), slab(3.9, 0.04, 0.3, 0, 0.35, -2.25), slab(0.3, 0.04, 3.9, 2.25, 0.35, 0), slab(0.3, 0.04, 3.9, -2.25, 0.35, 0), slab(5.2, 0.14, 5.2, 0, 0.07, 0));
    add(dark, box(3.9, 0.2, 3.9, 0, 0.44, 0));
    add(glow, slab(3.93, 0.014, 3.93, 0, 0.352, 0));
    // Coils behind, tall capacitors on both sides
    add(real, ...Array.from({ length: 6 }, (_, i) => put(i % 2 ? coil(0.46, 0.78, 6) : toroid(0.4, 18), (i - 2.5) * 1.15, 0, -4.1)).flat(),
      ...CODES.flatMap((code, i) => put(resistor(0.95, code, i === 1 ? '#5b8fae' : '#c9ad7c'), (i - 1) * 1.7, 0, -3.15)),
      ...wires([[-4.3, 0.5, 2.2], [-4.9, 0.75, 1.9], [-5.7, 0.4, 0.4], [-6.3, 0.12, -2.4], [-6.4, 0.1, -4.4]], ['#f2c21c', '#f2c21c', '#17181a', '#17181a', '#d8342b', '#e8701a']),
      paint(box(0.7, 0.55, 0.9, -4.15, 0.28, 2.25), NYLON));
    const cans: [number, number][] = [[-3.9, -2.4], [-3.9, -1.2], [-3.9, 0], [-3.9, 1.2], [3.9, -2.4], [3.9, -1.2], [3.9, 0], [3.9, 1.2], [-5, -1.8], [5, -1.8], [5, -0.6], [-5, -0.6]];
    add(real, ...cans.flatMap(([x, z], i) => put(can(0.42, 1.25, i % 3 === 1 ? '#173a78' : undefined), x, 0, z, i)));

    // The city
    const n = 13;
    const step = 0.285;
    const spots: { x: number; z: number; w: number; d: number; h: number }[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const [x, z] = [(i - (n - 1) / 2) * step, (j - (n - 1) / 2) * step];
      if (i % 4 === 2 && rand() > 0.15) continue; // avenues
      const mid = Math.exp(-(x * x + z * z) * 1.1);
      spots.push({ x, z, w: 0.15 + rand() * 0.09, d: 0.15 + rand() * 0.09, h: 0.18 + rand() * 0.4 + mid * (0.4 + rand() * 1.9) });
    }
    spots.push({ x: 0.06, z: 0.06, w: 0.3, d: 0.3, h: 2.9 });
    const grow = { value: 0 };
    const clock = { value: 0 };
    const tower = new THREE.MeshPhysicalMaterial({ color: '#074474', roughness: 0.16, metalness: 0.5, clearcoat: 1 });
    tower.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { grow, clock });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float grow; varying vec3 vCity; varying vec2 vBlock;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vBlock = instanceMatrix[3].xz;
          float late = fract(sin(dot(vBlock, vec2(12.9, 78.2))) * 43758.5) * .35 + length(vBlock) * .12;
          transformed.y *= smoothstep(late, late + .4, grow);
          vCity = (instanceMatrix * vec4(transformed, 1.)).xyz;
          vCity.x += vCity.z;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float grow, clock; varying vec3 vCity; varying vec2 vBlock;')
        .replace('#include <emissivemap_fragment>', `
          vec2 cell = vec2(vCity.x * 22., vCity.y * 15.);
          float pane = step(.22, fract(cell.x)) * step(.3, fract(cell.y));
          float on = step(.42, fract(sin(dot(floor(cell) + vBlock, vec2(41.3, 17.7))) * 9431.7 + clock * .03));
          totalEmissiveRadiance += vec3(.02, .2, .42) * (.7 + vCity.y * .35) + mix(vec3(.12, .5, .95), vec3(.5, 1., 1.35), step(.9, fract(on * .5 + cell.x * .37 + floor(cell.y) * .61))) * pane * on * smoothstep(.5, 1., grow);
          float wave = exp(-pow((length(vBlock) - fract(clock * .22) * 3.4) / .14, 2.));
          totalEmissiveRadiance += vec3(.1, .5, .9) * wave;`);
    };
    const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), tower, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach((q, i) => city.setMatrixAt(i, m.makeScale(q.w, q.h, q.d).setPosition(q.x, TOP, q.z)));
    city.frustumCulled = false;
    city.name = 'city';
    const spire = new THREE.Mesh(mergeGeometries([new THREE.ConeGeometry(0.13, 0.5, 4).translate(0, 0.25, 0), new THREE.CylinderGeometry(0.008, 0.016, 0.7, 6).translate(0, 0.8, 0)]), glow);
    spire.position.set(0.06, TOP + 2.9, 0.06);
    spire.name = 'spire';
    group.add(city, spire);
    return {
      group,
      // Corners and edges of the buildings, for the light to settle on
      points: spots.flatMap((q) => Array.from({ length: Math.ceil(6 + q.h * 26) }, (): V3 => {
        const [a, b] = [rand() > 0.5 ? 1 : -1, rand() > 0.5 ? 1 : -1];
        const roof = rand() > 0.7;
        return [q.x + (a * q.w) / 2 * (roof ? rand() : 1), roof ? q.h : rand() * q.h, q.z + (b * q.d) / 2];
      })),
      update: (t, on, show) => {
        wake(on, 0.25 * Math.sin(t * 2));
        grow.value = show;
        clock.value = t;
        city.visible = show > 0;
        spire.visible = show > 0.95;
      },
    };
  };

  const disk = (): Component => {
    const { group, glow, add, wake } = start();
    // Open case, wider in front where the arm sits
    add(cast, box(6.6, 0.16, 8.6, 0, 0.1, 0.9), box(0.32, 0.5, 8.6, -3.2, 0.27, 0.9), box(0.32, 0.5, 8.6, 3.2, 0.27, 0.9), box(6.6, 0.5, 0.32, 0, 0.27, -3.3), box(6.6, 0.5, 0.32, 0, 0.27, 5.1), box(1.7, 0.42, 1.5, -2.2, 0.25, 4.2));
    add(metal, ...[[-3.2, -3.3], [3.2, -3.3], [-3.2, 5.1], [3.2, 5.1], [-3.2, 0.9], [3.2, 0.9]].map(([x, z]) => drum(0.11, 0.06, x, 0.54, z)), drum(0.72, 0.4, 0, 0.35, 0, 0.68), drum(0.5, 0.3, 2.1, 0.3, 3.7));
    add(glow, hoop(0.56, 0.012, 0, TOP, 0));
    add(real, paint(hoop(0.64, 0.045, 0, 0.53, 0), GOLD), ...put(coil(0.36, 0.3, 4), 2.1, 0.44, 3.7), paint(box(1.5, 0.05, 1.3, -2.2, 0.48, 4.2, 0.02), resin),
      ...Array.from({ length: 8 }, (_, i) => tiny(i % 3 ? 'c' : 'r', 0.13).geo.map((g) => g.rotateY(PI / 2).translate(-2.7 + i * 0.14, 0.505, 3.72))).flat(), words(1.2, 0.2, cast, ['TINKER 2 TB  7200 RPM'], 0.1, 0.4, 0.5205, 5.1),
      ...[-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((x) => paint(slab(0.11, 0.03, 0.3, -2.2 + x, 0.515, 4.6), GOLD)), paint(box(0.6, 0.08, 0.5, -2.3, 0.53, 4.05, 0.02), PLASTIC),
      paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.75, 0.5, 3.9], [1, 0.62, 4.5], [0, 0.55, 4.6], [-1.5, 0.52, 4.2]].map((q) => new THREE.Vector3(...(q as V3)))), 40, 0.16, 6).scale(1, 0.25, 1).translate(0, 0.4, 0), ['#e08a2c', 0.2, 0.35]),
      ...wires([[3.3, 0.2, 2.4], [4.1, 0.3, 2.3], [4.9, 0.12, 1.4], [5.6, 0.1, -0.6]], ['#d8342b', '#17181a', '#f2c21c'], 0.07));
    const spin = new THREE.Group();
    // Rings of data and one bright sector make the spinning visible
    const discs = new THREE.Mesh(mergeGeometries([drum(2.85, 0.035, 0, 0.25, 0), drum(2.85, 0.035, 0, 0.4, 0)]), mirror);
    const tracks = new THREE.Mesh(new THREE.RingGeometry(0.85, 2.82, 96).rotateX(-PI / 2).translate(0, 0.421, 0), new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { on: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float on; varying vec2 vP;
        void main(){
          float r = length(vP), a = atan(vP.y, vP.x) / 6.2832 + .5;
          float ring = floor(r * 9.);
          float seed = fract(sin(ring * 71.7) * 913.3);
          float data = step(.45, fract(sin(floor(a * (30. + ring * 4.) + seed * 9.) * 12.9 + ring) * 4375.5)) * step(.3, fract(r * 9.));
          float sweep = pow(fract(a + seed * .2), 5.);
          gl_FragColor = vec4(vec3(.05, .42, .8) * (data * (.02 + sweep * .55)) * on, 1.);
        }`,
    }));
    spin.add(discs, tracks);
    const arm = new THREE.Group();
    const polished = new THREE.MeshStandardMaterial({ color: '#aeb5ba', roughness: 0.3, metalness: 1 });
    arm.position.set(2.1, 0.5, 3.7);
    const reach = new THREE.Shape();
    reach.moveTo(-0.34, 0); reach.lineTo(-0.07, 3.1); reach.lineTo(0.07, 3.1); reach.lineTo(0.34, 0); reach.closePath();
    arm.add(new THREE.Mesh(new THREE.ExtrudeGeometry(reach, { depth: 0.05, bevelEnabled: false }).rotateX(-PI / 2), polished), new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 32), polished), new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.2).translate(0, -0.01, -3.1), blade));
    group.add(spin, arm);
    let angle = 0;
    let last = 0;
    return {
      group,
      update: (t, on) => {
        angle += Math.min(0.1, Math.max(0, t - last)) * (0.2 + on * 3.4);
        last = t;
        spin.rotation.y = angle;
        arm.rotation.y = 0.36 + on * 0.16 * (Math.sin(t * 1.7) + 0.5 * Math.sign(Math.sin(t * 2.9)) * Math.abs(Math.sin(t * 2.9)) ** 0.3);
        tracks.material.uniforms.on.value = on;
        wake(on);
      },
    };
  };

  const graphics = (): Component => {
    const { group, glow, add, wake } = start();
    const at = [-3.85, 0, 3.85];
    add(shell, plate(12, 4.6, 0.3, 0.2, at.map((x): V3 => [x, 0, 1.7]), 0.6), ...at.map((x) => drum(0.52, 0.42, x, 0.32, 0, 0.48)));
    add(resin, slab(11.6, 0.1, 4.4, 0, 0.08, 0));
    add(dark, ...[-1.93, 1.93].flatMap((x) => [1, -1].map((k) => box(0.5, 0.05, 1.35, x, 0.515, k * 1.45, 0.02))), ...[-5.7, 5.7].map((x) => box(0.36, 0.05, 3.2, x, 0.515, 0, 0.02)));
    add(real, label(0.44, 2.4, dark, (g) => { g.globalAlpha = 0.75; g.font = '700 0.26px "Chakra Petch", Arial, sans-serif'; g.translate(0.22, 1.2); g.rotate(-PI / 2); g.textAlign = 'center'; g.fillText('TINKER GX-90', 0, 0.01); }).scale(0.75, 1, 1).translate(5.7, 0.5415, 0));
    add(metal, ...Array.from({ length: 60 }, (_, i) => slab(0.024, 0.12, 4.1, (i - 29.5) * 0.19, 0.2, 0)), box(0.12, 0.7, 4.9, -6.2, 0.36, 0));
    add(black, ...[-1.4, -0.4, 0.6, 1.6].map((z) => slab(0.14, 0.22, 0.7, -6.24, 0.4, z)), box(9, 0.3, 0.5, 0.8, 0.15, 3.1));
    add(real, ...Array.from({ length: 40 }, (_, i) => paint(slab(0.12, 0.05, 0.42, (i - 19.5) * 0.2 + 0.8, 0.31, 3.1), GOLD)),
      ...[-1.5, -0.9, 0.9, 1.5].map((z) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[5.7, 0.3, z], [6.4, 0.32, z], [6.75, 0.3, z * 0.86], [6.4, 0.28, z * 0.6], [5.7, 0.26, z * 0.5]].map((q) => new THREE.Vector3(...(q as V3)))), 30, 0.085, 10), COPPER)),
      paint(box(1.3, 0.4, 0.5, 3.6, 0.36, -2.4), PLASTIC), ...Array.from({ length: 8 }, (_, i) => paint(slab(0.06, 0.05, 0.3, 3.18 + i * 0.12, 0.57, -2.5), GOLD)), ...wires([[3.6, 0.42, -2.6], [3.8, 0.5, -3.1], [5, 0.2, -3.3], [7.6, 0.1, -3.1]], ['#f2c21c', '#17181a', '#f2c21c', '#17181a'], 0.06));
    add(glow, ...at.map((x) => hoop(1.67, 0.014, x, 0.44, 0)), hoop(0.42, 0.012, 0, TOP - 0.01, 0));
    const rotors = at.map((x) => { const r = add(blade, blades(0.5, 1.56, 11, 0.36)); r.position.x = x; return r; });
    let angle = 0;
    let last = 0;
    return { group, update: (t, on) => { angle -= Math.min(0.1, Math.max(0, t - last)) * (0.3 + on * 9); last = t; rotors.forEach((r, i) => { r.rotation.y = i === 1 ? -angle : angle; }); wake(on); } };
  };

  const network = (): Component => {
    const { group, glow, add, wake } = start();
    pad(add, glow, 3.7, ['NETWORK HUB', 'DKR-2026-SN']);
    // Cable sockets behind
    const ports = [-3, -1, 1, 3];
    add(metal, ...ports.map((x) => box(1.7, 1.35, 1.7, x, 0.7, -4.1, 0.04)), ...ports.flatMap((x) => [-0.5, 0.5].map((dx) => box(0.36, 0.02, 0.5, x + dx, 1.385, -3.7, 0.008))));
    add(real, ...ports.map((x, i) => words(1.1, 0.4, metal, [`LAN ${i + 1}`, '2.5 Gb/s'], 0.13, x, 1.3765, -4.35)));
    add(black, ...ports.flatMap((x) => [slab(1.2, 0.72, 0.1, x, 0.62, -3.22), slab(0.5, 0.2, 0.1, x, 1.06, -3.22)]));
    add(real, ...ports.flatMap((x) => Array.from({ length: 8 }, (_, i) => paint(slab(0.06, 0.03, 0.4, x + (i - 3.5) * 0.12, 0.86, -3.3), GOLD))),
      ...([[1, '#f2c21c'], [3, '#2f9e57']] as const).flatMap(([x, c]) => [paint(box(0.9, 0.55, 0.7, x, 0.6, -2.95), [c, 0, 0.4]), paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x, 0.6, -2.7], [x + 0.1, 0.5, -2], [x + 0.8, 0.16, -1.5], [x + 1.6, 0.13, -2.4], [x + 2.2, 0.13, -5], [x + 2.6, 0.13, -7]].map((q) => new THREE.Vector3(...(q as V3)))), 50, 0.12, 8), [c, 0, 0.4])]),
      ...[[-4.3, -1.6], [4.3, -1.6], [-4.9, 0.6], [4.9, 0.6]].map(([x, z]) => paint(drum(0.2, 0.16, x, 0.42, z), GOLD)));
    const leds = ports.flatMap((x) => [-0.62, 0.62].map((dx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.06).translate(x + dx, 1.2, -3.22), new THREE.MeshBasicMaterial({ color: '#9fdcff' }));
      group.add(m);
      return m;
    }));
    // Antennas, with waves spreading from the tips
    const masts: [number, number, number][] = [[-4.3, -1.6, 0.2], [4.3, -1.6, -0.2], [-4.9, 0.6, 0.3], [4.9, 0.6, -0.3]];
    const tip = new THREE.Vector3();
    const waves: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
    for (const [x, z, lean] of masts) {
      const place = (g: THREE.BufferGeometry) => g.rotateZ(lean).translate(x, 0.3, z);
      add(dark, drum(0.34, 0.34, x, 0.17, z), place(drum(0.1, 2.5, 0, 1.25, 0, 0.075)));
      add(glow, place(drum(0.09, 0.1, 0, 2.55, 0)), slab(0.01, 0.01, 0.01, x, 0.1, z));
      tip.set(0, 2.6, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), lean);
      for (let i = 0; i < 3; i++) {
        const w = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 56).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: '#1699E5', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        w.position.set(x + tip.x, 0.3 + tip.y, z);
        waves.push(w);
        group.add(w);
      }
    }
    return {
      group,
      update: (t, on) => {
        wake(on);
        waves.forEach((w, i) => {
          const q = (t * 0.45 + (i % 3) / 3 + Math.floor(i / 3) * 0.17) % 1;
          w.scale.setScalar(0.1 + q * 1.5);
          w.material.color.set('#1699E5').multiplyScalar(on * 1.5 * (1 - q) * Math.min(1, q * 6));
        });
        leds.forEach((m, i) => m.material.color.set('#9fdcff').multiplyScalar(0.08 + on * (Math.sin(t * (7 + i * 1.7) + i * 4) > 0.1 ? 1.1 : 0.15)));
      },
    };
  };

  const city = power();
  const all: Component[] = [cooler(), memory(), city, disk(), graphics(), network()];
  all.forEach(({ group }, i) => group.position.set(STATIONS[i + 1][0], 0, STATIONS[i + 1][1]));
  return { all, cityPoints: city.points };
}

/** White print on the board next to each component, as on a real one. */
export function makeLabels() {
  const group = new THREE.Group();
  const names = ['CPU 1', 'CPU FAN', 'MEMORY  A1-B2', 'POWER  12V', 'DISK 0', 'GRAPHICS  X16', 'WI-FI / LAN', 'CPU 2'];
  names.forEach((name, i) => {
    const c = makeCanvas();
    c.width = 512;
    c.height = 96;
    const g = c.getContext('2d')!;
    g.font = '700 58px "Chakra Petch", Arial, sans-serif';
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.fillText(name, 40, 50);
    g.fillRect(8, 20, 8, 58);
    const map = new THREE.CanvasTexture(c);
    map.anisotropy = 8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.64).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map, color: '#aab3b8', roughness: 0.8, transparent: true, depthWrite: false }));
    mesh.position.set(STATIONS[i][0] + [-3.6, -4.8, -3.2, -3.4, -5, -4.6, -3.4, -3.6][i], 0.035, STATIONS[i][1] + [3.1, 3.8, 2.7, 3.5, 5.7, 4.1, 2.9, 3.1][i]);
    group.add(mesh);
  });
  return group;
}
