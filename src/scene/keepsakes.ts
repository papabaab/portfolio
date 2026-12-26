import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { courses } from '../data/education';
import { drawn, face, plate, rounded } from './build';
import { FIBRES, screenColour, type Uniforms } from './cable';
import { grain } from './parts';
import { LIGHT } from './studio';

// The things in the last scene: a badge, a ball, books, a cap made from a processor, and a letter in a bottle.

const { clamp } = THREE.MathUtils;
const metal = (color: string, metalness: number, roughness: number, more: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...more });
const picture = (url: string) => new THREE.ImageLoader().loadAsync(url);
/** A picture that fills a box, like object-fit: cover. */
const cover = (g: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number, up = 0.5) => {
  const s = Math.max(w / img.width, h / img.height);
  g.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) * up, img.width * s, img.height * s);
};

/** A band along a curve that lies flat towards us. */
function ribbon(points: number[][], wide: number, repeat: number) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const n = 90;
  const [pos, uv, index]: number[][] = [[], [], []];
  const side = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n);
    side.crossVectors(curve.getTangent(i / n), new THREE.Vector3(0, 0, 1)).normalize().multiplyScalar(wide / 2);
    pos.push(p.x - side.x, p.y - side.y, p.z, p.x + side.x, p.y + side.y, p.z);
    uv.push((i / n) * repeat, 0, (i / n) * repeat, 1);
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const BADGE = { w: 2.7, h: 3.86, drop: 1.62 };
/** The badge on its strap. It hangs from 0,0; `card` turns round the strap. */
export async function makeBadge() {
  const [portrait, coding, je] = await Promise.all([picture('/assets/about/portrait.webp'), picture('/assets/about/coding.webp'), picture('/assets/je-noir-blanc.png')]);
  const [W, H] = [1080, 1544];
  const base = (g: CanvasRenderingContext2D, img: HTMLImageElement, up: number, title: string, line: string, big = false) => {
    g.fillStyle = '#041c40'; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(0, 0, W, 1050); g.clip(); cover(g, img, W, 1050, up); g.restore();
    // The five fibres of the site, as the edge between picture and name
    FIBRES.forEach((c, i) => { g.fillStyle = c; g.fillRect((i * W) / 5, 1050, W / 5, 14); });
    g.fillStyle = '#f4fbff'; g.font = '700 98px "Chakra Petch"'; g.fillText(title, 64, 1200, W - 128);
    g.fillStyle = '#5cc0f7'; g.font = big ? '700 98px "Chakra Petch"' : '600 56px "Chakra Petch"'; g.fillText(line, 64, big ? 1310 : 1286, W - 128);
  };
  const front = drawn(W, H, (g) => {
    base(g, portrait, 0.25, 'Papa Amadou Diallo', 'Mobile & Full-Stack Engineer');
    g.fillStyle = '#cfe3f0'; g.font = '500 46px "Chakra Petch"'; g.fillText('Dakar, Senegal', 64, 1410); g.fillText('English · French', 64, 1472);
    g.save(); g.beginPath(); g.arc(944, 1410, 74, 0, 7); g.clip(); g.drawImage(je, 870, 1336, 148, 148); g.restore();
  });
  const back = drawn(W, H, (g) => { base(g, coding, 0.6, 'I am a Thinker', 'and a Tinker.', true); g.save(); g.beginPath(); g.arc(944, 1410, 74, 0, 7); g.clip(); g.drawImage(je, 870, 1336, 148, 148); g.restore(); });

  const swing = new THREE.Group();
  const card = new THREE.Group();
  swing.add(card);
  const middle = -BADGE.drop - 0.22 - BADGE.h / 2;
  const shape = rounded(BADGE.w, BADGE.h, 0.17, 0, middle) as THREE.Shape;
  shape.holes.push(rounded(0.52, 0.1, 0.05, 0, middle + BADGE.h / 2 - 0.13, new THREE.Path()) as THREE.Path);
  card.add(new THREE.Mesh(plate(shape, 0.07, 0.012), metal('#5f9ed6', 0.6, 0.3, { clearcoat: 1 })));
  const prints = [front, back].map((map, i) => {
    // Unlit and without film tones, so the skin keeps its real colour
    const m = new THREE.MeshBasicMaterial({ map, toneMapped: false });
    const side = new THREE.Group();
    const cut = face(BADGE.w - 0.05, BADGE.h - 0.05, 0.15);
    // The film over it only adds reflections
    const film = new THREE.Mesh(cut, metal('#000000', 0, 0.14, { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, envMapIntensity: 0.55 }));
    film.position.z = 0.003;
    const slot = new THREE.Mesh(new THREE.ShapeGeometry(rounded(0.52, 0.1, 0.05, 0, BADGE.h / 2 - 0.13) as THREE.Shape), new THREE.MeshBasicMaterial({ color: '#020812' }));
    slot.position.z = 0.002;
    side.add(new THREE.Mesh(cut, m), slot, film);
    side.position.set(0, middle, i ? -0.037 : 0.037);
    side.rotation.y = i * Math.PI;
    card.add(side);
    return m;
  });
  const steel = metal('#c3ccd3', 1, 0.24);
  const top = -BADGE.drop;
  card.add(new THREE.Mesh(mergeGeometries([
    new RoundedBoxGeometry(0.46, 0.17, 0.11, 3, 0.03).translate(0, top + 0.12, 0),
    new THREE.TorusGeometry(0.1, 0.022, 12, 40).translate(0, top - 0.04, 0),
    new RoundedBoxGeometry(0.17, 0.36, 0.035, 3, 0.015).translate(0, top - 0.24, 0.06),
    new RoundedBoxGeometry(0.17, 0.36, 0.035, 3, 0.015).translate(0, top - 0.24, -0.06),
  ].map((g) => (g.index ? g.toNonIndexed() : g))), steel));
  const cloth = drawn(512, 128, (g) => {
    g.fillStyle = '#0a4f94'; g.fillRect(0, 0, 512, 128); g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 128; i += 4) g.fillRect(0, i, 512, 2);
    g.fillStyle = '#2aa9f5'; g.fillRect(0, 6, 512, 7); g.fillRect(0, 115, 512, 7);
    g.fillStyle = '#f4fbff'; g.font = '700 74px "Chakra Petch"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('je.', 128, 62); g.fillText('je.', 384, 62);
  });
  cloth.wrapS = THREE.RepeatWrapping;
  swing.add(new THREE.Mesh(ribbon([[-0.06, top + 0.14, 0.01], [-0.36, -0.7, 0.02], [-0.56, 0, -0.1], [-0.36, 0.42, -0.42], [0, 0.52, -0.5], [0.36, 0.42, -0.42], [0.56, 0, -0.1], [0.36, -0.7, 0.03], [0.06, top + 0.14, 0.03]], 0.19, 6), new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.72, side: THREE.DoubleSide })));
  return { swing, card, prints };
}

