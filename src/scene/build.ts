import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Uniforms } from './cable';
import { LIGHT } from './studio';
import { ease } from './route';

// A phone, built in seven steps while the visitor scrolls: people, blueprint, helpers, screens, tasks, parts, finished app.
// Measures: the phone is 3.13 high and stands in the middle.

const { lerp, clamp } = THREE.MathUtils;
const W = 1.6;
const H = 3.13;
const SCREEN = { w: 1.468, h: 3 };
const UP = new THREE.Vector3(0, 1, 0);
const SAFE = new THREE.Color(0.02, 0.35, 0.8);

export const rounded = (w: number, h: number, r: number, x = 0, y = 0, into: THREE.Shape | THREE.Path = new THREE.Shape()) => {
  const [a, b] = [w / 2, h / 2];
  into.moveTo(x - a + r, y - b).lineTo(x + a - r, y - b);
  into.absarc(x + a - r, y - b + r, r, -Math.PI / 2, 0, false).lineTo(x + a, y + b - r);
  into.absarc(x + a - r, y + b - r, r, 0, Math.PI / 2, false).lineTo(x - a + r, y + b);
  into.absarc(x - a + r, y + b - r, r, Math.PI / 2, Math.PI, false).lineTo(x - a, y - b + r);
  into.absarc(x - a + r, y - b + r, r, Math.PI, Math.PI * 1.5, false);
  return into;
};
export const plate = (shape: THREE.Shape, depth: number, bevel = 0.012) => new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 20 }).translate(0, 0, -depth / 2 + bevel);
export const face = (w: number, h: number, r: number) => {
  const g = new THREE.ShapeGeometry(rounded(w, h, r) as THREE.Shape, 16);
  const [p, uv] = [g.attributes.position, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
};
export const drawn = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const disc = (r: number, d: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(r, r, d, 40).rotateX(Math.PI / 2).translate(x, y, z);

/** The flat drawing of a screen before it gets its colours. */
const wireframe = (kind: number) => drawn(460, 940, (g) => {
  g.fillStyle = '#062445'; g.fillRect(0, 0, 460, 940);
  g.strokeStyle = g.fillStyle = '#7fd0ff'; g.lineWidth = 3;
  const box = (x: number, y: number, w: number, h: number, cross = false) => { g.beginPath(); g.roundRect(x, y, w, h, 12); g.stroke(); if (cross) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); g.stroke(); } };
  const line = (x: number, y: number, w: number) => g.fillRect(x, y, w, 9);
  g.beginPath(); g.arc(70, 90, 34, 0, 7); g.stroke();
  line(125, 72, 190); line(125, 98, 120);
  if (kind === 0) { box(34, 160, 392, 190, true); for (let i = 0; i < 6; i++) box(34 + (i % 2) * 204, 385 + Math.floor(i / 2) * 150, 188, 128, i % 3 === 0); }
  else if (kind === 1) for (let i = 0; i < 6; i++) { box(34, 165 + i * 116, 392, 96); g.beginPath(); g.arc(84, 213 + i * 116, 26, 0, 7); g.stroke(); line(130, 196 + i * 116, 200); line(130, 222 + i * 116, 130); }
  else { box(34, 160, 392, 60); for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if ((r * 3 + c) % 4) box(34 + c * 134, 250 + r * 118, 122, 104); }
  box(34, 868, 392, 52);
});

