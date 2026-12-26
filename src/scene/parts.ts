import * as THREE from 'three';
import { makeCanvas } from './studio';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Electronic parts in their real materials. Colour, metalness and roughness are stored per vertex,
// so a part made of gold, plastic and paint is still one mesh with one material.

export type V3 = [number, number, number];
export type Finish = [colour: string, metalness: number, roughness: number];
export const GOLD: Finish = ['#f0b04a', 1, 0.27];
export const COPPER: Finish = ['#d8703c', 1, 0.3];
export const STEEL: Finish = ['#b4bbc0', 1, 0.27];
export const TIN: Finish = ['#c3c8cb', 1, 0.38];
export const BRASS: Finish = ['#c0913c', 1, 0.36];
export const PLASTIC: Finish = ['#17191c', 0, 0.5];
export const NYLON: Finish = ['#d9d6cb', 0, 0.5];
export const PRINT: Finish = ['#c4cacd', 0, 0.65];
export const DARK_METAL: Finish = ['#23282d', 1, 0.42];
const TAN: Finish = ['#a87f55', 0, 0.42];
const CERAMIC: Finish = ['#d5d8d6', 0, 0.45];

/** Colour a shape. The result only merges with other painted shapes. */
export const paint = (g: THREE.BufferGeometry, [colour, metalness, roughness]: Finish, labelled = false) => {
  const out = g.index ? g.toNonIndexed() : g;
  const n = out.attributes.position.count;
  if (!labelled) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); // a blank spot of the label sheet
  const c = new THREE.Color(colour);
  out.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  out.setAttribute('finish', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? roughness : metalness)), 2));
  return out;
};

/** One sheet with everything printed on parts. */
const SHEET = 2048;
const sheet = { g: null as CanvasRenderingContext2D | null, x: 8, y: 8, row: 0, seen: new Map<string, number[]>() };
/** Start of a scene: the page can build one more than once. */
let shared: THREE.MeshStandardMaterial | null = null;
export const clearLabels = () => { shared = null; Object.assign(sheet, { g: null, x: 8, y: 8, row: 0, seen: new Map() }); };
const pen = () => {
  if (sheet.g) return sheet.g;
  const c = makeCanvas();
  c.width = c.height = SHEET;
  sheet.g = c.getContext('2d')!;
  sheet.g.fillStyle = '#000';
  sheet.g.fillRect(0, 0, SHEET, SHEET);
  return sheet.g;
};
/** A flat label of w by d, facing up. draw gets a pen in the same units, with 0,0 at the top left. */
export const label = (w: number, d: number, finish: Finish, draw: (g: CanvasRenderingContext2D) => void, density = 230, name = '') => {
  const plane = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const uv = plane.attributes.uv as THREE.BufferAttribute;
  const same = sheet.seen.get(name);
  if (same) { uv.set(same); return paint(plane, finish, true); }
  const g = pen();
  const [pw, ph] = [Math.ceil(w * density), Math.ceil(d * density)];
  if (sheet.x + pw + 8 > SHEET) { sheet.x = 8; sheet.y += sheet.row + 8; sheet.row = 0; }
  if (sheet.y + ph > SHEET) throw new Error('Label sheet is full');
  g.save();
  g.beginPath(); g.rect(sheet.x, sheet.y, pw, ph); g.clip();
  g.translate(sheet.x, sheet.y); g.scale(density, density);
  g.fillStyle = g.strokeStyle = '#fff';
  g.textBaseline = 'middle';
  draw(g);
  g.restore();
  for (let i = 0; i < 4; i++) uv.setXY(i, (sheet.x + uv.getX(i) * pw) / SHEET, 1 - (sheet.y + (1 - uv.getY(i)) * ph) / SHEET);
  if (name) sheet.seen.set(name, Array.from(uv.array));
  sheet.x += pw + 8;
  sheet.row = Math.max(sheet.row, ph);
  return paint(plane, finish, true);
};
/** Lines of small laser-etched text. */
export const etched = (w: number, d: number, finish: Finish, lines: string[], size: number) => label(w, d, finish, (g) => {
  g.globalAlpha = 0.62;
  g.font = `600 ${size}px "Chakra Petch", Arial, sans-serif`;
  lines.forEach((t, i) => g.fillText(t, size * 0.5, size * (0.9 + i * 1.32), w - size));
}, 230, `${w} ${d} ${size} ${lines}`);