/** A soccer ball: 12 dark and 20 light panels with sunken seams. */
export function makeBall() {
  const g = new THREE.SphereGeometry(1, 150, 100);
  const t = (1 + Math.sqrt(5)) / 2;
  const signs = [-1, 1];
  const turn = ([a, b, c]: number[]) => [[a, b, c], [b, c, a], [c, a, b]];
  const five = signs.flatMap((a) => signs.flatMap((b) => turn([0, a, b * t])));
  const six = [...signs.flatMap((a) => signs.flatMap((b) => signs.map((c) => [a, b, c]))), ...signs.flatMap((a) => signs.flatMap((b) => turn([0, a * t, b / t])))];
  // How far out each flat side of the solid lies
  const panels = [...five.map((v) => ({ v: new THREE.Vector3(...v).normalize(), r: 0.9393, dark: true })), ...six.map((v) => ({ v: new THREE.Vector3(...v).normalize(), r: 0.9149, dark: false }))];
  const p = g.attributes.position;
  const colour = new Float32Array(p.count * 3);
  const [at, light, dark] = [new THREE.Vector3(), new THREE.Color('#eef3f6'), new THREE.Color('#0a2a5e')];
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i);
    let [first, second, isDark] = [0, 0, false];
    for (const { v, r, dark: d } of panels) { const k = at.dot(v) / r; if (k > first) { second = first; first = k; isDark = d; } else if (k > second) second = k; }
    const seam = 1 - THREE.MathUtils.smoothstep(first - second, 0.004, 0.034);
    at.multiplyScalar(1 - seam * seam * 0.035);
    p.setXYZ(i, at.x, at.y, at.z);
    (isDark ? dark : light).clone().multiplyScalar(1 - seam * 0.55).toArray(colour, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, metal('#ffffff', 0, 0.36, { vertexColors: true, clearcoat: 0.6, clearcoatRoughness: 0.25, bumpMap: grain(), bumpScale: 0.4 }));
}

