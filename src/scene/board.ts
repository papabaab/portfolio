import * as THREE from 'three';
import { box, DARK_METAL, finishMaterial, Finish, GOLD, label, merge, paint, STEEL, tiny } from './parts';
import { makePcb } from './pcb';
import { day, makeCanvas } from './studio';
import { covered, distanceAt, LEGS, P2, STATIONS, travelled } from './route';

// Colours of the previous site: its blue, and the navy to ocean tones of its background videos.
export const SKY = new THREE.Color('#1699E5');
export const ICE = new THREE.Color('#a8dcff');

/** Same board on every visit. */
export function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

interface Line { pts: P2[]; tone: number; width: number; start: number }

/** The large tracks: buses fanning out of each component, and the main bus that links them all. The fine ones are in pcb.ts. */
export function makeLines(rand: () => number): Line[] {
  const lines: Line[] = [];
  const pins = 13;
  STATIONS.forEach(([sx, sz], n) => {
    const chip = n === 0 || n === STATIONS.length - 1;
    for (const side of chip ? [0, 1, 2] : [0, 2]) {
      const shift = [2.4, -1.8, 2.1][side];
      for (let i = 0; i < pins; i++) {
        const o = (i - (pins - 1) / 2) * 0.26;
        const wide = o * 1.35;
        const max = pins * 0.13;
        const a = 2.5 + (max - Math.abs(o)) * 0.75;
        const b = a + Math.abs(wide - o);
        const c = Math.max(6.4 - Math.sign(shift) * o * 0.85, b + 0.2);
        const end = c + Math.abs(shift) + 0.4 + rand() * 2.6;
        const local: P2[] = [[2.05, o], [a, o], [b, wide], [c, wide], [c + Math.abs(shift), wide + shift], [end, wide + shift]];
        const [cos, sin] = [[1, 0], [0, 1], [-1, 0]][side];
        lines.push({ pts: local.map(([x, y]) => [sx + x * cos - y * sin, sz + x * sin + y * cos]), tone: i % 4 === 1 ? 1 : i % 4 === 3 ? 3 : 0, width: i % 2 ? 0.1 : 0.07, start: 0 });
      }
    }
  });
  // The main bus. Lines keep their spacing round the 45 degree bends.
  LEGS.forEach(({ pts }, leg) => {
    const turn = Math.sign(pts[2][0] - pts[1][0]) * Math.tan(Math.PI / 8);
    for (let i = 0; i < 11; i++) {
      const o = (i - 5) * 0.24;
      lines.push({
        pts: pts.map(([x, z], p) => [x + o, z + (p === 1 || p === 2 ? o * turn : 0)]),
        tone: i % 5 === 0 ? 1 : 2, width: i % 5 === 0 ? 0.15 : 0.1, start: travelled(leg, 0),
      });
    }
  });
  return lines;
}