/** Soft random grain that tiles. */
export const grain = (() => {
  let t: THREE.DataTexture | null = null;
  return () => {
    if (t) return t;
    const n = 256;
    const data = new Uint8Array(n * n * 4);
    let s = 9;
    const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let ch = 0; ch < 2; ch++) {
      const sum = new Float32Array(n * n);
      for (const [cells, power] of [[8, 0.36], [32, 0.3], [128, 0.34]]) {
        const v = Float32Array.from({ length: cells * cells }, rnd);
        const at = (x: number, y: number) => v[(y % cells) * cells + (x % cells)];
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const [x, y] = [(i * cells) / n, (j * cells) / n];
          const [a, b, u, w] = [Math.floor(x), Math.floor(y), x % 1, y % 1];
          sum[j * n + i] += power * ((at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - w) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * w);
        }
      }
      sum.forEach((x, i) => { data[i * 4 + ch] = x * 255; });
    }
    t = new THREE.DataTexture(data, n, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
})();

/** The material of all painted parts: finish per vertex, printed labels, fine wear, and darker near the board. */
export const finishMaterial = () => {
  if (shared) return shared;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  const ink = new THREE.CanvasTexture(pen().canvas);
  ink.anisotropy = 8;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { ink: { value: ink }, grain: { value: grain() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 finish; varying vec2 vFinish, vInk; varying vec3 vPart, vFace; varying float vHigh;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFinish = finish; vInk = uv; vPart = position; vFace = abs(normal);
        vec4 real = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          real = instanceMatrix * real;
        #endif
        vHigh = (modelMatrix * real).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D ink, grain; varying vec2 vFinish, vInk; varying vec3 vPart, vFace; varying float vHigh;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ink1 = texture2D(ink, vInk).r;
        vec2 skin = vFace.y > .6 ? vPart.xz : vFace.x > vFace.z ? vPart.zy : vPart.xy;
        vec2 wear = texture2D(grain, skin * .55).rg;
        vec2 fine = texture2D(grain, skin * 3.1).rg;
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(.82 + .36 * wear.r, .96 + .08 * wear.r, vFinish.x), vec3(.6, .63, .65), ink1);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vFinish.y * mix(.72 + .56 * wear.g, .88 + .24 * wear.g, vFinish.x), .7, ink1), .08, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.x * (1. - ink1);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(fine - .5, 0.) * mix(.16, .05, vFinish.x));')
      .replace('#include <aomap_fragment>', `
        float open = mix(.3, 1., smoothstep(-.02, .22, vHigh));
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;`);
  };
  return (shared = m);
};

export const slab = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.02, soft = 1) => new RoundedBoxGeometry(w, h, d, soft, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
/** Box with only its top edges bevelled: a sixth of the triangles of a rounded one. Stands on y. */
const block = (w: number, h: number, d: number, r: number, x: number, y: number) => {
  const ring = (yy: number, k: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * (w / 2 - k), y + yy, b * (d / 2 - k)]);
  const [low, mid, top] = [ring(0, 0), ring(h - r, 0), ring(h, r)];
  const quads = [0, 1, 2, 3].flatMap((i) => { const j = (i + 1) % 4; return [[low[i], mid[i], mid[j], low[j]], [mid[i], top[i], top[j], mid[j]]]; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...quads, [top[3], top[2], top[1], top[0]]].flatMap(([a, b, c, e]) => [a, b, c, a, c, e].flat()), 3));
  g.computeVertexNormals();
  return g;
};
export const drum = (r: number, h: number, x: number, y: number, z: number, n = 20, top = r) => new THREE.CylinderGeometry(top, r, h, n).translate(x, y, z);
const lathe = (pts: [number, number][], n: number) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n);
const move = (parts: THREE.BufferGeometry[], x: number, y: number, z: number, turn = 0) => parts.map((g) => g.rotateY(turn).translate(x, y, z));
/** Outline in the ground plane, raised to h with a soft edge. */
const raise = (s: THREE.Shape, h: number, soft = 0.02, curve = 10) => new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - soft * 2), bevelSize: soft, bevelThickness: soft, bevelSegments: 2, curveSegments: curve }).rotateX(-Math.PI / 2).translate(0, soft, 0);
const pill = (l: number, w: number) => {
  const s = new THREE.Shape();
  const [a, r] = [(l - w) / 2, w / 2];
  s.absarc(a, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.absarc(-a, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  return s;
};
/** Bent leg, soldered at the bottom: leaves the body at height y and lands on the board. Runs along +z. */
export const leg = (w: number, y: number, out: number, finish: Finish) => {
  const [t, foot] = [0.018, out * 0.5];
  const s = new THREE.Shape();
  const top: [number, number][] = [[-0.02, y], [out * 0.22, y], [out - foot, 0.026], [out, 0.026]];
  top.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b)));
  [...top].reverse().forEach(([a, b]) => s.lineTo(a - 0.004, b - t));
  return [
    paint(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), finish),
    paint(slab(w * 1.35, 0.014, foot * 1.15, 0, 0.007, out - foot * 0.42), TIN), // solder
  ];
};