/** A closed book with its spine towards us. w and h are real sizes; it stands on y = 0. */
export function makeBook(i: number, w: number, h: number) {
  const { spine, year, cloth, print = '#ffd278' } = courses[i];
  const deep = Math.min(3.6, w * 0.72);
  const group = new THREE.Group();
  // The cover seen from the end: a round back and two boards
  const [b, y] = [0.05 * Math.min(1, h * 1.6), h / 2];
  const round = h * 0.13;
  const back = (o: number) => Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * Math.PI - Math.PI / 2; return new THREE.Vector2(-(Math.cos(a) * (round + o)), -Math.sin(a) * (y - b + o)); });
  const outer = back(b);
  const cross = new THREE.Shape([new THREE.Vector2(deep, y), ...outer, new THREE.Vector2(deep, -y), new THREE.Vector2(deep, -y + b), ...back(0).reverse(), new THREE.Vector2(deep, y - b)]);
  const cover = new THREE.ExtrudeGeometry(cross, { depth: w - 0.02, bevelSize: 0.008, bevelThickness: 0.01, bevelSegments: 2 }).translate(0, 0, -(w - 0.02) / 2).rotateY(Math.PI / 2);
  const rough = metal(cloth, 0, 0.82, { envMapIntensity: 0.6, sheen: 0.2, sheenRoughness: 0.5, sheenColor: new THREE.Color(cloth).lerp(new THREE.Color('#fff'), 0.4), bumpMap: grain(), bumpScale: 1.2 });
  const paper = drawn(16, 256, (g) => { g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 16, 256); for (let k = 0; k < 256; k += 3) { g.fillStyle = `rgba(110,90,60,${0.12 + ((k * 7) % 5) * 0.05})`; g.fillRect(0, k, 16, 1); } });
  const leaves = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, h - b * 2, deep - 0.1), metal('#ffffff', 0, 0.85, { map: paper }));
  leaves.position.z = -(deep / 2) + 0.02;
  group.add(new THREE.Mesh(cover, rough), leaves);
  // Gold on the back: the school, the year and two lines
  const [pw, ph] = [1536, Math.round((1536 * h) / w)];
  const foil = drawn(pw, ph, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, pw, ph); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    [0.045, 0.955].forEach((x) => { g.fillRect(pw * x - 5, 0, 10, ph); g.fillRect(pw * x - 22, 0, 4, ph); });
    const size = Math.min(ph * 0.5, 150);
    g.font = `700 ${size}px "Chakra Petch"`; g.fillText(spine, pw * 0.085, ph * 0.52, pw * 0.52);
    g.textAlign = 'right'; g.font = `900 ${size * 1.15}px "Doto Variable"`; g.fillText(year, pw * 0.915, ph * 0.52);
  });
  foil.colorSpace = THREE.NoColorSpace;
  const label = new THREE.PlaneGeometry(w - 0.06, h - b, 1, 16);
  const pos = label.attributes.position;
  for (let k = 0; k < pos.count; k++) { const s = clamp(pos.getY(k) / y, -1, 1); pos.setZ(k, Math.sqrt(1 - s * s) * (round + b) + 0.012); }
  label.computeVertexNormals();
  group.add(new THREE.Mesh(label, metal(print, 0.45, 0.32, { emissive: new THREE.Color(print).multiplyScalar(0.22), alphaMap: foil, transparent: true, depthWrite: false })));
  group.children.forEach((c) => { c.position.y += h / 2; });
  return group;
}