/** Real metal strips with rounded edges. Light only shows where the current passes: ahead of the journey, and in pulses. */
export function makeTraces(lines: Line[], rand: () => number, time: { value: number }) {
  const [pos, nor, col, info]: number[][] = [[], [], [], []];
  const metals = ['#b9c0c5', '#d9ab5c', '#aab4bb', '#bd8263'].map((c) => new THREE.Color(c));
  for (const l of lines) {
    const seed = rand();
    let u = l.start;
    const { pts } = l;
    // Offset at each point, so the corners meet cleanly
    const rims = pts.map(([x, z], i) => {
      const dir = (a: P2, b: P2): P2 => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
      const before = i ? dir(pts[i - 1], [x, z]) : dir([x, z], pts[1]);
      const after = i < pts.length - 1 ? dir([x, z], pts[i + 1]) : before;
      const [mx, mz] = [-(before[1] + after[1]), before[0] + after[0]];
      const m = Math.hypot(mx, mz) || 1;
      const n: P2 = [mx / m, mz / m];
      return { x, z, n, k: 1 / Math.max(0.5, n[0] * -before[1] + n[1] * before[0]) };
    });
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [rims[i - 1], rims[i]];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const c = metals[l.tone];
      // Four edges across: board, top, top, board
      const at = (p: typeof a, e: number) => {
        const side = e < 2 ? -1 : 1;
        const top = e === 1 || e === 2;
        const o = side * l.width * 0.5 * (top ? 0.62 : 1) * p.k;
        pos.push(p.x + p.n[0] * o, top ? 0.022 : 0.001, p.z + p.n[1] * o);
        nor.push(p.n[0] * side * (top ? 0.25 : 0.85), top ? 1 : 0.5, p.n[1] * side * (top ? 0.25 : 0.85));
        col.push(c.r, c.g, c.b);
        info.push(p === a ? u : u + len, seed, l.tone, distanceAt(p.z));
      };
      for (let e = 0; e < 3; e++) { at(a, e); at(b, e); at(b, e + 1); at(a, e); at(b, e + 1); at(a, e + 1); }
      u += len;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('info', new THREE.Float32BufferAttribute(info, 4));
  const uniforms = { time, power: { value: 1 }, reach: { value: 30 }, here: { value: new THREE.Vector3() }, rush: { value: 0 }, sky: { value: SKY }, ice: { value: ICE }, day };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.34, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 info; varying vec4 vInfo; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vInfo = info; vAt = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float time, power, reach, rush, day; uniform vec3 sky, ice, here; varying vec4 vInfo; varying vec2 vAt;')
      .replace('#include <emissivemap_fragment>', `
        float lit = smoothstep(reach, reach - 4., vInfo.w);
        float bus = step(1.5, vInfo.z) * step(vInfo.z, 2.5);
        float ahead = (fract(vInfo.x * .07 - time * (.09 + vInfo.y * .1) + vInfo.y * 7.) - .5) * 13.;
        float pulse = exp(-ahead * ahead);
        float front = smoothstep(2.2, 0., abs(vInfo.w - reach)) * .8;
        float near = distance(vAt, here.xz);
        float glow = lit * (.03 + pulse * 1.3) * power + front * (.3 + bus) + rush * exp(-near * near * .035) * (.2 + 1.2 * bus);
        totalEmissiveRadiance += mix(sky, ice, vInfo.y * .6 * (1. - day)) * glow;
        diffuseColor.rgb = mix(diffuseColor.rgb, sky * .25, min(glow * 1.5, .9) * day);`);
  };
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  // Each bus ends in plated holes
  const ends = lines.filter((l) => l.tone !== 2 && l.start === 0).map((l) => l.pts[l.pts.length - 1]);
  const plated = merge([paint(new THREE.TorusGeometry(0.075, 0.03, 8, 20).scale(1, 1, 0.6).rotateX(Math.PI / 2).translate(0, 0.012, 0), GOLD), paint(new THREE.CircleGeometry(0.06, 16).rotateX(-Math.PI / 2).translate(0, 0.006, 0), ['#030405', 0, 0.9])]);
  const holes = new THREE.InstancedMesh(plated, finishMaterial(), ends.length);
  ends.forEach(([x, z], i) => holes.setMatrixAt(i, new THREE.Matrix4().setPosition(x, 0, z)));
  holes.receiveShadow = true;
  group.add(mesh, holes);
  return { group, uniforms };
}

/** The board itself with all its small parts, keeping clear of the large components and tracks. */
export function makeBoard(rand: () => number, lines: Line[], phone: boolean) {
  const busy = new Set<string>();
  for (const { pts } of lines) for (let i = 1; i < pts.length; i++) {
    const [[x0, z0], [x1, z1]] = [pts[i - 1], pts[i]];
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 4);
    for (let k = 0; k <= n; k++) for (const [a, b] of [[-0.1, -0.1], [0.1, 0.1]]) busy.add(`${Math.floor(x0 + ((x1 - x0) * k) / n + a)},${Math.floor(z0 + ((z1 - z0) * k) / n + b)}`);
  }
  return makePcb(rand, (x, z) => busy.has(`${x},${z}`) || covered(x + 0.5, z + 0.5, 0.55), phone);
}