/** One of the helpers: a round white head like the big robot's, holding a tool. */
export function helper(tool: number, glow: THREE.Texture, white: THREE.Material, navy: THREE.Material, black: THREE.Material, steel: THREE.Material) {
  const group = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); group.add(mesh); return mesh; };
  add(new THREE.SphereGeometry(0.2, 40, 28).scale(1, 0.9, 1), white);
  add(new THREE.SphereGeometry(0.204, 40, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.33, Math.PI * 0.25).scale(1, 0.9, 1), black);
  add(new THREE.TorusGeometry(0.2, 0.014, 10, 48).rotateX(Math.PI / 2).translate(0, -0.055, 0), navy);
  add(mergeGeometries([-1, 1].map((s) => new THREE.CylinderGeometry(0.066, 0.075, 0.05, 28).rotateZ(Math.PI / 2).translate(s * 0.2, 0.01, 0))), navy);
  add(mergeGeometries([new THREE.CylinderGeometry(0.007, 0.007, 0.1, 8).translate(0.06, 0.21, 0), new THREE.SphereGeometry(0.017, 12, 10).translate(0.06, 0.265, 0)]), steel);
  const eye = new THREE.MeshBasicMaterial({ color: '#46dcff', toneMapped: false });
  const eyes = [-1, 1].map((s) => add(new THREE.SphereGeometry(0.026, 16, 12).scale(1, 1.25, 0.5).translate(s * 0.068, 0.028, 0.186), eye));
  // The arm and what it holds, pointing forward and down
  const hand = new THREE.Group();
  const hold = (g: THREE.BufferGeometry, m: THREE.Material) => hand.add(new THREE.Mesh(g, m));
  hold(new THREE.CylinderGeometry(0.02, 0.026, 0.14, 12).translate(0, -0.02, 0), steel);
  if (tool === 0) { hold(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6).translate(0, -0.17, 0), navy); hold(new THREE.ConeGeometry(0.03, 0.08, 6).rotateX(Math.PI).translate(0, -0.31, 0), white); } // pencil
  if (tool === 1) { hold(new THREE.CylinderGeometry(0.034, 0.028, 0.14, 16).translate(0, -0.15, 0), navy); hold(new THREE.CylinderGeometry(0.01, 0.01, 0.17, 10).translate(0, -0.3, 0), steel); } // screwdriver
  if (tool === 2) { hold(new THREE.CylinderGeometry(0.026, 0.034, 0.13, 16).translate(0, -0.14, 0), navy); hold(new THREE.ConeGeometry(0.016, 0.16, 12).rotateX(Math.PI).translate(0, -0.28, 0), steel); } // soldering iron
  if (tool === 3) { hold(new THREE.TorusGeometry(0.075, 0.014, 10, 32).translate(0, -0.2, 0), steel); hold(new THREE.CircleGeometry(0.07, 32).translate(0, -0.2, 0), new THREE.MeshPhysicalMaterial({ color: '#9fdcff', transparent: true, opacity: 0.3, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide })); } // magnifying glass
  if (tool === 4) { hold(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 10).translate(0, -0.14, 0), steel); hold(new THREE.TorusGeometry(0.045, 0.018, 10, 24, Math.PI * 1.5).rotateZ(Math.PI * 0.75).translate(0, -0.26, 0), steel); } // spanner
  hand.position.set(0.05, -0.15, 0.08);
  hand.rotation.x = -0.75;
  group.add(hand);
  const jet = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, ...LIGHT, toneMapped: false }));
  jet.position.y = -0.24;
  jet.scale.set(0.5, 0.36, 1);
  group.add(jet);
  return { group, eyes, jet: jet.material };
}

/** Where the five helpers are at each step: x, y, z. The first two steps they wait outside. */
const away: number[][] = [[-3, 3.4, -1], [3, 3.4, -1], [-3.4, -3, 1], [3.4, -3, 1], [0, 4.4, 1]];
const POSTS: number[][][] = [
  away, away,
  [[-1.32, 1.05, 0.75], [1.32, 1.2, 0.6], [-1.38, -0.55, 0.9], [1.4, -0.4, 0.9], [0, 1.9, 0.5]],
  [[-1.42, 1.35, 1.2], [1.42, 1.35, 1.2], [-0.62, -1.6, 1.5], [0.66, -1.6, 1.5], [0, 1.95, 1]],
  [[-1.35, 1.25, 0.5], [1.35, 1.35, 0.4], [-1.42, -1.25, 0.8], [1.42, -1.2, 0.8], [0, 1.95, 0.4]],
  [[-1.3, 1.45, 1.75], [1.3, 0.75, 0.9], [-1.4, -0.75, 1.75], [1.3, -1.2, 0.8], [0.1, 1.95, 0.7]],
  [[-1.25, 1.6, -0.1], [1.28, 1.5, 0], [-1.42, 0.62, 0.3], [1.42, 0.5, 0.3], [0, 2.02, 0]],
];