/** A graduation cap. The flat top is a processor, the tassel a bundle of glass fibres. */
export function makeCap() {
  const group = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); group.add(mesh); return mesh; };
  const top = new THREE.Group();
  const lay = (g: THREE.BufferGeometry, m: THREE.Material) => top.add(new THREE.Mesh(g, m));
  add(new THREE.CylinderGeometry(0.185, 0.205, 0.11, 40), metal('#0a1c3a', 0.1, 0.6, { sheen: 0.6 }));
  lay(new RoundedBoxGeometry(0.62, 0.035, 0.62, 3, 0.012), metal('#0b5d4a', 0.2, 0.45));
  lay(new RoundedBoxGeometry(0.44, 0.03, 0.44, 4, 0.014).translate(0, 0.03, 0), metal('#c5ced6', 1, 0.26));
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) for (const s of [-1, 1]) { const k = (i - 5) * 0.05; parts.push(new THREE.BoxGeometry(0.026, 0.008, 0.05).translate(k, 0.02, s * 0.272), new THREE.BoxGeometry(0.05, 0.008, 0.026).translate(s * 0.272, 0.02, k), new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6).translate(k, -0.035, s * 0.27), new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6).translate(s * 0.27, -0.035, k)); }
  lay(mergeGeometries(parts), metal('#e9b455', 1, 0.26));
  const name = drawn(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; g.font = '700 130px "Chakra Petch"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('je.', 128, 128); });
  lay(new THREE.PlaneGeometry(0.34, 0.34).rotateX(-Math.PI / 2).translate(0, 0.047, 0), metal('#22303d', 0.6, 0.5, { alphaMap: name, transparent: true }));
  top.position.y = 0.075;
  top.rotation.y = Math.PI / 4 + 0.12;
  group.add(top);
  const tassel = new THREE.Group();
  FIBRES.forEach((c, i) => {
    const s = (i - 2) * 0.012;
    const line = new THREE.CatmullRomCurve3([[0, 0.13, 0], [0.2, 0.145, 0.1 + s], [0.385, 0.1, 0.17 + s], [0.41, -0.05, 0.18 + s * 1.5], [0.4 + s, -0.26 - (i % 2) * 0.03, 0.18 + s * 2]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    tassel.add(new THREE.Mesh(new THREE.TubeGeometry(line, 40, 0.009, 6), new THREE.MeshBasicMaterial({ color: c })));
    tassel.add(new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8).translate(...line.getPoint(1).toArray()), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).lerp(new THREE.Color('#fff'), 0.55), toneMapped: false })));
  });
  group.add(tassel);
  return { group, tassel };
}