/** Where a part touches the board, seen from above. out: where its track leaves. */
export interface Pad { x: number; z: number; w: number; d: number; out?: [number, number]; round?: boolean }
export interface Part { geo: THREE.BufferGeometry[]; pads: Pad[]; body: [number, number]; tall: number; ref?: string; outline?: boolean }

/** Chip with bent legs on two or four sides. nx, nz: legs along x and z. */
export const chip = (w: number, d: number, nx: number, nz: number, pitch: number, text: string[], finish: Finish = TIN): Part => {
  const h = Math.min(0.17, 0.1 + w * 0.05);
  const out = pitch > 0.12 ? 0.17 : 0.15;
  const geo = [
    paint(box(w, h, d, 0, 0.03 + h / 2, 0, 0.022), PLASTIC),
    paint(drum(0.032 + w * 0.012, 0.004, -w / 2 + 0.11 + w * 0.02, 0.032 + h, d / 2 - 0.11 - w * 0.02, 16), ['#0b0c0e', 0, 0.3]),
    etched(w * 0.8, d * 0.62, PLASTIC, text, Math.min(0.15, d * 0.14)).translate(w * 0.03, 0.0335 + h, -d * 0.09),
  ];
  const pads: Pad[] = [];
  for (let s = 0; s < 4; s++) {
    const n = s % 2 ? nz : nx;
    const half = (s % 2 ? w : d) / 2;
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * pitch;
      const turn = (s * Math.PI) / 2;
      const [sn, cs] = [Math.round(Math.sin(turn)), Math.round(Math.cos(turn))];
      geo.push(...leg(pitch * 0.48, 0.03 + h * 0.55, out, finish).map((g) => g.translate(o, 0, half).rotateY(turn)));
      const r = half + out * 0.72;
      pads.push({ x: o * cs + r * sn, z: -o * sn + r * cs, w: s % 2 ? out * 0.85 : pitch * 0.6, d: s % 2 ? pitch * 0.6 : out * 0.85, out: [sn, cs] });
    }
  }
  return { geo, pads, body: [w, d], tall: h, ref: 'U', outline: true };
};
/** Flat memory or controller chip whose contacts are hidden underneath. */
export const flatChip = (w: number, d: number, text: string[], die = false): Part => ({
  geo: [
    paint(box(w, 0.05, d, 0, 0.045, 0, 0.012), die ? ['#0d3a2c', 0, 0.4] : ['#101214', 0, 0.5]),
    ...(die ? [paint(box(w * 0.62, 0.06, d * 0.62, 0, 0.095, 0, 0.008), ['#7d8790', 1, 0.12]), ...Array.from({ length: 10 }, (_, i) => paint(slab(0.07, 0.04, 0.035, ((i % 5) - 2) * w * 0.17, 0.09, (i < 5 ? 1 : -1) * d * 0.4), i % 2 ? TAN : TIN))]
      : [paint(box(w - 0.02, 0.08, d - 0.02, 0, 0.1, 0, 0.012), PLASTIC), paint(drum(0.025, 0.003, -w / 2 + 0.09, 0.1405, d / 2 - 0.09, 12), PRINT)]),
    etched(w * (die ? 0.5 : 0.84), d * (die ? 0.4 : 0.6), die ? ['#7d8790', 1, 0.12] : PLASTIC, text, Math.min(0.13, w * 0.12)).translate(0, die ? 0.1265 : 0.1425, 0),
  ],
  pads: [-1, 1].flatMap((s) => Array.from({ length: 5 }, (_, i): Pad => ({ x: s * (w / 2 + 0.05), z: Math.round((i - 2) * d * 1.8) / 10, w: 0.05, d: 0.05, out: [s, 0], round: true }))),
  body: [w, d], tall: 0.14, ref: 'U', outline: true,
});
/** Tiny soldered block: c capacitor, r resistor. */
export const tiny = (kind: 'c' | 'r', l: number): Part => {
  const w = l * 0.52;
  const h = kind === 'c' ? w * 0.9 : l * 0.24;
  const end = l * 0.2;
  const body: THREE.BufferGeometry[] = kind === 'c'
    ? [paint(slab(l - end * 1.6, h * 0.96, w * 0.96, 0, 0.012 + h / 2, 0), TAN)]
    : [paint(slab(l - end * 1.6, h * 0.8, w * 0.98, 0, 0.012 + h * 0.4, 0), CERAMIC), paint(slab(l - end * 1.7, h * 0.24, w * 0.96, 0, 0.012 + h * 0.86, 0), ['#0e0f11', 0, 0.32])];
  return {
    geo: [...body, ...[-1, 1].flatMap((s) => [paint(block(end, h, w, 0.012, (s * (l - end)) / 2, 0.012), TIN), paint(slab(end * 0.9, h * 0.32, w * 1.06, s * (l / 2 + end * 0.2), h * 0.16, 0), TIN)])],
    pads: [-1, 1].map((s): Pad => ({ x: s * (l / 2 + end * 0.12), z: 0, w: end * 1.9, d: w * 1.2, out: [s, 0] })),
    body: [l, w], tall: h, ref: kind === 'c' ? 'C' : 'R',
  };
};
/** Row of tiny blocks in perfect line, as around every chip. */
export const row = (kind: 'c' | 'r', n: number, pitch: number, l: number): Part => {
  const all = Array.from({ length: n }, (_, i) => ({ p: tiny(kind, l), z: (i - (n - 1) / 2) * pitch }));
  return { geo: all.flatMap(({ p, z }) => move(p.geo, 0, 0, z)), pads: all.flatMap(({ p, z }) => p.pads.map((q) => ({ ...q, z }))), body: [l, n * pitch], tall: 0.08, ref: kind === 'c' ? 'C' : 'R' };
};
/** Aluminium can with a cross pressed into its top. */
export const can = (r: number, h: number, sleeve?: string) => {
  const side: Finish = sleeve ? [sleeve, 0, 0.3] : STEEL;
  return [
    paint(lathe([[r * 0.96, 0.05], [r, 0.07], [r, h * 0.13], [r * 0.93, h * 0.17], [r * 0.93, h * 0.2], [r, h * 0.24], [r, h * 0.92], [r * 0.985, h * 0.96], [r * 0.95, h * 0.985], [r * 0.9, h]], 40), side),
    paint(new THREE.CircleGeometry(r * 0.9, 40).rotateX(-Math.PI / 2).translate(0, h, 0), ['#c2c8cc', 1, 0.34]),
    ...[0, 1].map((i) => paint(slab(r * 1.45, 0.004, r * 0.035, 0, h + 0.001, 0).rotateY((i * Math.PI) / 2 + 0.6), ['#4d555b', 1, 0.5])),
    paint(new THREE.CircleGeometry(r * 0.885, 24, Math.PI * 0.72, Math.PI * 0.56).rotateX(-Math.PI / 2).translate(0, h + 0.0025, 0), ['#15181b', 0, 0.45]),
    paint(box(r * 2.16, 0.07, r * 2.16, 0, 0.045, 0, 0.02), PLASTIC),
    ...(sleeve ? [paint(new THREE.CylinderGeometry(r * 1.004, r * 1.004, h * 0.66, 8, 1, true, 0, 0.8).translate(0, h * 0.58, 0), PRINT)] : []),
  ];
};
export const canPart = (r: number, h: number, sleeve?: string): Part => ({ geo: [...can(r, h, sleeve), ...[-1, 1].map((s) => paint(slab(0.1, 0.02, 0.12, 0, 0.012, s * r * 1.12), TIN))], pads: [-1, 1].map((s): Pad => ({ x: 0, z: s * r * 1.12, w: 0.14, d: 0.2, out: [0, s] })), body: [r * 2.2, r * 2.2], tall: h, ref: 'C', outline: true });
/** Ring wound with copper wire. */
export const toroid = (r: number, n: number) => [
  paint(new THREE.TorusGeometry(r, r * 0.36, 10, 32).scale(1, 1, 1.15).rotateX(Math.PI / 2).translate(0, r * 0.47, 0), ['#1d2f2a', 0, 0.55]),
  ...Array.from({ length: n }, (_, i) => paint(new THREE.TorusGeometry(r * 0.42, r * 0.07, 6, 14).scale(1, 1.14, 1).rotateZ(0.12).translate(r, r * 0.47, 0).rotateY((i / n) * Math.PI * 1.88), COPPER)),
];
/** Drum of copper wire between two plates. */
export const coil = (r: number, h: number, turns: number) => [
  paint(drum(r, h * 0.13, 0, h * 0.065, 0, 32), ['#2b2f33', 0.2, 0.55]), paint(drum(r, h * 0.13, 0, h * 0.935, 0, 32), ['#2b2f33', 0.2, 0.55]),
  ...Array.from({ length: turns }, (_, i) => paint(new THREE.TorusGeometry(r * 0.86, (h * 0.38) / turns, 6, 32).rotateX(Math.PI / 2).translate(0, h * (0.14 + (0.72 * (i + 0.5)) / turns), 0), COPPER)),
];
export const wound = (geo: THREE.BufferGeometry[], r: number, tall: number): Part => ({ geo, pads: [-1, 1].map((s): Pad => ({ x: s * r, z: 0, w: 0.22, d: 0.16, out: [s, 0] })), body: [r * 2, r * 2], tall, ref: 'L', outline: true });
/** Moulded power inductor, as next to every processor. */
export const choke = (s: number, text: string): Part => ({
  geo: [
    paint(box(s, s * 0.62, s, 0, s * 0.33, 0, 0.035, 2), ['#4a4e52', 0.15, 0.62]),
    paint(box(s * 0.86, 0.02, s * 0.86, 0, s * 0.645, 0, 0.01), ['#54585c', 0.15, 0.6]),
    ...[-1, 1].map((k) => paint(slab(0.03, s * 0.3, s * 0.34, k * (s / 2 + 0.008), s * 0.17, 0), TIN)),
    label(s * 0.8, s * 0.4, ['#54585c', 0.15, 0.6], (g) => { g.globalAlpha = 0.7; g.font = `700 ${s * 0.32}px "Chakra Petch", Arial, sans-serif`; g.textAlign = 'center'; g.fillText(text, s * 0.4, s * 0.21); }).translate(0, s * 0.645 + 0.0125, 0),
  ],
  pads: [-1, 1].map((k): Pad => ({ x: k * s * 0.53, z: 0, w: s * 0.24, d: s * 0.5, out: [k, 0] })), body: [s, s], tall: s * 0.65, ref: 'L', outline: true,
});
/** Power transistor with a metal back. */
export const transistor = (): Part => ({
  geo: [paint(box(0.44, 0.13, 0.4, 0, 0.095, 0.02, 0.018), PLASTIC), paint(slab(0.4, 0.035, 0.14, 0, 0.028, -0.22), TIN), etched(0.34, 0.2, PLASTIC, ['4C06N', 'G 26'], 0.085).translate(0, 0.1625, 0),
    ...[-1, 0, 1].flatMap((k) => leg(0.055, 0.08, 0.14, TIN).map((g) => g.translate(k * 0.14, 0, 0.215)))],
  pads: [{ x: 0, z: -0.24, w: 0.44, d: 0.2, out: [0, -1] }, ...[-1, 0, 1].map((k): Pad => ({ x: k * 0.14, z: 0.32, w: 0.08, d: 0.13, out: [0, 1] }))],
  body: [0.46, 0.44], tall: 0.16, ref: 'Q', outline: true,
});
export const smallTransistor = (): Part => ({
  geo: [paint(box(0.2, 0.075, 0.11, 0, 0.055, 0, 0.012), PLASTIC), ...[[-0.07, 1], [0.07, 1], [0, -1]].flatMap(([x, s]) => leg(0.035, 0.05, 0.08, TIN).map((g) => g.translate(0, 0, 0.055).rotateY(s < 0 ? Math.PI : 0).translate(x, 0, 0)))],
  pads: ([[-0.07, 1], [0.07, 1], [0, -1]] as const).map(([x, s]): Pad => ({ x, z: s * 0.115, w: 0.055, d: 0.07, out: [0, s] })), body: [0.2, 0.12], tall: 0.09, ref: 'Q',
});
/** Tantalum capacitor: moulded orange block with a dark band. */
export const tantalum = (): Part => ({
  geo: [paint(box(0.34, 0.16, 0.2, 0, 0.1, 0, 0.016), ['#c98a2b', 0, 0.45]), paint(slab(0.05, 0.002, 0.18, -0.12, 0.181, 0), ['#5c2f12', 0, 0.5]), ...[-1, 1].map((s) => paint(slab(0.05, 0.08, 0.13, s * 0.172, 0.045, 0), TIN))],
  pads: [-1, 1].map((s): Pad => ({ x: s * 0.18, z: 0, w: 0.12, d: 0.17, out: [s, 0] })), body: [0.36, 0.2], tall: 0.18, ref: 'C',
});
/** Quartz crystal in its metal can. */
export const crystal = (finish: Finish): Part => ({
  geo: [paint(raise(pill(0.62, 0.27), 0.045, 0.008), finish), paint(raise(pill(0.55, 0.21), 0.16, 0.03), finish), label(0.32, 0.12, finish, (g) => { g.globalAlpha = 0.75; g.font = '600 0.075px "Chakra Petch", Arial, sans-serif'; g.fillText('26.000', 0.03, 0.06); }).translate(0, 0.1625, 0)],
  pads: [-1, 1].map((s): Pad => ({ x: s * 0.28, z: 0, w: 0.16, d: 0.2, out: [s, 0] })), body: [0.64, 0.3], tall: 0.16, ref: 'Y', outline: true,
});
/** Resistor with its colour code, lying along x. */
export const resistor = (l: number, code: string[], body: string) => {
  const r = l * 0.16;
  const y = r + 0.02;
  const at = [-0.33, -0.12, 0.05, 0.33];
  const wire = l * 0.2;
  return [
    paint(lathe([[0, -0.5], [0.55, -0.495], [0.9, -0.46], [1, -0.4], [1, -0.28], [0.8, -0.2], [0.8, 0.2], [1, 0.28], [1, 0.4], [0.9, 0.46], [0.55, 0.495], [0, 0.5]].map(([a, b]): [number, number] => [a * r, b * l]), 20).rotateZ(-Math.PI / 2).translate(0, y, 0), [body, 0, 0.34]),
    ...code.map((c, i) => paint(new THREE.CylinderGeometry(r * (i % 3 ? 0.815 : 1.012), r * (i % 3 ? 0.815 : 1.012), l * 0.075, 20, 1, true).rotateZ(Math.PI / 2).translate(at[i] * l, y, 0), c === 'gold' ? ['#b8873a', 0.7, 0.35] : [c, 0, 0.36])),
    ...[-1, 1].map((k) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[k * l * 0.48, y, 0], [k * (l / 2 + wire * 0.6), y, 0], [k * (l / 2 + wire * 0.95), y * 0.75, 0], [k * (l / 2 + wire), 0, 0]].map((q) => new THREE.Vector3(...(q as V3)))), 10, r * 0.15, 7), TIN)),
    ...[-1, 1].map((k) => paint(new THREE.ConeGeometry(r * 0.42, 0.05, 12).translate(k * (l / 2 + wire), 0.025, 0), TIN)),
  ];
};
export const resistorPart = (l: number, code: string[], body: string): Part => ({ geo: resistor(l, code, body), pads: [-1, 1].map((s): Pad => ({ x: s * l * 0.7, z: 0, w: 0.13, d: 0.13, out: [s, 0], round: true })), body: [l, l * 0.34], tall: l * 0.34, ref: 'R' });
/** The colour codes of 1 kΩ, 47 kΩ and 220 Ω. */
export const CODES = [['#5a2c14', '#121314', '#a81f19', 'gold'], ['#d9ab1c', '#5b2f7d', '#cf5f18', 'gold'], ['#a81f19', '#a81f19', '#5a2c14', 'gold']];
export const diode = (): Part => ({
  geo: [paint(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 16).rotateZ(Math.PI / 2).translate(0, 0.08, 0), ['#101113', 0, 0.3]), paint(new THREE.CylinderGeometry(0.0655, 0.0655, 0.035, 16, 1, true).rotateZ(Math.PI / 2).translate(-0.08, 0.08, 0), PRINT),
    ...[-1, 1].map((s) => paint(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6).rotateZ(Math.PI / 2).translate(s * 0.17, 0.08, 0), TIN)), ...[-1, 1].map((s) => paint(drum(0.012, 0.08, s * 0.22, 0.04, 0, 6), TIN)), ...[-1, 1].map((s) => paint(new THREE.ConeGeometry(0.035, 0.04, 10).translate(s * 0.22, 0.02, 0), TIN))],
  pads: [-1, 1].map((s): Pad => ({ x: s * 0.22, z: 0, w: 0.1, d: 0.1, out: [s, 0], round: true })), body: [0.3, 0.14], tall: 0.15, ref: 'D',
});
/** Rows of gold pins in a black base. */
export const header = (n: number): Part => {
  const spots = Array.from({ length: n * 2 }, (_, i): [number, number] => [(Math.floor(i / 2) - (n - 1) / 2) * 0.2, i % 2 ? 0.1 : -0.1]);
  return {
    geo: [...Array.from({ length: n }, (_, i) => paint(box(0.196, 0.17, 0.4, (i - (n - 1) / 2) * 0.2, 0.09, 0, 0.022), PLASTIC)), ...spots.flatMap(([x, z]) => [paint(slab(0.05, 0.4, 0.05, x, 0.33, z), GOLD), paint(new THREE.ConeGeometry(0.035, 0.03, 4).rotateY(Math.PI / 4).translate(x, 0.545, z), GOLD)])],
    pads: spots.map(([x, z]): Pad => ({ x, z: z * 2.6, w: 0.09, d: 0.09, out: [0, Math.sign(z)], round: true })), body: [n * 0.2, 0.42], tall: 0.54, ref: 'J', outline: true,
  };
};
/** White cable socket. */
export const socket = (n: number): Part => {
  const w = n * 0.2 + 0.12;
  return {
    geo: [paint(slab(w, 0.06, 0.5, 0, 0.03, 0), NYLON), paint(box(w, 0.42, 0.06, 0, 0.22, -0.23, 0.012), NYLON), paint(box(w, 0.42, 0.05, 0, 0.22, 0.23, 0.012), NYLON), ...[-1, 1].map((s) => paint(box(0.05, 0.42, 0.5, (s * w) / 2, 0.22, 0, 0.012), NYLON)),
      ...Array.from({ length: n }, (_, i) => paint(slab(0.045, 0.3, 0.045, (i - (n - 1) / 2) * 0.2, 0.19, 0), GOLD))],
    pads: Array.from({ length: n }, (_, i): Pad => ({ x: (i - (n - 1) / 2) * 0.2, z: 0.32, w: 0.09, d: 0.12, out: [0, 1] })), body: [w + 0.06, 0.54], tall: 0.43, ref: 'J', outline: true,
  };
};
/** Steel cover over a radio chip, with its rows of small holes. */
export const shield = (w: number, d: number): Part => ({
  geo: [paint(box(w, 0.2, d, 0, 0.105, 0, 0.03, 2), STEEL), paint(box(w - 0.16, 0.012, d - 0.16, 0, 0.207, 0, 0.005), ['#a9b1b6', 1, 0.33]), etched(w * 0.6, d * 0.4, ['#a9b1b6', 1, 0.33], ['TINKER RF-2', 'DKR 221 77-19', 'MODEL PAD19'], 0.1).translate(-w * 0.06, 0.2145, 0.04),
    ...Array.from({ length: 14 }, (_, i) => paint(new THREE.CircleGeometry(0.022, 10).rotateX(-Math.PI / 2).translate(((i % 7) - 3) * (w / 8.6), 0.2145, (i < 7 ? -1 : 1) * (d / 2 - 0.15)), ['#07090b', 0, 0.8]))],
  pads: [-1, 1].flatMap((s) => [-1, 0, 1].map((k): Pad => ({ x: Math.round(k * w * 3.4) / 10, z: s * (d / 2 + 0.05), w: 0.18, d: 0.1, out: [0, s] }))), body: [w, d], tall: 0.21, ref: 'M', outline: true,
});
/** Coin battery in its holder: every motherboard has one. */
export const battery = (): Part => ({
  geo: [paint(drum(1, 0.16, 0, 0.09, 0, 48), PLASTIC), paint(lathe([[0, 0.12], [0.88, 0.12], [0.9, 0.14], [0.9, 0.26], [0.87, 0.285], [0, 0.285]], 56), STEEL), paint(slab(0.34, 0.05, 0.26, 0.86, 0.3, 0), ['#c9cfd2', 1, 0.25]),
    label(1.3, 0.9, STEEL, (g) => { g.globalAlpha = 0.5; g.textAlign = 'center'; g.font = '700 0.2px "Chakra Petch", Arial, sans-serif'; g.fillText('+ 3V', 0.65, 0.2); g.font = '600 0.1px "Chakra Petch", Arial, sans-serif'; g.fillText('LITHIUM CELL', 0.65, 0.45); g.fillText('CR2032', 0.65, 0.62); }).translate(-0.05, 0.2865, 0)],
  pads: [{ x: 1.05, z: 0, w: 0.16, d: 0.2, out: [1, 0] }, { x: -1.05, z: 0, w: 0.16, d: 0.2, out: [-1, 0] }], body: [2, 2], tall: 0.32, ref: 'BT', outline: true,
});
export const led = (colour: string): Part => ({ geo: [paint(slab(0.15, 0.03, 0.09, 0, 0.02, 0), CERAMIC), paint(box(0.1, 0.05, 0.085, 0, 0.055, 0, 0.02), [colour, 0, 0.15]), ...[-1, 1].map((s) => paint(slab(0.035, 0.034, 0.092, s * 0.072, 0.02, 0), GOLD))], pads: [-1, 1].map((s): Pad => ({ x: s * 0.09, z: 0, w: 0.08, d: 0.11, out: [s, 0] })), body: [0.16, 0.1], tall: 0.08, ref: 'D' });

