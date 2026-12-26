import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { grain } from './parts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type V2 = [number, number];
type V3 = [number, number, number];
type Colour = 'white' | 'navy' | 'slate' | 'black' | 'eye';
type Joint = 'head' | 'torso' | 'hips' | 'thigh' | 'shin' | 'foot' | 'pad' | 'shoulder' | 'elbow' | 'wrist';
interface Shape { name: string; joint: Joint; colour: Colour; pair: 0 | 1; geo: THREE.BufferGeometry }

/** The armour plates, sculpted by scripts/sculpt-robot.mjs. */
async function loadShapes(): Promise<Shape[]> {
  const res = await fetch('/assets/scene/robot.bin');
  if (!res.ok) throw new Error(`robot.bin: ${res.status}`);
  const [buf] = await Promise.all([res.arrayBuffer(), MeshoptDecoder.ready]);
  const head = new DataView(buf).getUint32(0, true);
  const parts = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, head))) as Record<string, Omit<Shape, 'name' | 'geo'> & { v: number; i: number; p: V2; x: V2 }>;
  const unpack = (n: number, size: number, [at, length]: V2, mode: string) => {
    const out = new Uint8Array(n * size);
    MeshoptDecoder.decodeGltfBuffer(out, n, size, new Uint8Array(buf, 4 + head + at, length), mode);
    return out.buffer;
  };
  return Object.entries(parts).map(([name, m]) => {
    const pn = new Int16Array(unpack(m.v, 12, m.p, 'ATTRIBUTES'));
    const half = (from: number, scale: number) => new THREE.BufferAttribute(Float32Array.from({ length: m.v * 3 }, (_, i) => pn[Math.floor(i / 3) * 6 + from + (i % 3)] / scale), 3);
    const geo = new THREE.BufferGeometry().setAttribute('position', half(0, 8000)).setAttribute('normal', half(3, 32000));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(unpack(m.i, 2, m.x, 'TRIANGLES')), 1));
    return { name, joint: m.joint, colour: m.colour, pair: m.pair, geo };
  });
}

// ---- Mechanics, all built from a few turned and bent shapes
const ringed = (r: number, depth: number): THREE.Vector2[] => {
  // Profile of a joint disc seen edge-on: raised rim, stepped rings, hub.
  const steps: V2[] = [[0, 0.62], [0.16, 0.62], [0.18, 0.42], [0.3, 0.42], [0.33, 0.6], [0.4, 0.6], [0.43, 0.4], [0.56, 0.4], [0.59, 0.66], [0.67, 0.66], [0.7, 0.46], [0.82, 0.5], [0.85, 0.94], [0.95, 1], [1, 0.9], [1, -1], [0, -1]];
  return steps.map(([a, b]) => new THREE.Vector2(a * r, b * depth * 0.5));
};
const disc = (r: number, depth: number, x: number, y: number, z: number, side = 1) =>
  new THREE.LatheGeometry(ringed(r, depth), 48).rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2).translate(x, y, z);
const ringX = (r: number, t: number, x: number, y: number, z: number) => new THREE.TorusGeometry(r, t, 10, 56).rotateY(Math.PI / 2).translate(x, y, z);
const cable = (r: number, ...pts: V3[]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 24, r, 8);
const bar = (r: number, a: V3, b: V3, r2 = r) => {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const g = new THREE.CylinderGeometry(r2, r, p.distanceTo(q), 20);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
  return g.translate(...p.add(q).multiplyScalar(0.5).toArray());
};
const orb = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 28, 20).scale(sx, sy, sz).translate(x, y, z);
const pill = (r: number, a: V3, b: V3) => mergeGeometries([bar(r, a, b), orb(r, ...a), orb(r, ...b)]);
/** Stack of rings, like a spine or a bellows. */
const bellows = (y0: number, y1: number, r: number, n: number, z = 0) => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n * 4; i++) pts.push(new THREE.Vector2(r * (i % 4 < 2 ? 1 : 0.8), y0 + ((y1 - y0) * i) / (n * 4)));
  return new THREE.LatheGeometry(pts, 32).translate(0, 0, z);
};
/** Piston: a dark sleeve with a bright rod sliding out. Returns [sleeve, rod]. */
const piston = (r: number, a: V3, b: V3): [THREE.BufferGeometry, THREE.BufferGeometry] => {
  const mid = a.map((v, i) => v + (b[i] - v) * 0.55) as V3;
  return [bar(r, a, mid), bar(r * 0.55, mid, b)];
};
const mirror = (g: THREE.BufferGeometry) => {
  const m = g.clone().scale(-1, 1, 1);
  const x = m.index!.array;
  for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]];
  return m;
};