/** A letter in a bottle. write() puts text on the letter. */
export function makeBottle(shared: Uniforms) {
  const group = new THREE.Group();
  const profile = [[0, -2.05], [0.7, -2.05], [0.88, -1.95], [0.95, -1.75], [0.95, 0.75], [0.9, 1.1], [0.68, 1.45], [0.42, 1.72], [0.33, 1.95], [0.31, 2.5], [0.38, 2.53], [0.4, 2.62], [0.38, 2.7], [0.3, 2.72]].map(([x, y]) => new THREE.Vector2(x, y));
  const smooth = new THREE.SplineCurve(profile).getPoints(110).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  const glass = new THREE.ShaderMaterial({
    ...LIGHT, side: THREE.DoubleSide, uniforms: { day: shared.day },
    vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalMatrix * normal; vec4 v = modelViewMatrix * vec4(position, 1.); vV = -v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: `
      uniform float day; varying vec3 vN, vV;
      float lamp(vec3 r, vec3 at, vec3 u, vec2 size){ vec3 d = normalize(at); vec3 a = normalize(cross(u, d)); vec3 b = cross(d, a); vec2 q = vec2(dot(r, a), dot(r, b)) / max(dot(r, d), .001); vec2 e = smoothstep(size, size * .86, abs(q)); return e.x * e.y * step(0., dot(r, d)); }
      void main(){
        vec3 v = normalize(vV); vec3 n = normalize(vN); float front = gl_FrontFacing ? 1. : 0.; if (front < .5) n = -n;
        float f = pow(1. - clamp(dot(n, v), 0., 1.), 2.4);
        vec3 r = reflect(-v, n);
        float s = lamp(r, vec3(-.9, .45, .55), vec3(0., 1., 0.), vec2(.13, .8)) * .7 + lamp(r, vec3(.95, .3, .35), vec3(0., 1., 0.), vec2(.09, 1.)) * .7 + lamp(r, vec3(.1, 1., .4), vec3(0., 0., 1.), vec2(.5, .16)) * .5;
        s *= mix(.35, 1., front);
        vec3 night = vec3(.3, .72, 1.) * f * .75 + vec3(.05, .16, .24) * .35 + s;
        float ink = clamp(f * .62 + .07, 0., 1.);
        gl_FragColor = mix(vec4(night, 0.), vec4(vec3(.1, .42, .62) * ink + s * .9, min(ink + s * .9, 1.)), day);
      }`,
  });
  const shell = new THREE.Mesh(new THREE.LatheGeometry(smooth, 96), glass);
  shell.renderOrder = 4;
  group.add(shell);
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.62, 40), metal('#ffffff', 0, 0.85, { bumpMap: grain(), bumpScale: 3, map: drawn(256, 128, (g) => { g.fillStyle = '#c08f58'; g.fillRect(0, 0, 256, 128); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 3 ? '92,58,28' : '226,184,130'},.45)`; g.fillRect((i * 97) % 256, (i * 53) % 128, 2 + (i % 5) * 2, 1 + (i % 3)); } }) }));
  group.add(cork);

  // The letter: a sheet rolled up loosely, open towards us
  const [w, h] = [1024, 1000];
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d')!;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const write = (text: string) => {
    g.fillStyle = '#f7efdc'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,92,52,.07)'; for (let i = 0; i < 160; i++) g.fillRect((i * 197) % w, (i * 131) % h, 40 + (i % 7) * 12, 2);
    // The part that faces us is the middle third
    const [x0, wide, step] = [w * 0.36, w * 0.28, 66];
    g.strokeStyle = 'rgba(22,105,170,.28)'; g.lineWidth = 3;
    for (let i = 0; i < 13; i++) { g.beginPath(); g.moveTo(x0, 150 + i * step); g.lineTo(x0 + wide, 150 + i * step); g.stroke(); }
    g.fillStyle = '#0b3f7d'; g.font = '600 42px "Chakra Petch"';
    const lines = [''];
    for (const word of text.split(/\s+/)) { const next = `${lines[lines.length - 1]} ${word}`.trim(); if (g.measureText(next).width > wide && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = next; }
    lines.slice(-13).forEach((l, i) => g.fillText(l, x0, 138 + i * step, wide));
    map.needsUpdate = true;
  };
  write('');
  const arc = Math.PI * 1.55;
  const sheet = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 2.45, 72, 1, true, -arc / 2, arc), metal('#ffffff', 0, 0.8, { map, side: THREE.DoubleSide }));
  const curl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 2.45, 48, 1, true, Math.PI * 0.6, Math.PI * 1.3), metal('#e9dcc0', 0, 0.85, { side: THREE.DoubleSide }));
  const letter = new THREE.Group();
  letter.add(sheet, curl);
  letter.position.y = -0.72;
  group.add(letter);
  return { group, cork, letter, write, glass };
}

/** Rings of air, only when the bottle leaves. */
export function makeBubbles(shared: Uniforms, random: () => number) {
  const n = 26;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? -random() * 3 : (random() - 0.5) * 1.8)), 3));
  const m = new THREE.ShaderMaterial({
    ...LIGHT, uniforms: { day: shared.day, k: { value: 0 }, tall: { value: 1 } },
    vertexShader: 'uniform float k, tall; varying float vA; void main(){ float own = fract(position.x * 9.7); vec3 p = position; p.y += k * (5. + own * 6.); p.x += sin(k * 9. + own * 30.) * .16; vA = smoothstep(0., .08, k) * smoothstep(1., .55, k); vec4 v = modelViewMatrix * vec4(p, 1.); gl_PointSize = (.09 + own * .16) * tall / -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform float day; varying float vA; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); float a = (smoothstep(.62, .86, r) * smoothstep(1., .9, r) + smoothstep(.3, 0., length(q + vec2(.35, .4))) * .8) * vA; gl_FragColor = mix(vec4(vec3(.5, .85, 1.) * a, 0.), vec4(vec3(.05, .42, .72) * a, a), day); }',
  });
  const points = new THREE.Points(geo, m);
  points.frustumCulled = false;
  return points;
}

/** The light behind each thing. Drawn by the shader with a little noise, so it has no steps. */
export function makeHalo(shared: Uniforms) {
  const m = new THREE.ShaderMaterial({
    ...LIGHT, uniforms: { day: shared.day },
    vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float day; varying vec2 vP; void main(){ float r = max(0., 1. - length(vP)); float a = r * r * (1. - day); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 128.; gl_FragColor = vec4(max(vec3(0.), vec3(.1, .5, .86) * a * .85 + (n - .004) * step(.001, a)), 0.); }',
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  mesh.renderOrder = -1;
  return mesh;
}

/** What the ball leaves on the ground: a shadow by day, a soft light at night. */
export function makeShade(shared: Uniforms) {
  const m = new THREE.ShaderMaterial({
    ...LIGHT, uniforms: { day: shared.day, seen: { value: 0 }, c: { value: screenColour('#1699E5') } },
    vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float day, seen; uniform vec3 c; varying vec2 vP; void main(){ float a = pow(max(0., 1. - length(vP)), 1.6) * seen; gl_FragColor = mix(vec4(c * a * .55, 0.), vec4(vec3(.02, .1, .22) * a * .4, a * .4), day); }',
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), m);
}