/** Insulated wires side by side through the same points. */
export const wires = (points: V3[], colours: string[], r = 0.055, gap = r * 2.1) => colours.map((c, i) => {
  const o = (i - (colours.length - 1) / 2) * gap;
  const path = points.map(([x, y, z], p) => {
    const [a, b] = [points[Math.max(0, p - 1)], points[Math.min(points.length - 1, p + 1)]];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const loose = Math.sin(i * 2.4 + p * 1.7) * r * 0.55; // no two wires lie exactly alike
    return new THREE.Vector3(x - ((b[2] - a[2]) / l) * (o + loose), y + Math.abs(loose) * 0.6, z + ((b[0] - a[0]) / l) * (o + loose));
  });
  return paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 48, r, 10), [c, 0, 0.42]);
});
export const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts);

/** Plain boxes and cylinders in the same colours, for parts too far from the lens to be sharp. */
export const simpler = (parts: THREE.BufferGeometry[]) => {
  const [size, mid] = [new THREE.Vector3(), new THREE.Vector3()];
  return merge(parts.flatMap((g) => {
    g.computeBoundingBox();
    g.boundingBox!.getSize(size);
    g.boundingBox!.getCenter(mid);
    if (size.y < 0.015 || Math.max(size.x, size.z) < 0.08) return [];
    const [p, c, f] = [g.attributes.position, g.attributes.color, g.attributes.finish];
    let far = 0; // a round part never reaches the corners of its box
    for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i) - mid.x, p.getZ(i) - mid.z));
    const round = Math.abs(size.x - size.z) < 0.02 && far < size.x * 0.56;
    const shape = round ? drum(size.x / 2, size.y, mid.x, mid.y, mid.z, 12) : slab(size.x, size.y, size.z, mid.x, mid.y, mid.z);
    return [paint(shape, ['#' + new THREE.Color(c.getX(0), c.getY(0), c.getZ(0)).getHexString(), f.getX(0), f.getY(0)])];
  }));
};