export async function makeBuild(shared: Uniforms, glow: THREE.Texture, random: () => number, phone: boolean) {
  const load = (n: string) => new THREE.TextureLoader().loadAsync(`/assets/scene/${n}`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
  const [home, grades, schedule, je] = await Promise.all(['kairos-home.jpg', 'kairos-grades.jpg', 'kairos-schedule.jpg', 'je.webp'].map(load));
  const group = new THREE.Group();
  const body = new THREE.Group(); // turns; everything that belongs to the phone
  group.add(body);
  const mat = (color: string, metalness: number, roughness: number, more: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...more });
  const [white, navy, black, steel] = [mat('#eef3f7', 0.15, 0.24, { clearcoat: 1, clearcoatRoughness: 0.12 }), mat('#0d3a78', 0.55, 0.3, { clearcoat: 1 }), mat('#04080e', 0.2, 0.12, { clearcoat: 1 }), mat('#b9c3cb', 1, 0.25)];

  // ---- Real parts, back to front. Each has its own clipping height: it is printed from the foot up.
  const layers = Array.from({ length: 6 }, () => ({ group: new THREE.Group(), cut: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0) }));
  const part = (i: number, g: THREE.BufferGeometry, m: THREE.Material) => {
    const own = m.clone();
    own.clippingPlanes = [layers[i].cut];
    const mesh = new THREE.Mesh(g, own);
    layers[i].group.add(mesh);
    return own;
  };
  const titanium = mat('#aab4bd', 1, 0.27);
  const lenses: [number, number][] = [[-0.42, 1.2], [-0.42, 0.78], [-0.02, 0.99]];
  // 0 back glass with the camera
  part(0, plate(rounded(W - 0.05, H - 0.05, 0.22) as THREE.Shape, 0.045), mat('#0b2f63', 0.4, 0.22, { clearcoat: 1 }));
  part(0, plate(rounded(0.98, 0.9, 0.2, -0.22, 0.99) as THREE.Shape, 0.06).translate(0, 0, -0.04), mat('#0d3a78', 0.4, 0.15, { clearcoat: 1 }));
  part(0, mergeGeometries(lenses.map(([x, y]) => new THREE.TorusGeometry(0.15, 0.022, 12, 40).translate(x, y, -0.085))), titanium);
  part(0, mergeGeometries(lenses.map(([x, y]) => disc(0.135, 0.03, x, y, -0.075))), black);
  // 1 charging coil
  part(1, mergeGeometries(Array.from({ length: 9 }, (_, i) => new THREE.TorusGeometry(0.24 + i * 0.03, 0.013, 8, 72).translate(0, -0.35, 0))), mat('#e08a4e', 1, 0.28));
  part(1, disc(0.52, 0.012, 0, -0.35, -0.014), mat('#1b2026', 0.1, 0.6));
  // 2 circuit board, with its chips
  const print = drawn(512, 1024, (g) => {
    g.fillStyle = '#07395c'; g.fillRect(0, 0, 512, 1024);
    g.strokeStyle = '#2f86b8'; g.lineWidth = 3;
    for (let i = 0; i < 90; i++) { let [x, y] = [random() * 512, random() * 1024]; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { if (k % 2) x += (random() - 0.5) * 220; else y += (random() - 0.5) * 260; g.lineTo(x, y); } g.stroke(); g.fillStyle = '#e8b45a'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  });
  const board = new THREE.Shape([[-0.7, 1.45], [0.7, 1.45], [0.7, 0.35], [0.08, 0.35], [0.08, 0.5], [-0.38, 0.5], [-0.38, -1.42], [-0.7, -1.42]].map(([x, y]) => new THREE.Vector2(x, y)));
  const flat = plate(board, 0.035, 0.004);
  for (let i = 0, { position: p, uv } = flat.attributes; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.5 + 0.5, p.getY(i) / 3 + 0.5);
  part(2, flat, mat('#ffffff', 0.25, 0.42, { map: print }));
  const chips: [number, number, number, number][] = [[0.3, 1.0, 0.5, 0.5], [-0.32, 1.12, 0.36, 0.3], [-0.3, 0.72, 0.28, 0.24], [-0.54, 0.1, 0.2, 0.34], [-0.54, -0.45, 0.2, 0.22], [-0.54, -0.95, 0.2, 0.4], [0.42, 0.52, 0.34, 0.2]];
  part(2, mergeGeometries(chips.map(([x, y, w, h]) => new RoundedBoxGeometry(w, h, 0.05, 2, 0.012).translate(x, y, 0.045))), mat('#14181d', 0.2, 0.42));
  part(2, new RoundedBoxGeometry(0.42, 0.42, 0.012, 2, 0.005).translate(0.3, 1, 0.074), titanium);
  part(2, mergeGeometries(Array.from({ length: 44 }, (_, i) => new THREE.BoxGeometry(0.035, 0.022, 0.025).translate(i < 22 ? -0.42 + (i % 2) * 0.05 : -0.64 + (i % 11) * 0.115, i < 22 ? 0.42 - i * 0.082 : i < 33 ? 1.38 : 0.6, 0.03))), mat('#d9a653', 1, 0.3));
  // 3 battery
  part(3, new RoundedBoxGeometry(0.98, 1.72, 0.07, 4, 0.03).translate(0.2, -0.55, 0), mat('#20272e', 0.45, 0.4));
  part(3, face(0.9, 1.6, 0.02).translate(0.2, -0.55, 0.037), mat('#ffffff', 0.3, 0.45, { map: drawn(360, 640, (g) => {
    g.fillStyle = '#20272e'; g.fillRect(0, 0, 360, 640); g.fillStyle = '#1699E5'; g.fillRect(0, 0, 360, 12); g.fillRect(0, 628, 360, 12);
    g.fillStyle = '#dfe9f1'; g.font = '700 46px "Chakra Petch"'; g.fillText('TINKER CELL', 26, 90); g.font = '600 24px "Chakra Petch"'; g.fillText('Li-ion  3.87 V', 26, 132);
    g.font = '900 150px "Doto Variable"'; g.fillStyle = '#1699E5'; g.fillText('+', 24, 580); g.fillText('-', 250, 580);
  }) }));
  // 4 frame
  const rim = rounded(W, H, 0.25) as THREE.Shape;
  rim.holes.push(rounded(W - 0.09, H - 0.09, 0.21, 0, 0, new THREE.Path()) as THREE.Path);
  part(4, plate(rim, 0.19, 0.02), titanium);
  part(4, mergeGeometries([[-1, 0.75, 0.3], [-1, 0.35, 0.3], [1, 0.55, 0.46]].map(([s, y, h]) => new RoundedBoxGeometry(0.03, h, 0.07, 2, 0.012).translate(s * (W / 2 + 0.018), y, 0))), steel);
  // 5 display
  part(5, plate(rounded(W - 0.06, H - 0.06, 0.22) as THREE.Shape, 0.03, 0.008), black);
  const screen = new THREE.ShaderMaterial({
    uniforms: { map: { value: home }, on: { value: 0 } }, clipping: true, toneMapped: false,
    vertexShader: '#include <clipping_planes_pars_vertex>\nvarying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\n}',
    fragmentShader: `#include <clipping_planes_pars_fragment>
      uniform sampler2D map; uniform float on; varying vec2 vUv;
      void main(){
        #include <clipping_planes_fragment>
        float open = smoothstep(on * 1.5 - .12, on * 1.5, length((vUv - .5) * vec2(1., 2.)));
        vec3 c = texture2D(map, vUv).rgb;
        c = mix(c, vec3(.35, .8, 1.), step(.01, on) * step(on, .99) * smoothstep(.25, .0, abs(open - .5)) * .8);
        gl_FragColor = vec4(mix(c, vec3(.004, .01, .02), max(open, step(on, .001))), 1.);
        #include <colorspace_fragment>
      }`,
  });
  screen.clippingPlanes = [layers[5].cut];
  layers[5].group.add(new THREE.Mesh(face(SCREEN.w, SCREEN.h, 0.18).translate(0, 0, 0.0165), screen));
  layers.forEach((l) => body.add(l.group));
  const depth = [-0.075, -0.045, -0.02, 0.005, 0, 0.082];

  // ---- The same parts as a drawing, line by line
  const line = (points: THREE.Vector3[], closed = true, r = 0.0085) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.02), points.length * 3, r, 6, closed);
  const edge = (s: THREE.Shape | THREE.Path, n = 26) => s.getSpacedPoints(n * 4).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const ring = (r: number, x: number, y: number) => Array.from({ length: 40 }, (_, i) => new THREE.Vector3(x + Math.cos(i * 0.157) * r, y + Math.sin(i * 0.157) * r, 0));
  const drawings = [
    [edge(rounded(W - 0.05, H - 0.05, 0.22)), edge(rounded(0.98, 0.9, 0.2, -0.22, 0.99)), ...lenses.map(([x, y]) => ring(0.15, x, y))],
    [ring(0.24, 0, -0.35), ring(0.36, 0, -0.35), ring(0.48, 0, -0.35)],
    [edge(board, 40), ...chips.map(([x, y, w, h]) => edge(rounded(w, h, 0.02, x, y), 10))],
    [edge(rounded(0.98, 1.72, 0.04, 0.2, -0.55))],
    [edge(rounded(W, H, 0.25)), edge(rounded(W - 0.09, H - 0.09, 0.21))],
    [edge(rounded(SCREEN.w, SCREEN.h, 0.18)), edge(rounded(0.42, 0.11, 0.05, 0, 1.36), 10)],
  ];
  const pencil = drawings.map((curves) => {
    const m = new THREE.ShaderMaterial({
      ...LIGHT, uniforms: { day: shared.day, pen: { value: 0 }, seen: { value: 1 } },
      vertexShader: 'varying float vA; void main(){ vA = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float day, pen, seen; varying float vA; void main(){ if (vA > pen) discard; float tip = smoothstep(.06, .0, pen - vA) * step(pen, .999); vec3 c = mix(vec3(.24, .7, 1.), vec3(1.), tip); float a = seen * (.75 + tip); gl_FragColor = mix(vec4(c * a, 0.), vec4(mix(vec3(.02, .3, .62), vec3(0., .55, 1.), tip) * min(a, 1.), min(a, 1.)), day); }',
    });
    const mesh = new THREE.Mesh(mergeGeometries(curves.map((c) => line(c))), m);
    body.add(mesh);
    return { mesh, m };
  });
  // Drafting paper behind it
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), new THREE.ShaderMaterial({
    ...LIGHT, uniforms: { day: shared.day, seen: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float day, seen; varying vec2 vP;
      float grid(float s, float w){ vec2 g = abs(fract(vP / s + .5) - .5) * s; vec2 f = fwidth(vP); vec2 l = smoothstep(w + f, vec2(w), g); return max(l.x, l.y); }
      void main(){ float a = (grid(.2, .001) * .22 + grid(1., .003) * .5) * smoothstep(2.15, .9, length(vP * vec2(1.15, .95))) * seen; gl_FragColor = mix(vec4(vec3(.2, .62, 1.) * a, 0.), vec4(vec3(.04, .36, .7) * a, a), day); }`,
  }));
  paper.position.z = -1.7;
  body.add(paper);

  // ---- People, as points of light. Then the points run along the lines, and at the end the people are back, round the phone.
  const count = phone ? 2200 : 4600;
  const person = mergeGeometries([new THREE.SphereGeometry(0.3, 24, 18).translate(0, 0.62, 0), new THREE.SphereGeometry(0.58, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.12, 0.62).translate(0, -0.42, 0)].map((g) => g.toNonIndexed()));
  const crowd: [number, number, number, number][] = [[0, -0.1, 0.5, 1.5], [-1.08, 0.12, -0.5, 1.02], [1.08, 0.12, -0.5, 1.02]];
  const round: [number, number, number, number][] = [[-1.3, -0.85, -0.2, 0.78], [1.3, -0.85, -0.2, 0.78]];
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(person));
  Object.assign(sampler, { randomFunction: random });
  sampler.build();
  const ends = [0, 1, 2].map(() => new Float32Array(count * 3));
  const at = new THREE.Vector3();
  const lines = drawings.flatMap((curves, i) => curves.flatMap((c) => c.map((p) => [p, i] as const)));
  for (let i = 0; i < count; i++) {
    const u = random();
    [crowd[u < 0.5 ? 0 : u < 0.75 ? 1 : 2], round[i % 2]].forEach(([x, y, z, s], k) => { sampler.sample(at); ends[k * 2].set([at.x * s + x, at.y * s + y, at.z * s + z], i * 3); });
    const [p, layer] = lines[Math.floor(random() * lines.length)];
    ends[1].set([p.x, p.y, (layer - 2.5) * 0.52], i * 3);
  }
  const cloud = new THREE.BufferGeometry();
  ends.forEach((e, k) => cloud.setAttribute(k ? `s${k}` : 'position', new THREE.BufferAttribute(e, 3)));
  cloud.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(count).map(random), 1));
  const people = new THREE.Points(cloud, new THREE.ShaderMaterial({
    ...LIGHT, uniforms: { ...shared, to: { value: 0 }, seen: { value: 0 }, tall: { value: 1 } },
    vertexShader: `
      attribute vec3 s1, s2; attribute float seed; uniform float time, to, tall; varying float vS;
      void main(){
        float k = clamp(fract(to) * 1.5 - seed * .5, 0., 1.); k = k * k * (3. - 2. * k);
        vec3 p = to < 1. ? mix(position, s1, k) : to < 2. ? mix(s1, s2, k) : s2;
        float fly = sin(k * 3.1416);
        p += fly * .55 * vec3(sin(seed * 40. + time), cos(seed * 63. + time * 1.3), sin(seed * 91.));
        p += .014 * vec3(sin(time * 1.4 + seed * 50.), cos(time * 1.1 + seed * 70.), 0.);
        vec4 v = modelViewMatrix * vec4(p, 1.);
        vS = seed; gl_PointSize = (.024 + .03 * fract(seed * 9.)) * tall / -v.z; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: 'uniform float day, seen; varying float vS; void main(){ float a = smoothstep(.5, .05, length(gl_PointCoord - .5)) * seen; gl_FragColor = mix(vec4(mix(vec3(.12, .6, .95), vec3(.7, .92, 1.), step(.75, vS)) * a, 0.), vec4(mix(vec3(.01, .3, .62), vec3(0., .5, .95), step(.7, vS)) * a, a), day); }',
  }));
  people.frustumCulled = false;
  group.add(people);

  // ---- Screens: drawn first, coloured after
  const mockups = [home, grades, schedule].map((map, i) => {
    const m = new THREE.ShaderMaterial({
      transparent: true, uniforms: { map: { value: map }, plan: { value: wireframe(i) }, done: { value: 0 }, seen: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D map, plan; uniform float done, seen; varying vec2 vUv;
        void main(){ float y = 1. - vUv.y; float d = done * 1.1 - .05;
          if (y > seen) discard;
          vec3 c = y < d ? texture2D(map, vUv).rgb : texture2D(plan, vUv).rgb;
          c += vec3(.5, .9, 1.) * smoothstep(.02, .0, abs(y - d)) * step(.001, done) * step(done, .999);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(face(SCREEN.w, SCREEN.h, 0.16), m);
    const back = new THREE.Mesh(plate(rounded(SCREEN.w + 0.04, SCREEN.h + 0.04, 0.18) as THREE.Shape, 0.03, 0.008).translate(0, 0, -0.02), steel);
    const card = new THREE.Group();
    card.add(mesh, back);
    group.add(card);
    return { card, u: m.uniforms, back };
  });

  // ---- Tasks, running between two guardrails round the phone
  const track = new THREE.Group();
  track.rotation.x = 0.3;
  const RING = { x: 1.42, z: 1.05 };
  const oval = (y: number, grow = 0) => new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos((i / 48) * Math.PI * 2) * (RING.x + grow), y, Math.sin((i / 48) * Math.PI * 2) * (RING.z + grow))), true);
  const rails = new THREE.Group();
  const post = steel.clone();
  rails.add(new THREE.Mesh(mergeGeometries([-0.27, 0.27].map((y) => new THREE.TubeGeometry(oval(y), 160, 0.024, 12, true))), post));
  const safe = new THREE.MeshBasicMaterial({ toneMapped: false });
  rails.add(new THREE.Mesh(mergeGeometries([-0.27, 0.27].map((y) => new THREE.TubeGeometry(oval(y, 0.022), 160, 0.009, 8, true))), safe));
  rails.add(new THREE.Mesh(mergeGeometries(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return new THREE.CylinderGeometry(0.014, 0.014, 0.54, 10).translate(Math.cos(a) * (RING.x + 0.05), 0, Math.sin(a) * (RING.z + 0.05)); })), post));
  track.add(rails);
  const names = ['Sign in', 'Home', 'Grades', 'Schedule', 'Messages', 'Offline', 'Alerts', 'Tests'];
  const slab = new RoundedBoxGeometry(0.56, 0.36, 0.05, 3, 0.022);
  const tiles = names.map((name, i) => {
    const tile = new THREE.Group();
    tile.add(new THREE.Mesh(slab, navy), new THREE.Mesh(face(0.51, 0.31, 0.03).translate(0, 0, 0.0265), mat('#ffffff', 0.1, 0.4, { clearcoat: 0.6, map: drawn(408, 248, (g) => {
      g.fillStyle = '#f3f8fb'; g.fillRect(0, 0, 408, 248); g.fillStyle = '#1699E5'; g.fillRect(0, 0, 16, 248);
      g.strokeStyle = '#0b74b8'; g.lineWidth = 12; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.roundRect(46, 46, 62, 62, 14); g.stroke(); g.beginPath(); g.moveTo(60, 78); g.lineTo(74, 92); g.lineTo(98, 60); g.stroke();
      g.fillStyle = '#04203f'; g.font = '700 56px "Chakra Petch"'; g.fillText(name, 130, 98, 262); g.fillStyle = '#a9bccb'; g.fillRect(46, 148, 300, 16); g.fillRect(46, 184, 200, 16);
    }) })));
    track.add(tile);
    return { tile, i };
  });
  group.add(track);

  // ---- Helpers and the light they work with
  const helpers = [0, 1, 2, 3, 4].map((i) => ({ ...helper(i, glow, white, navy, black, steel), pos: new THREE.Vector3(...away[i]), look: new THREE.Vector3() }));
  const beams = helpers.map(({ group: g }) => {
    group.add(g);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.05, 1, 12, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      ...LIGHT, side: THREE.DoubleSide, uniforms: { day: shared.day, seen: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float day, seen; varying vec2 vUv; void main(){ float a = seen * (.25 + .5 * vUv.y); gl_FragColor = mix(vec4(vec3(.3, .8, 1.) * a, 0.), vec4(vec3(.05, .5, .9) * a, a), day); }',
    }));
    group.add(m);
    return m;
  });
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.5), new THREE.ShaderMaterial({
    ...LIGHT, uniforms: { day: shared.day, seen: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float day, seen; varying vec2 vUv; void main(){ float y = vUv.y - .5; float a = (smoothstep(.03, .0, abs(y)) + smoothstep(.5, 0., y) * step(0., y) * .3) * smoothstep(0., .12, vUv.x) * smoothstep(1., .88, vUv.x) * seen; gl_FragColor = mix(vec4(vec3(.35, .9, 1.) * a, 0.), vec4(vec3(0., .5, .85) * a, a), day); }',
  }));
  scan.position.z = 0.35;
  group.add(scan);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, ...LIGHT, toneMapped: false }));
  halo.position.z = -1.4;
  halo.scale.set(6, 7, 1);
  halo.renderOrder = -1;
  group.add(halo);

  // The name on the back
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62).rotateY(Math.PI).translate(0, -0.35, -0.026), new THREE.MeshStandardMaterial({ color: '#dfe9f1', metalness: 0.9, roughness: 0.3, alphaMap: je, transparent: true, clippingPlanes: [layers[0].cut] }));
  layers[0].group.add(mark);

  const inks = [paper, people, scan, ...pencil.map((p) => p.mesh), ...beams].map((m) => m.material as THREE.Material);
  const [target, ground, eye] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const turnAt = [0, -0.62, -0.5, -0.12, 0.3, -0.66, 0.0];
  const tiltAt = [0, 0.2, 0.16, 0.02, 0.1, 0.14, 0.02];
  const between = (list: number[], p: number) => { const i = clamp(Math.floor(p - 0.5), 0, 5); return lerp(list[i], list[i + 1], ease(p, i + 0.72, i + 1.28)); };

  /** p: 0 to 7, the step and how far it is. aim: the pointer. */
  const update = (p: number, t: number, dt: number, still: boolean, aim: THREE.Vector2, tall: number, day: number) => {
    const sway = still ? 0 : 1;
    body.rotation.set(between(tiltAt, p) - aim.y * 0.1, between(turnAt, p) + (Math.sin(t * 0.5) * 0.07 + aim.x * 0.2) * sway + ease(p, 6, 6.55) * -0.24, 0);
    const spread = ease(p, 0.9, 1.6) * (1 - 0.72 * ease(p, 2.75, 3.2) + 0.72 * ease(p, 4.75, 5.05)) * (1 - ease(p, 5.5, 5.82));

    people.material.uniforms.to.value = p < 3 ? ease(p, 0.78, 1.3) * 0.9999 : 1.0001 + ease(p, 6.1, 6.6) * 0.9999;
    people.material.uniforms.seen.value = Math.max(1 - ease(p, 1.25, 1.65), ease(p, 6.05, 6.35) * 0.85);
    people.material.uniforms.tall.value = tall;
    people.visible = people.material.uniforms.seen.value > 0;
    people.rotation.y = p < 3 ? body.rotation.y : aim.x * 0.12 * sway;
    people.rotation.x = p < 3 ? body.rotation.x : 0;

    paper.material.uniforms.seen.value = ease(p, 0.9, 1.3) * (1 - ease(p, 5.6, 6));
    paper.visible = paper.material.uniforms.seen.value > 0;
    layers.forEach((l, i) => {
      const z = depth[i] + (i - 2.5) * 0.52 * spread;
      const made = still ? +(p > 5) : ease(p, 5.02 + i * 0.045, 5.24 + i * 0.045);
      const { mesh, m } = pencil[i];
      mesh.position.z = z;
      m.uniforms.pen.value = ease(p, 1.02 + i * 0.05, 1.5 + i * 0.05);
      m.uniforms.seen.value = (1 - ease(p, 2.8, 3.1) * 0.55 + ease(p, 4.75, 5) * 0.55) * (1 - made);
      mesh.visible = m.uniforms.pen.value > 0 && m.uniforms.seen.value > 0;
      l.group.visible = made > 0;
      l.group.position.z = z;
      group.getWorldPosition(ground);
      l.cut.constant = ground.y + lerp(-2.1, 2.1, made) * group.scale.y;
    });
    screen.uniforms.on.value = ease(p, 6.02, 6.4);

    mockups.forEach(({ card, u, back }, i) => {
      const side = [0, -1, 1][i];
      const come = ease(p, 3.02 + i * 0.05, 3.3 + i * 0.05);
      const go = ease(p, 3.92, 4.2);
      u.seen.value = come;
      u.done.value = ease(p, 3.42 + i * 0.07, 3.72 + i * 0.07);
      card.visible = come > 0 && go < 1;
      back.visible = come === 1;
      card.position.set(side * 0.74 * come * (1 - go), 0.05 * Math.sin(t * 1.1 + i) * sway - (side ? 0.06 : 0), 0.75 + (side ? -0.35 : 0.25) - go * 0.8);
      card.rotation.set(0, side * -0.42 * come + aim.x * 0.12 * sway, 0);
      card.scale.setScalar(Math.max(0.001, (side ? 0.72 : 0.8) * (1 - go)));
    });

    const [laid, gone] = [ease(p, 3.95, 4.3), ease(p, 5.28, 5.44)];
    track.visible = laid > 0 && gone < 1;
    rails.scale.set(laid * (1 + gone * 0.35), 1, laid * (1 + gone * 0.35));
    post.opacity = safe.opacity = 1 - gone;
    post.transparent = safe.transparent = gone > 0;
    safe.color.set('#1fa8f5').multiplyScalar(1 + 0.25 * Math.sin(t * 3) * sway).lerp(SAFE, day);
    tiles.forEach(({ tile, i }) => {
      const come = ease(p, 4.15 + i * 0.045, 4.35 + i * 0.045);
      const used = ease(p, 5.1 + i * 0.05, 5.26 + i * 0.05);
      const a = (i / names.length) * Math.PI * 2 + t * 0.22 * sway + p * 0.7;
      tile.visible = come > 0 && used < 1;
      tile.position.set(Math.cos(a) * RING.x, (1 - come) * 1.6, Math.sin(a) * RING.z).multiplyScalar(1 - used);
      tile.rotation.y = Math.PI / 2 - a;
      tile.scale.setScalar(Math.max(0.001, come * (1 - used)));
    });

    scan.position.y = lerp(1.85, -1.85, ease(p, 5.62, 5.96));
    scan.material.uniforms.seen.value = ease(p, 5.58, 5.64) * (1 - ease(p, 5.94, 6));
    scan.visible = scan.material.uniforms.seen.value > 0;
    halo.material.color.setScalar((0.16 + 0.3 * ease(p, 6, 6.5)) * (1 - day));

    // Helpers fly to their posts in their own time
    const step = clamp(Math.floor(p + 0.12), 0, 6);
    helpers.forEach((h, i) => {
      const [x, y, z] = POSTS[step][i];
      target.set(x * 0.93 + Math.sin(t * 0.9 + i * 2) * 0.05 * sway, y + Math.sin(t * 1.4 + i * 1.3) * 0.07 * sway, z);
      const before = h.pos.x;
      h.pos.lerp(target, still ? 1 : 1 - Math.exp(-dt * (3.4 - i * 0.25)));
      h.group.position.copy(h.pos);
      h.group.visible = h.pos.y < 3.2 && h.pos.y > -2.8;
      // Looks at its work, or at us when it is done
      if (step === 6 || step === 2) target.set(x * 0.4, y - 0.3, 5); else target.set(-x * 0.25, y * 0.45, z + 1.15);
      h.look.lerp(target, still ? 1 : 1 - Math.exp(-dt * 5));
      ground.copy(h.look).applyMatrix4(group.matrixWorld);
      h.group.lookAt(ground);
      h.group.rotateZ(clamp((before - h.pos.x) / Math.max(dt, 0.001), -4, 4) * 0.12);
      h.eyes.forEach((e) => e.scale.set(1, still || (t + i * 1.7) % 4.3 > 0.14 ? 1 : 0.1, 1));
      h.jet.color.setScalar((0.5 + 0.12 * Math.sin(t * 20 + i) * sway) * (1 - day));

      // Beams: while drawing the screens and while building
      const busy = Math.max(ease(p, 3.05, 3.15) * (1 - ease(p, 3.8, 3.9)), ease(p, 5.02, 5.1) * (1 - ease(p, 5.5, 5.58))) * +(i < 4);
      const beam = beams[i];
      beam.visible = busy > 0;
      beam.material.uniforms.seen.value = busy * (still ? 1 : 0.7 + 0.3 * Math.sin(t * 13 + i * 2));
      eye.set(Math.sin(t * 2.3 + i * 1.6) * 0.5 + (i % 2 ? 0.15 : -0.15), step === 3 ? lerp(1.2, -1.2, ease(p, 3.1, 3.75)) : lerp(-1.3, 1.3, ease(p, 5.02, 5.45)), step === 3 ? 1 : 0.2);
      target.copy(h.pos).sub(eye);
      beam.position.copy(eye);
      beam.scale.set(1, Math.max(0.01, target.length() - 0.22), 1);
      beam.quaternion.setFromUnitVectors(UP, target.normalize());
    });
  };
  return { group, update, inks };
}
