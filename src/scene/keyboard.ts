import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Key, ROWS, skills } from '../data/skills';
import { tools } from '../data/tools';
import { ease } from './route';

// A keyboard with one key per skill, in four blocks. One unit is one key; it lies in the XZ plane with the keys up.

const { lerp } = THREE.MathUtils;
const GAP = 0.55; // between blocks
const EDGE = 0.45; // metal round the keys
const TALL = 0.4;

/** A sculpted keycap: straight foot, sides that lean in, and a dished top. Only the top carries the print. */
function cap(wide: number) {
  const n = 12; // points per corner
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const loop = (hx: number, hz: number, r: number, y: (x: number, z: number) => number, print: boolean) => {
    const from = pos.length / 3;
    for (let c = 0; c < 4; c++) for (let i = 0; i <= n; i++) {
      const a = (c + i / n) * Math.PI / 2;
      const x = [1, -1, -1, 1][c] * (hx - r) + Math.cos(a) * r;
      const z = [1, 1, -1, -1][c] * (hz - r) + Math.sin(a) * r;
      pos.push(x, y(x, z), z);
      uv.push(...(print ? [x / (wide - 0.3) + 0.5, 0.5 - z / 0.7] : [0.01, 0.01]));
    }
    return from;
  };
  const top = (x: number, z: number) => TALL - 0.035 * (1 - Math.min(1, (x / (wide / 2 - 0.15)) ** 2 * 0.3 + (z / 0.35) ** 2 * 0.7));
  const [hx, hz] = [wide / 2 - 0.045, 0.455];
  const rows = [
    loop(hx, hz, 0.06, () => 0, false),
    loop(hx - 0.01, hz - 0.01, 0.07, () => 0.1, false),
    loop(hx - 0.075, hz - 0.075, 0.1, () => TALL - 0.05, false),
    loop(hx - 0.09, hz - 0.09, 0.11, (x, z) => top(x, z) - 0.012, true),
    loop(hx - 0.115, hz - 0.115, 0.11, top, true),
    ...[0.75, 0.5, 0.25].map((k) => loop((hx - 0.115) * k, (hz - 0.115) * k, 0.11 * k, top, true)),
    loop(0.001, 0.001, 0.0005, top, true),
  ];
  const round = 4 * (n + 1);
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < round; i++) {
    const [a, b, c, d] = [rows[r] + i, rows[r] + (i + 1) % round, rows[r + 1] + i, rows[r + 1] + (i + 1) % round];
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The print on top: the logo in its own colour, with the name beside it where there is room. */
function print({ tool, word, wide = 1 }: Key, back: string, ink: string) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.round(256 * (wide - 0.3) / 0.7), 256];
  const g = c.getContext('2d')!;
  g.fillStyle = back;
  g.fillRect(0, 0, c.width, 256);
  g.textBaseline = 'middle';
  g.fillStyle = ink;
  if (word) {
    g.textAlign = 'center';
    let size = 110;
    g.font = `700 ${size}px "Chakra Petch"`;
    size *= Math.min(1, (c.width - 50) / g.measureText(word).width);
    g.font = `700 ${size}px "Chakra Petch"`;
    g.fillText(word, c.width / 2, 132);
  } else if (tool) {
    const { path, colour, name } = tools[tool];
    const long = wide > 1;
    g.font = '700 74px "Chakra Petch"';
    const text = long ? Math.min(g.measureText(name).width, c.width - 220) : 0;
    const size = long ? 124 : 158;
    const x = (c.width - size - (long ? text + 28 : 0)) / 2;
    g.save();
    g.translate(x, 128 - size / 2);
    g.scale(size / 24, size / 24);
    g.fillStyle = colour;
    g.fill(new Path2D(path));
    g.restore();
    if (long) g.fillText(name, x + size + 28, 132, text);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

export function makeKeyboard(phone: boolean) {
  const group = new THREE.Group();
  const caps = new Map<number, THREE.BufferGeometry>();
  const perRow = phone ? 2 : 4; // blocks beside each other
  const lines = Math.ceil(skills.length / perRow);
  const size = {
    w: Math.max(...Array.from({ length: lines }, (_, l) => skills.slice(l * perRow, (l + 1) * perRow).reduce((a, s) => a + s.across, 0) + (perRow - 1) * GAP)) + EDGE * 2,
    d: lines * ROWS + (lines - 1) * GAP + EDGE * 2,
  };
  const metal = new THREE.MeshPhysicalMaterial({ color: '#8fa0b0', metalness: 1, roughness: 0.32, clearcoat: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: '#07182c', metalness: 0.6, roughness: 0.5 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); group.add(mesh); return mesh; };
  // The case: a metal tray with a dark well for each block
  add(new RoundedBoxGeometry(size.w, 0.5, size.d, 6, 0.16), metal, 0, -0.29, 0);
  add(new RoundedBoxGeometry(size.w - 0.5, 0.16, size.d - 0.4, 3, 0.07), dark, 0, -0.6, 0);

  const all: { key: Key; mesh: THREE.Mesh; block: number; down: number; order: number }[] = [];
  const lights: THREE.MeshBasicMaterial[] = [];
  skills.forEach((s, b) => {
    const line = Math.floor(b / perRow);
    const beside = skills.slice(line * perRow, b);
    let x0 = -size.w / 2 + EDGE + beside.reduce((a, q) => a + q.across + GAP, 0);
    const spare = size.w - EDGE * 2 - (skills.slice(line * perRow, (line + 1) * perRow).reduce((a, q) => a + q.across, 0) + (perRow - 1) * GAP);
    x0 += spare / 2;
    const z0 = -size.d / 2 + EDGE + line * (ROWS + GAP);
    add(new RoundedBoxGeometry(s.across + 0.12, 0.1, ROWS + 0.12, 3, 0.045), dark, x0 + s.across / 2, -0.075, z0 + ROWS / 2);
    const light = new THREE.MeshBasicMaterial({ toneMapped: false });
    lights.push(light);
    add(new THREE.PlaneGeometry(s.across, ROWS).rotateX(-Math.PI / 2), light, x0 + s.across / 2, -0.022, z0 + ROWS / 2);
    let [x, z] = [0, 0];
    for (const key of s.keys) {
      const wide = key.wide ?? 1;
      if (x + wide > s.across) { x = 0; z++; }
      if (!caps.has(wide)) caps.set(wide, cap(wide));
      const navy = !!key.word;
      const m = new THREE.MeshPhysicalMaterial({ map: print(key, navy ? '#0d3a78' : '#eef4f8', '#f4fbff'), roughness: 0.62, envMapIntensity: 0.55, color: navy ? '#ffffff' : '#a4adb6' });
      if (!navy && wide > 1) { m.map!.dispose(); m.map = print(key, '#eef4f8', '#04203f'); }
      const mesh = add(caps.get(wide)!, m, x0 + x + wide / 2, 0, z0 + z + 0.5);
      mesh.name = key.name;
      all.push({ key, mesh, block: b, down: 0, order: all.length });
      x += wide;
    }
  });
  // The plug, at the back in the middle
  const back = -size.d / 2;
  add(new RoundedBoxGeometry(0.9, 0.3, 0.7, 4, 0.1), metal, 0, -0.3, back - 0.3);
  add(new THREE.CylinderGeometry(0.17, 0.24, 0.6, 28).rotateX(-Math.PI / 2), dark, 0, -0.3, back - 0.9);
  const plug = new THREE.Object3D();
  plug.position.set(0, -0.3, back - 1.1);
  group.add(plug);

  const [off, glow] = [new THREE.Color(), new THREE.Color()];
  /** pressed: the name of the key that is held down. come: 0 to 1, how far the keys have landed. */
  const update = (t: number, dt: number, still: boolean, pressed: string | undefined, come: number, day: number) => {
    const lit = all.find((k) => k.key.name === pressed)?.block;
    off.setRGB(lerp(0.01, 0.3, day), lerp(0.16, 0.62, day), lerp(0.42, 0.95, day));
    glow.setRGB(lerp(0.1, 0.02, day), lerp(0.62, 0.42, day), lerp(1.35, 1, day));
    lights.forEach((l, b) => l.color.lerp(b === lit ? glow : off, still ? 1 : 1 - Math.exp(-dt * 8)));
    const typing = Math.floor(t / 0.42); // when nobody touches it, it types by itself
    for (const k of all) {
      const auto = !still && !pressed && (typing * 7919 + 13) % (all.length * 2) === k.order;
      const goal = k.key.name === pressed ? 1 : auto ? 0.75 : 0;
      k.down = still ? goal : lerp(k.down, goal, 1 - Math.exp(-dt * (goal > k.down ? 30 : 13)));
      const land = still ? 1 : ease(come, (k.order / all.length) * 0.64, (k.order / all.length) * 0.64 + 0.36);
      k.mesh.position.y = 0.05 - k.down * 0.17 + (1 - land) * (2.6 + (k.order % 5) * 0.5);
      k.mesh.rotation.set((1 - land) * 1.6, 0, (1 - land) * (k.order % 2 ? 1.1 : -1.1));
      k.mesh.scale.setScalar(Math.max(0.001, Math.min(1, land * 1.6)));
      (k.mesh.material as THREE.MeshPhysicalMaterial).emissive.setRGB(0.0, 0.05, 0.12).multiplyScalar(k.down * (1 - day * 0.6));
    }
  };
  return { group, size, plug, keys: all.map((k) => k.mesh), update };
}