export interface Pose {
  /** head: turn, nod, tilt */
  head: V3;
  /** body: turn, lean */
  body: V2;
  /** each arm: raise forwards, raise sideways, elbow, wrist */
  right: [number, number, number, number];
  left: [number, number, number, number];
  /** each leg: forwards, sideways, knee */
  rightLeg: V3;
  leftLeg: V3;
}
export const REST: Pose = { head: [0, 0, 0], body: [0, 0], right: [0, 0.13, 0.12, 0], left: [0, 0.13, 0.12, 0], rightLeg: [0.02, 0.12, 0.08], leftLeg: [0.02, 0.12, 0.08] };

/** Sculpted at 8 units tall, shown at this size. */
const SIZE = 0.65;
const FOOT = 1.2;
const [THIGH, SHIN, ANKLE, HIP] = [1.78, 2.17, 0.55 * FOOT, 0.1];
const [UPPER_ARM, FOREARM, HAND] = [1.35, 1.03, 1.32];

/** Rolled up: knees to the chest, arms round them, head down. */
const TUCK: Pose = { head: [0, 0.55, 0], body: [0, 0.8], right: [1.15, 0.1, 2.1, 0], left: [1.15, 0.1, 2.1, 0], rightLeg: [2.05, 0.1, 2.45], leftLeg: [2.05, 0.1, 2.45] };
/** When each part of the body starts to fold, 0 to 1: feet first, head last. */
const TURN: Record<Joint, number> = { foot: 0, shin: 0.12, wrist: 0.16, elbow: 0.3, thigh: 0.36, hips: 0.5, shoulder: 0.56, pad: 0.68, torso: 0.8, head: 1 };
interface Plate { mesh: THREE.Mesh; anchor: THREE.Object3D; centre: THREE.Vector3; late: number; tone: number; dir: THREE.Vector3; turn: THREE.Quaternion; size: number }