function dieTexture(rand: () => number) {
  const c = makeCanvas();
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#020a12';
  g.fillRect(0, 0, 512, 512);
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    if (depth === 0 || w < 34 || h < 34) {
      g.fillStyle = rand() > 0.84 ? '#e2f4ff' : `rgba(${20 + rand() * 60},${130 + rand() * 90},235,${0.25 + rand() * 0.75})`;
      g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.fillStyle = 'rgba(0,8,16,.6)';
      for (let k = 6; k < h - 4; k += 6) g.fillRect(x + 5, y + k, w - 10, 2);
      return;
    }
    const f = 0.3 + rand() * 0.4;
    if (w > h) { split(x, y, w * f, h, depth - 1); split(x + w * f, y, w * (1 - f), h, depth - 1); }
    else { split(x, y, w, h * f, depth - 1); split(x, y + h * f, w, h * (1 - f), depth - 1); }
  };
  split(10, 10, 492, 492, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The processor, as layers that can float apart. rest = seated height, apart = exploded height. */
export function makeChip(rand: () => number, logo: THREE.Texture) {
  const group = new THREE.Group();
  const layers: { obj: THREE.Object3D; rest: number; apart: number }[] = [];
  const add = (obj: THREE.Object3D, rest: number, apart: number) => { layers.push({ obj, rest, apart }); group.add(obj); };
  const real = finishMaterial();
  const solid = (parts: THREE.BufferGeometry[]) => new THREE.Mesh(merge(parts), real);
  const quarter = (make: () => THREE.BufferGeometry[]) => [0, 1, 2, 3].flatMap((q) => make().map((g) => g.rotateY((q * Math.PI) / 2)));

  // 1. Substrate with thick gold legs all round, and its own row of capacitors
  const resin: Finish = ['#0f1a1c', 0, 0.34];
  const bend = new THREE.Shape();
  ([[-0.16, 0.03], [0.1, 0.03], [0.17, -0.02], [0.2, -0.1], [0.3, -0.1], [0.3, -0.13], [0.17, -0.13], [0.13, -0.04], [0.08, 0], [-0.16, 0]] as P2[]).forEach(([x, y], i) => (i ? bend.lineTo(x, y) : bend.moveTo(x, y)));
  add(solid([
    paint(box(4, 0.15, 4, 0, 0, 0, 0.03, 2), resin),
    ...quarter(() => [
      ...Array.from({ length: 24 }, (_, i) => paint(new THREE.ExtrudeGeometry(bend, { depth: 0.07, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }).translate(1.96, 0, (i - 11.5) * 0.158 - 0.035), GOLD)),
      ...Array.from({ length: 24 }, (_, i) => paint(new THREE.BoxGeometry(0.11, 0.008, 0.07).translate(1.86, 0.078, (i - 11.5) * 0.15), GOLD)),
      ...Array.from({ length: 13 }, (_, i) => tiny(i % 4 === 2 ? 'r' : 'c', 0.13).geo.map((g) => g.translate(1.7, 0.075, (i - 6) * 0.23))).flat(),
    ]),
  ]), 0.12, 0.35);

  // 2. Interconnect: a sheet of glowing lines
  const c = makeCanvas();
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#3db8ff';
  g.lineWidth = 3;
  for (let i = 0; i < 4; i++) for (let k = 0; k < 13; k++) {
    g.save(); g.translate(256, 256); g.rotate((i * Math.PI) / 2);
    const o = (k - 6) * 11;
    g.beginPath(); g.moveTo(90, o); g.lineTo(130 + (6 - Math.abs(k - 6)) * 5, o); g.lineTo(130 + (6 - Math.abs(k - 6)) * 5 + Math.abs(o) * 1.6, o * 2.6); g.lineTo(250, o * 2.6); g.stroke();
    g.restore();
  }
  const sheet = new THREE.CanvasTexture(c);
  const mesh2 = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 3.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sheet, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  add(mesh2, 0.215, 1.05);

  // 3. The die
  const face = dieTexture(rand);
  const silicon = new THREE.MeshStandardMaterial({ color: '#59636b', roughness: 0.2, metalness: 0.9 });
  const die = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 1.9), [silicon, silicon, new THREE.MeshPhysicalMaterial({ color: '#5c7f9c', map: face, emissive: '#fff', emissiveMap: face, emissiveIntensity: 0.22, roughness: 0.16, metalness: 0.9, iridescence: 0.3, iridescenceIOR: 1.6 }), silicon, silicon, silicon]);
  add(die, 0.26, 1.7);

  // 4. Heat spreader
  const ring = new THREE.Shape();
  const r = 1.5;
  ring.moveTo(-r, -r); ring.lineTo(r, -r); ring.lineTo(r, r); ring.lineTo(-r, r); ring.closePath();
  const hole = new THREE.Path();
  const q = 1.12;
  hole.moveTo(-q, -q); hole.lineTo(-q, q); hole.lineTo(q, q); hole.lineTo(q, -q); hole.closePath();
  ring.holes.push(hole);
  add(solid([paint(new THREE.ExtrudeGeometry(ring, { depth: 0.07, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }).rotateX(-Math.PI / 2), STEEL)]), 0.25, 2.35);

  // 5. Lid, engraved with the "je." logo
  const lid = new THREE.Group();
  const [shell, face2]: Finish[] = [DARK_METAL, ['#1b1f23', 1, 0.46]];
  lid.add(solid([
    paint(box(3.22, 0.12, 3.22, 0, -0.05, 0, 0.05, 3), shell), paint(box(2.92, 0.2, 2.92, 0, 0.001, 0, 0.07, 4), shell),
    ...[-1, 1].map((k) => paint(box(0.12, 0.09, 0.9, k * 1.55, 0.035, 0.1, 0.03, 2), shell)),
    label(2.72, 2.72, face2, (g) => {
      const say = (t: string, x: number, y: number, size: number) => { g.font = `600 ${size}px "Chakra Petch", Arial, sans-serif`; g.fillText(t, x, y); };
      g.globalAlpha = 0.85;
      say('PROCESSOR', 0.12, 0.2, 0.2); say('TINKER OctaCore', 0.12, 0.42, 0.15);
      g.globalAlpha = 0.6;
      say('DKR-2010-77F', 0.12, 0.6, 0.1); say('MADE FOR LEARNING', 0.12, 2.58, 0.075); say('26 LV 0319', 1.98, 0.17, 0.085);
      for (let y = 1.72; y < 2.58; y += 0.022 + Math.floor(rand() * 3) * 0.013) g.fillRect(2.18, y, 0.42, 0.012 + Math.floor(rand() * 3) * 0.008);
    }, 300).translate(0, 0.1025, 0),
  ]));
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: logo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: '#8fd4ff' }));
  mark.position.y = 0.108;
  lid.add(mark);
  add(lid, 0.42, 3.1);

  return { group, layers, mark: mark.material };
}