export async function makeRobot() {
  const shapes = await loadShapes();
  // Metal paint under a polished lacquer, worn to bare metal along the edges, with fine scratches
  const armour = (s: THREE.WebGLProgramParametersWithUniforms) => {
    s.uniforms.grain = { value: grain() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn, vSide;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vOwn = position; vSide = abs(normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D grain; varying vec3 vOwn, vSide;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 skin = vSide.y > .6 ? vOwn.xz : vSide.x > vSide.z ? vOwn.zy : vOwn.xy;
        vec2 cloud = texture2D(grain, skin * .45).rg, dots = texture2D(grain, skin * 4.).rg, hair = texture2D(grain, skin * vec2(.9, 9.)).rg;
        vec3 bend = fwidth(normalize(vNormal)), size = fwidth(vViewPosition);
        float edge = smoothstep(5., 16., length(bend) / max(length(size), 1e-4)) * smoothstep(.42, .62, dots.r * .5 + cloud.g * .5);
        float scratch = smoothstep(.74, .84, hair.r) * smoothstep(.5, .7, cloud.r);
        diffuseColor.rgb *= .95 + .08 * cloud.r;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .45, .48), edge * .5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * (.75 + .5 * cloud.g) + scratch * .15 - edge * .1, .08, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 1., edge);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(dots - .5, 0.) * .025 + vec3(scratch * .05));')
      .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal = normalize(clearcoatNormal + vec3(cloud - .5, 0.) * .03);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= 1. - edge; material.clearcoatRoughness = clamp(material.clearcoatRoughness + scratch * .25 + (dots.g - .5) * .06, .04, 1.);');
  };
  const paint = (color: string, metalness: number, roughness: number, extra: THREE.MeshPhysicalMaterialParameters = {}) => {
    const m = new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat: 1, clearcoatRoughness: 0.07, ...extra });
    m.onBeforeCompile = armour;
    m.userData.kind = 'armour';
    return m;
  };
  const black = paint('#101316', 0.85, 0.36, { side: THREE.DoubleSide });
  const steel = new THREE.MeshStandardMaterial({ color: '#8b959e', metalness: 1, roughness: 0.2 });
  const knuckle = paint('#dfe2e5', 0.5, 0.34);
  const eyes = new THREE.MeshBasicMaterial({ color: '#1699E5' });
  const colours: Record<Colour, THREE.Material> = { white: knuckle, navy: paint('#1d2a55', 0.6, 0.32), slate: paint('#46506f', 0.6, 0.34), black, eye: eyes };

  const group = new THREE.Group(); // plates live here, so they can leave the body
  const root = new THREE.Group(); // the mechanics
  root.scale.setScalar(SIZE);
  group.add(root);
  const add = (to: THREE.Object3D, mat: THREE.Material, ...g: THREE.BufferGeometry[]) => to.add(new THREE.Mesh(mergeGeometries(g.map((x) => (x.deleteAttribute('uv'), x))), mat));
  const joint = (to: THREE.Object3D, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); to.add(g); return g; };
  const both = (f: (k: number) => THREE.BufferGeometry[]) => [...f(1), ...f(-1)];
  // Hips
  const hips = joint(root, 0, 0, 0);
  add(hips, black, bellows(0.2, 0.75, 0.27, 5, -0.02), ...both((k) => [
    orb(0.27, 0.42 * k, -HIP, 0), disc(0.24, 0.24, 0.6 * k, -HIP, 0, k), bar(0.12, [0.1 * k, -0.2, 0], [0.42 * k, -HIP, 0]),
    cable(0.03, [0.16 * k, -0.3, 0.16], [0.24 * k, -0.42, 0.24], [0.36 * k, -0.62, 0.22], [0.42 * k, -0.9, 0.1]),
    cable(0.024, [0.2 * k, 0.1, 0.28], [0.36 * k, 0.02, 0.32], [0.48 * k, -0.16, 0.26], [0.5 * k, -0.4, 0.16]),
    cable(0.026, [0.16 * k, -0.1, -0.24], [0.34 * k, -0.24, -0.32], [0.42 * k, -0.6, -0.2]),
  ]));

  // Legs
  const makeLeg = (k: 1 | -1) => {
    const thigh = joint(hips, 0.45 * k, -HIP, 0);
    add(thigh, black, bar(0.16, [0.02 * k, 0, 0], [0, -THIGH, 0], 0.14));
    const shin = joint(thigh, 0, -THIGH, 0);
    const pistons = [-1, 1].map((q) => piston(0.036, [0.12 * q, 0.34, -0.12], [0.12 * q, -0.55, -0.2]));
    add(shin, black, disc(0.21, 0.5, 0, 0, -0.02, 1), disc(0.21, 0.5, 0, 0, -0.02, -1), bar(0.13, [0, 0.05, 0], [0, -SHIN, 0], 0.09), new THREE.BoxGeometry(0.34, 0.3, 0.3).translate(0, 0.02, 0.04), ...pistons.map((p) => p[0]));
    add(shin, steel, ...pistons.map((p) => p[1]), ...[-1, 1].flatMap((q) => [ringX(0.17, 0.014, 0.245 * q, 0, -0.02), ringX(0.09, 0.011, 0.225 * q, 0, -0.02)]));
    const foot = joint(shin, 0, -SHIN, 0);
    foot.scale.setScalar(FOOT);
    const [sleeve, rod] = piston(0.032, [0, 0.42, -0.16], [0, -0.16, -0.3]);
    add(foot, black, orb(0.15, 0, 0, 0), bellows(-0.12, 0.3, 0.13, 4), disc(0.13, 0.42, 0, -0.1, -0.12, 1), disc(0.13, 0.42, 0, -0.1, -0.12, -1), sleeve);
    add(foot, steel, rod, ...[-1, 1].map((q) => ringX(0.1, 0.011, 0.2 * q, -0.1, -0.12)));
    return { thigh, shin, foot };
  };
  const legs = { 1: makeLeg(1), [-1]: makeLeg(-1) } as Record<1 | -1, ReturnType<typeof makeLeg>>;

  // Torso, turning at the waist
  const torso = joint(hips, 0, 0.35, 0);
  add(torso, black, bellows(-0.15, 0.6, 0.3, 6, 0), bellows(1.7, 2.3, 0.2, 6, -0.02), ...both((k) => [
    orb(0.2, 0.72 * k, 1.6, -0.03), disc(0.2, 0.26, 0.66 * k, 1.5, 0.06, k),
    // armpit: a bundle running from the chest into the arm
    ...[0, 1, 2, 3].map((i) => cable(0.028, [0.6 * k, 1.42 - i * 0.07, 0.24 - i * 0.12], [0.74 * k, 1.36 - i * 0.05, 0.22 - i * 0.12], [0.86 * k, 1.32, 0.12 - i * 0.07])),
    // neck
    cable(0.045, [0.26 * k, 1.74, 0.2], [0.2 * k, 1.95, 0.19], [0.14 * k, 2.15, 0.12], [0.09 * k, 2.32, 0.06]),
    cable(0.04, [0.32 * k, 1.76, -0.02], [0.25 * k, 1.98, 0.02], [0.18 * k, 2.2, 0], [0.13 * k, 2.36, -0.02]),
    cable(0.04, [0.22 * k, 1.78, -0.24], [0.2 * k, 2.02, -0.2], [0.15 * k, 2.24, -0.15], [0.1 * k, 2.42, -0.1]),
  ]));
  add(torso, steel, ...both((k) => [ringX(0.17, 0.012, 0.785 * k, 1.5, 0.06), bar(0.022, [0.12 * k, 1.75, 0.2], [0.08 * k, 2.15, 0.16])]));

  // Head
  const head = joint(torso, 0, 1.86, 0.02);
  add(head, black, ...both((k) => [cable(0.02, [0.2 * k, 0.42, -0.2], [0.18 * k, 0.24, -0.24], [0.12 * k, 0.05, -0.18])]));

  // Arms
  const arm = (k: 1 | -1) => {
    const pad = joint(torso, 0.95 * k, 1.68, -0.03);
    const shoulder = joint(torso, 0.95 * k, 1.68, -0.03);
    add(shoulder, steel, new THREE.TorusGeometry(0.13, 0.012, 8, 40).rotateY(0.25 * k).translate(-0.02 * k, -0.18, 0.19), new THREE.TorusGeometry(0.06, 0.01, 8, 32).rotateY(0.25 * k).translate(-0.02 * k, -0.18, 0.18));
    add(shoulder, black, orb(0.17, 0, -0.05, 0), disc(0.17, 0.26, 0, -0.16, 0).rotateY(-Math.PI / 2 + 0.25 * k).translate(-0.05 * k, -0.02, 0.05), cable(0.026, [-0.13 * k, -0.2, 0.12], [-0.17 * k, -0.42, 0.15], [-0.12 * k, -0.7, 0.12]), cable(0.026, [-0.17 * k, -0.2, 0.02], [-0.21 * k, -0.44, 0.04], [-0.16 * k, -0.7, 0.03]), bar(0.13, [0.02 * k, 0, 0], [0.01 * k, -UPPER_ARM, 0], 0.12));
    const elbow = joint(shoulder, 0.01 * k, -UPPER_ARM, 0);
    const pistons = [-1, 1].map((q) => piston(0.028, [0.07 * q, 0.26, 0.09], [0.08 * q, -0.34, 0.12]));
    add(elbow, black, disc(0.135, 0.36, 0, 0, 0, 1), disc(0.135, 0.36, 0, 0, 0, -1), new THREE.BoxGeometry(0.22, 0.34, 0.2).translate(0, 0.02, -0.02), new THREE.BoxGeometry(0.13, 0.5, 0.1).translate(0, -0.02, 0.12),
      ...[-1, 1].map((q) => cable(0.02, [0.13 * q, 0.3, -0.08], [0.155 * q, 0.1, -0.14], [0.15 * q, -0.1, -0.13], [0.12 * q, -0.3, -0.08])), bar(0.11, [0, 0.1, 0], [0, -FOREARM, 0], 0.1), orb(0.12, 0, -FOREARM, 0), new THREE.CylinderGeometry(0.15, 0.13, 0.1, 24).translate(0, -FOREARM + 0.02, 0), ...pistons.map((p) => p[0]));
    add(elbow, steel, ...pistons.map((p) => p[1]), ...[-1, 1].flatMap((q) => [ringX(0.11, 0.011, 0.175 * q, 0, 0), ringX(0.06, 0.009, 0.16 * q, 0, 0)]));
    const wrist = joint(elbow, 0, -FOREARM, 0);
    wrist.scale.setScalar(HAND);
    const fingers: THREE.BufferGeometry[] = [];
    const caps: THREE.BufferGeometry[] = [];
    [-0.078, -0.027, 0.027, 0.078].forEach((z, i) => {
      const l = [0.8, 1, 1.05, 0.92][i];
      const pts: V3[] = [[0.03, -0.27, z], [0.03, -0.27 - 0.115 * l, z * 1.05], [-0.015, -0.27 - 0.205 * l, z * 1.05], [-0.07, -0.27 - 0.27 * l, z]];
      pts.slice(1).forEach((p, j) => {
        const [a, b]: V3[] = [[pts[j][0] * k, pts[j][1], pts[j][2]], [p[0] * k, p[1], p[2]]];
        fingers.push(pill(0.021 - j * 0.002, a, b));
        const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
        const cap = new THREE.BoxGeometry(0.03, d.length() * 0.7, 0.044).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()));
        caps.push(cap.translate((a[0] + b[0]) / 2 + 0.014 * k, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
      });
    });
    const thumb: V3[] = [[0, -0.1, 0.09], [-0.03 * k, -0.2, 0.16], [-0.06 * k, -0.3, 0.17]];
    add(wrist, black, orb(0.09, 0, -0.16, 0, 0.5, 1.2, 1), ...fingers, pill(0.025, thumb[0], thumb[1]), pill(0.022, thumb[1], thumb[2]));
    add(wrist, knuckle, ...caps, bar(0.03, [0.006 * k, -0.115, 0.104], [-0.022 * k, -0.185, 0.156]), bar(0.028, [-0.03 * k, -0.215, 0.168], [-0.05 * k, -0.285, 0.178]));
    return { pad, shoulder, elbow, wrist };
  };
  const arms = { 1: arm(1), [-1]: arm(-1) } as Record<1 | -1, ReturnType<typeof arm>>;

  // Armour: one mesh per plate, so each can travel on its own
  const plates: Plate[] = [];
  const anchorOf = (j: Joint, k: 1 | -1) => (j === 'hips' ? hips : j === 'torso' ? torso : j === 'head' ? head : j === 'thigh' || j === 'shin' || j === 'foot' ? legs[k][j] : arms[k][j]);
  for (const { joint: j, colour, pair, geo } of shapes) for (const k of (pair ? [1, -1] : [1]) as (1 | -1)[]) {
    const g = k > 0 ? geo.clone() : mirror(geo);
    if (colour === 'black' || colour === 'eye') { // these never leave the body
      anchorOf(j, k).add(new THREE.Mesh(g, colours[colour]));
      continue;
    }
    g.computeBoundingBox();
    const centre = g.boundingBox!.getCenter(new THREE.Vector3());
    g.translate(-centre.x, -centre.y, -centre.z);
    const mesh = new THREE.Mesh(g, colours[colour]);
    group.add(mesh);
    plates.push({ mesh, anchor: anchorOf(j, k), centre, late: TURN[j], tone: 0, dir: new THREE.Vector3(), turn: new THREE.Quaternion(), size: 1 });
  }

  // Every plate gets its own place on the ball, the nearest free one, lying flat with its outside out.
  group.updateMatrixWorld(true);
  const free = plates.map((_, i, all) => {
    const y = 1 - (2 * i + 1) / all.length;
    const a = i * 2.39996;
    return new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
  });
  const unit = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const sizeOf = (p: Plate) => p.mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
  [...plates].sort((a, b) => sizeOf(b).length() - sizeOf(a).length()).forEach((p, i) => {
    const at = p.anchor.localToWorld(p.centre.clone()).sub(new THREE.Vector3(0, 0.2, 0));
    at.y *= 0.45;
    at.z *= 2.2;
    at.normalize();
    free.sort((a, b) => b.dot(at) - a.dot(at));
    p.dir.copy(free.shift()!);
    p.tone = (i * 0.618) % 1;
    const size = sizeOf(p);
    const [thin, , long] = (['x', 'y', 'z'] as const).slice().sort((a, b) => size[a] - size[b]);
    const out = unit[thin].clone().multiplyScalar(p.centre[thin] < 0 ? -1 : 1);
    const along = new THREE.Vector3(0, 1, 0).addScaledVector(p.dir, -p.dir.y).normalize();
    const own = new THREE.Matrix4().makeBasis(out, unit[long], out.clone().cross(unit[long]));
    p.turn.setFromRotationMatrix(new THREE.Matrix4().makeBasis(p.dir, along, p.dir.clone().cross(along)).multiply(own.transpose()));
    const [, mid, most] = [size.x, size.y, size.z].sort((a, b) => a - b);
    p.size = Math.min(0.62 / Math.sqrt(mid * most), 0.72 / most, 1.6); // on a ball of radius 1
  });

  /** tuck: 0 as given, 1 rolled up */
  const pose = (given: Pose, t = 0, tuck = 0) => {
    const p = given === REST || !tuck ? given : Object.fromEntries(Object.entries(given).map(([part, v]) => [part, (v as number[]).map((a, i) => a + (TUCK[part as keyof Pose][i] - a) * tuck)])) as unknown as Pose;
    torso.rotation.set(p.body[1], p.body[0], 0);
    // Legs, then the hips go where the lower foot touches the ground
    let stand = 0;
    for (const k of [1, -1] as const) {
      const [fwd, out, bend] = k > 0 ? p.leftLeg : p.rightLeg;
      const { thigh, shin, foot } = legs[k];
      thigh.rotation.set(-fwd, 0.2 * k, out * k, 'ZXY');
      shin.rotation.x = bend;
      foot.rotation.set(fwd - bend, 0, -out * k);
      stand = Math.max(stand, (THIGH * Math.cos(fwd) + SHIN * Math.cos(bend - fwd)) * Math.cos(out));
    }
    hips.position.y = stand + ANKLE + HIP;
    head.rotation.set(p.head[1], p.head[0], p.head[2], 'YXZ');
    for (const k of [1, -1] as const) {
      const [fwd, out, bend, twist] = k > 0 ? p.left : p.right;
      const { pad, shoulder, elbow, wrist } = arms[k];
      shoulder.rotation.set(-fwd, 0, out * k, 'ZXY');
      pad.rotation.set(-fwd * 0.4, 0, (out - 0.12) * 0.6 * k, 'ZXY'); // the guard only follows part of the way
      elbow.rotation.set(-bend, 0, 0);
      wrist.rotation.set(0, twist * k, 0);
    }
    eyes.color.set('#00a9c9').multiplyScalar(1.25 + Math.sin(t * 1.7) * 0.2);
  };

  const m = new THREE.Matrix4();
  const lift = new THREE.Vector3();
  const [p0, q0, one, p1] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()];
  const [spin, q1] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const ease = THREE.MathUtils.smootherstep;
  /**
   * k 0: the robot, standing under the ball's place. k 1: a ball of radius r round "at", every plate inside it.
   * On the way it rolls up, and each plate swings from its limb to its own place on the ball and locks there.
   * burst eases the plates a little off the body.
   */
  const fold = (given: Pose, k: number, at: THREE.Vector3, r: number, burst = 0, t = 0) => {
    pose(given, t, ease(k, 0, 0.42));
    const small = SIZE * THREE.MathUtils.lerp(1, 0.16 * r, ease(k, 0.3, 0.74));
    root.visible = k < 0.9;
    root.scale.setScalar(small);
    root.rotation.y = ease(k, 0.12, 0.86) * Math.PI * 2;
    root.position.set(at.x, (at.y - (hips.position.y + 0.55) * small) * ease(k, 0.1, 0.5), at.z);
    spin.setFromAxisAngle(unit.y, root.rotation.y);
    group.updateMatrixWorld(true);
    m.copy(group.matrixWorld).invert();
    for (const { mesh, anchor, centre, late, tone, dir, turn, size } of plates) {
      mesh.visible = k < 0.995;
      if (!mesh.visible) continue;
      mesh.matrix.multiplyMatrices(m, anchor.matrixWorld).decompose(p0, q0, one);
      const on = one.x;
      p1.copy(centre);
      // burst: each shell eases straight out from its own bone, a little out of step with the others
      if (burst) p1.add(lift.set(centre.x, 0, centre.z).divideScalar(Math.max(0.15, Math.hypot(centre.x, centre.z))).multiplyScalar(burst * (anchor === head ? 0.04 : 0.15) * (0.8 + 0.2 * Math.sin(t * 1.4 + late * 30))));
      p1.applyMatrix4(mesh.matrix);
      const start = 0.1 + late * 0.3 + tone * 0.08;
      const e = ease(k, start, start + 0.3);
      const sink = ease(k, 0.8 + tone * 0.06, 0.94 + tone * 0.05); // into the glass, one after the other
      q1.multiplyQuaternions(spin, turn);
      mesh.quaternion.slerpQuaternions(q0, q1, e);
      mesh.scale.setScalar(THREE.MathUtils.lerp(on, size * r, e) * (1 - 0.45 * sink));
      // round the ball rather than through it
      p1.sub(at);
      const far = p1.length();
      lift.copy(dir).applyQuaternion(spin);
      p1.divideScalar(far || 1).lerp(lift, e).normalize();
      const out = Math.sin(Math.PI * e) * 0.35 * r + Math.sin(Math.PI * ease(k, start + 0.2, start + 0.36)) * 0.05 * r; // swings wide, then snaps shut
      mesh.position.copy(p1).multiplyScalar(THREE.MathUtils.lerp(far, r * (0.96 - 0.5 * sink), e) + out).add(at);
    }
  };

  /** Everything as one plain mesh in the rest pose, to scatter light points over. */
  const surface = () => {
    fold(REST, 0, new THREE.Vector3(), 1);
    group.updateMatrixWorld(true);
    const back = group.matrixWorld.clone().invert();
    const out: THREE.BufferGeometry[] = [];
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = new THREE.BufferGeometry().setAttribute('position', o.geometry.attributes.position.clone());
      g.setIndex(o.geometry.index);
      out.push((g.index ? g.toNonIndexed() : g).applyMatrix4(back.clone().multiply(o.matrixWorld)));
    });
    return mergeGeometries(out);
  };
  return { group, fold, surface };
}
