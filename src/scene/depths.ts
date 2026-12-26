import * as THREE from 'three';
import { FIBRES, screenColour, type Uniforms } from './cable';
import { LIGHT } from './studio';

// What moves in the dark water behind the last sections: the blue itself, and in it drifting signs, circuit lines, a sea of dots, sound waves, jellyfish.
// All of it is light added to the page, moved by the graphics card alone, and only there in dark mode.

type Random = () => number;
const COLOURS = [...FIBRES.slice(0, 2), '#4cc3ff', '#1699e5', ...FIBRES.slice(2)].map(screenColour);
const pick = (random: Random) => COLOURS[Math.floor(random() ** 1.5 * COLOURS.length)]; // blues more often than the rest

/** A backdrop that lives between two heights of the section and fades out at both. quiet: boxes of text (middle and half size) where it keeps still. */
export interface Depth { group: THREE.Group; span: THREE.Vector2; strength: { value: number }; quiet: THREE.Vector4[] }

const HEAD = 'uniform float time, strength, tall; uniform vec2 span; uniform vec4 quiet[5];';
/** How visible a point is, from where it appears on the page rather than where it is in the deep. */
const SEEN = `
  float seen(vec3 w){
    vec2 at = cameraPosition.xy + (w.xy - cameraPosition.xy) * cameraPosition.z / (cameraPosition.z - w.z); float y = at.y;
    float calm = 1.;
    for (int i = 0; i < 5; i++) { vec2 o = max(abs(at - quiet[i].xy) - quiet[i].zw, 0.); calm = min(calm, mix(.16, 1., smoothstep(0., 1.6, length(o)))); }
    return strength * calm * smoothstep(span.y - .5, span.y + 2.5, y) * (1. - smoothstep(span.x - 2.5, span.x + .5, y));
  }`;

function depth(shared: Uniforms) {
  const group = new THREE.Group();
  const [span, strength] = [new THREE.Vector2(), { value: 0 }];
  const quiet = [0, 1, 2, 3, 4].map(() => new THREE.Vector4(0, 999, 0, 0));
  const uniforms = { ...shared, span: { value: span }, strength, quiet: { value: quiet } };
  const material = (vertex: string, fragment: string, extra: Uniforms = {}) => new THREE.ShaderMaterial({
    uniforms: { ...uniforms, ...extra }, ...LIGHT, side: THREE.DoubleSide, vertexShader: HEAD + SEEN + vertex, fragmentShader: fragment,
  });
  const add = <T extends THREE.Object3D>(o: T) => { o.frustumCulled = false; o.renderOrder = -5; group.add(o); return o; };
  return { group, span, strength, quiet, material, add };
}

const geometry = (parts: Record<string, [number[], number]>, index?: number[]) => {
  const g = new THREE.BufferGeometry();
  for (const [name, [list, size]] of Object.entries(parts)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  if (index) g.setIndex(index);
  return g;
};

/** The blue itself: broad folds of light that roll through the water and move on with the page. */
export function makeFlow(shared: Uniforms): Depth {
  const d = depth(shared);
  const eye = { value: new THREE.Vector3() };
  const mesh = d.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), d.material(
    'varying vec2 vAt; uniform vec2 half2; uniform vec3 eye; void main(){ vAt = eye.xy + position.xy * half2; gl_Position = vec4(position.xy, .99999, 1.); }', `
    uniform float time, strength; uniform vec2 span; varying vec2 vAt;
    void main(){
      vec2 p = vAt * vec2(.16, .24); float t = time * .16;
      for (float i = 1.; i < 4.; i++) p += vec2(sin(p.y * 1.4 * i + t * (1. + i * .3) + i), cos(p.x * 1.2 * i - t * 1.2 + i * 2.)) * .55 / i;
      float fold = pow(.5 + .5 * sin(p.x * 1.6 + p.y * 1.1), 3.);
      float crest = pow(.5 + .5 * sin(p.y * 2.3 - p.x * .8 + t), 7.);
      vec3 c = vec3(.004, .06, .15) * fold + vec3(.01, .10, .16) * crest * (.4 + fold) + vec3(.05, .025, .13) * pow(.5 + .5 * sin(p.x - p.y * 1.7 + 2.), 4.) * .6;
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200.; // fine grain, so the soft folds show no bands
      gl_FragColor = vec4(max(c, 0.) * strength * smoothstep(span.y, span.y + 4., vAt.y) * (1. - smoothstep(span.x - 4., span.x, vAt.y)), 0.);
    }`, { eye, half2: { value: new THREE.Vector2() } })));
  mesh.renderOrder = -6;
  mesh.onBeforeRender = (_r, _s, camera) => {
    const c = camera as THREE.PerspectiveCamera;
    const h = c.position.z * Math.tan((c.fov * Math.PI) / 360);
    eye.value.copy(c.position);
    (mesh.material.uniforms.half2.value as THREE.Vector2).set(h * c.aspect, h);
  };
  return d;
}

const DISC = 'float r = length(gl_PointCoord * 2. - 1.); float a = smoothstep(1., 0., r);';

/** How I build: buses of circuit lines that turn at 45 degrees, with light running through them. They repeat every TALL units of depth. */
export function makeTraces(shared: Uniforms, random: Random, phone: boolean): Depth {
  const d = depth(shared);
  const TALL = 40;
  const [position, info, colour, index]: number[][] = [[], [], [], []];
  // info: base height, place along the line (or across a pad), side, rhythm (negative for a pad)
  const point = (x: number, y: number, z: number, i: number[], c: THREE.Color) => { position.push(x, y, z); info.push(...i); colour.push(c.r, c.g, c.b); };
  const quad = () => { const n = position.length / 3; index.push(n - 4, n - 3, n - 2, n - 2, n - 3, n - 1); };
  for (let bus = 0; bus < (phone ? 18 : 30); bus++) {
    const near = random() < 0.45;
    const [x, z, base, c] = [(random() * 2 - 1) * (phone ? 7 : 14), near ? -4 : -9, random() * TALL, pick(random).clone().multiplyScalar(near ? 1 : 0.55)];
    // The middle line: straight on, a slanted piece, straight on
    const main = [0, 2, 4, 6, 6, 2][Math.floor(random() * 6)]; // eighths of a turn
    const path = [new THREE.Vector2()];
    const pieces = 3 + 2 * Math.floor(random() * 2);
    for (let k = 0, turn = 1; k < pieces; k++) {
      if (k % 2) turn = random() < 0.5 ? -1 : 1;
      const a = ((main + (k % 2 ? turn : 0)) * Math.PI) / 4;
      path.push(path[k].clone().add(new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(k % 2 ? 0.8 + random() * 2 : 1.6 + random() * 3.6)));
    }
    const lines = 1 + Math.floor(random() * 6);
    for (let l = 0; l < lines; l++) {
      const off = (l - (lines - 1) / 2) * 0.17;
      const rhythm = 0.01 + random() * 0.98;
      const dir = path.slice(1).map((p, k) => p.clone().sub(path[k]).normalize());
      const pts = path.map((p, k) => { // beside the middle line, with corners that keep the lines parallel
        const [a, b] = [dir[Math.max(0, k - 1)], dir[Math.min(dir.length - 1, k)]];
        const n = new THREE.Vector2(-a.y - b.y, a.x + b.x).normalize();
        return p.clone().addScaledVector(n, off / Math.max(0.5, n.dot(new THREE.Vector2(-a.y, a.x))));
      });
      pts[pts.length - 1].addScaledVector(dir[dir.length - 1], l * 0.24); // ends one after the other
      let along = 0;
      for (let k = 0; k < dir.length; k++) {
        const [p, q, n] = [pts[k], pts[k + 1], new THREE.Vector2(-dir[k].y, dir[k].x).multiplyScalar(near ? 0.014 : 0.02)];
        const long = p.distanceTo(q);
        for (const [e, s] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { const o = e ? q : p; point(x + o.x + n.x * s, o.y + n.y * s, z, [base, along + e * long, s, rhythm], c); }
        quad();
        along += long;
      }
      for (const o of [pts[0], pts[pts.length - 1]]) {
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) point(x + o.x + u * 0.07, o.y + v * 0.07, z, [base, u, v, -rhythm], c);
        quad();
      }
    }
  }
  d.add(new THREE.Mesh(geometry({ position: [position, 3], info: [info, 4], colour: [colour, 3] }, index), d.material(`
    attribute vec4 info; attribute vec3 colour; varying vec4 vInfo; varying vec3 vColour;
    void main(){
      vec3 p = position; float cam = cameraPosition.y;
      p.y += cam + mod(info.x - cam, ${TALL.toFixed(1)}) - ${(TALL / 2).toFixed(1)};
      vInfo = info; vColour = colour * seen(p);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`, `
    uniform float time; varying vec4 vInfo; varying vec3 vColour;
    void main(){
      vec3 c;
      if (vInfo.w < 0.) { // a pad: a ring that answers now and then
        float r = length(vInfo.yz);
        c = vColour * smoothstep(1., .8, r) * smoothstep(.3, .5, r) * (.45 + .8 * pow(.5 + .5 * sin(time * 1.4 - vInfo.w * 60.), 8.));
      } else {
        float run = fract(vInfo.y * .075 - time * (.13 + vInfo.w * .1) + vInfo.w * 17.);
        c = vColour * (.2 + .9 * pow(run, 7.)) + vColour * vColour * pow(run, 40.) * 1.6 + pow(run, 60.) * .5 * length(vColour);
      }
      gl_FragColor = vec4(c, 0.);
    }`)));
  return d;
}

/** Skills: a sea of dots, leaning like the keyboard. hit() sends a ring out from a place in the page. */
export function makeSea(shared: Uniforms, phone: boolean, tilt: number): Depth & { hit: (at: THREE.Vector3) => void; place: (x: number, y: number) => void } {
  const d = depth(shared);
  const [w, h] = phone ? [44, 80] : [150, 92];
  const step = phone ? 0.36 : 0.3;
  const position: number[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) position.push((i - (w - 1) / 2) * step, 0, (j - (h - 1) / 2) * step);
  const hits = Array.from({ length: 5 }, () => new THREE.Vector3(0, 0, -99));
  d.add(new THREE.Points(geometry({ position: [position, 3] }), d.material(`
    uniform vec3 hits[5]; varying vec3 vColour;
    void main(){
      vec3 p = position;
      float swell = sin(p.x * .42 + time * .8) * .5 + sin(p.z * .55 - time * .65 + p.x * .22) * .5;
      float ring = 0.;
      for (int i = 0; i < 5; i++) {
        float age = time - hits[i].z; float far = distance(p.xz, hits[i].xy) - age * 5.5;
        ring += exp(-far * far * 1.3) * exp(-age * .75) * step(0., age);
      }
      p.y += swell * .5 + ring * .9;
      vec4 world = modelMatrix * vec4(p, 1.); vec4 v = viewMatrix * world;
      gl_Position = projectionMatrix * v;
      gl_PointSize = (.034 + .022 * swell + .06 * min(ring, 1.)) * tall / -v.z * 2.;
      float side = smoothstep(-14., 14., p.x + sin(time * .2) * 5.);
      vec3 c = mix(vec3(.10, .55, 1.), vec3(.13, .83, .77), smoothstep(.3, .75, side)); c = mix(c, vec3(.48, .42, 1.), smoothstep(.45, 0., side));
      vColour = (c * (.42 + .38 * swell) + (c + .3) * ring * 1.3) * seen(world.xyz) * smoothstep(1., .72, abs(p.x) / ${((w * step) / 2).toFixed(1)});
    }`, `varying vec3 vColour; void main(){ ${DISC} gl_FragColor = vec4(vColour * smoothstep(0., .5, a), 0.); }`, { hits: { value: hits } })));
  d.group.rotation.x = tilt;
  let next = 0;
  const hit = (at: THREE.Vector3) => { const p = d.group.worldToLocal(at); hits[next].set(p.x, p.z, shared.time.value as number); next = (next + 1) % hits.length; };
  return { ...d, hit, place: (x, y) => { d.group.position.set(x, y, -3.4); d.group.updateMatrixWorld(); } };
}

/** About me: strings of sound that swell and rest, and tremble where the pointer is. */
export function makeSound(shared: Uniforms, ear: { value: THREE.Vector2 }, phone: boolean): Depth {
  const d = depth(shared);
  const [lines, steps] = phone ? [26, 150] : [46, 280];
  const [position, index]: number[][] = [[], []];
  for (let l = 0; l < lines; l++) for (let i = 0; i <= steps; i++) {
    for (const s of [-1, 1]) position.push((i / steps) * 2 - 1, s, l / (lines - 1));
    if (i < steps) { const n = (l * (steps + 1) + i) * 2; index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); }
  }
  d.add(new THREE.Mesh(geometry({ position: [position, 3] }, index), d.material(`
    uniform vec2 ear; varying vec3 vColour; varying float vSide;
    void main(){
      float u = position.x, k = position.z;
      vec3 p = vec3(u * ${phone ? '4.5' : '15.'}, 0., -5. + sin(k * 9.) * 1.5);
      float loud = .12 + .88 * pow(.5 + .5 * sin(u * 4.2 - time * .5 + k * 1.6), 2.);
      p.y = (span.x + span.y) * .5 + (k - .5) * (span.x - span.y) * .5 + u * 1.6;
      p.y += sin(p.x * .34 + time * .5 + k * 3.2) * 1.5 * (.4 + loud) + sin(p.x * 1.15 - time * 1.1 + k * 6.) * .42 * loud;
      vec2 off = (p.xy - ear) * vec2(.5, .34); float near = exp(-dot(off, off));
      p.y += sin(p.x * 5.5 - time * 9. + k * 8.) * .2 * near;
      p.y += position.y * (.011 + .012 * loud);
      float run = pow(fract(u * .8 - time * (.09 + .05 * fract(k * 7.3)) + k * 5.7), 14.);
      vec3 c = mix(vec3(.10, .52, .96), vec3(.13, .83, .77), smoothstep(.35, 1., k + u * .3)); c = mix(c, vec3(.48, .42, 1.), smoothstep(.4, 0., k - u * .2));
      vColour = c * (.10 + .34 * loud + run * .9 + near * .45) * seen(p) * smoothstep(1., .7, abs(u)); vSide = position.y;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`, 'varying vec3 vColour; varying float vSide; void main(){ gl_FragColor = vec4(vColour * (1. - vSide * vSide * .6), 0.); }', { ear })));
  return d;
}

/** Letters, digits and signs for the drift, eight by eight. */
function glyphs() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.font = '600 46px "Chakra Petch", monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789{}()[]<>/*+-=;:#&@$%!?_|~^01'].forEach((sign, i) => g.fillText(sign, (i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 34));
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  return t;
}

/** All sections: signs that drift and keep changing, joined to their neighbours, and thin streaks of light that rise between them.
    Repeats every TALL units of depth. loud: between these heights it stands on its own, so it is brighter. */
export function makeDrift(shared: Uniforms, random: Random, ear: { value: THREE.Vector2 }, phone: boolean): Depth & { loud: THREE.Vector2 } {
  const d = depth(shared);
  const TALL = 30;
  const loud = new THREE.Vector2(1, 1);
  const wide = phone ? 5 : 14;
  const extra = { ear, loud: { value: loud }, signs: { value: glyphs() } };
  const wrap = (y: string) => `cameraPosition.y + mod(${y} - cameraPosition.y, ${TALL.toFixed(1)}) - ${(TALL / 2).toFixed(1)}`;
  const move = `
    uniform vec2 ear, loud; attribute vec3 colour; attribute vec2 own; varying vec3 vColour;
    vec4 drift(){ // own: rhythm, height of the whole cluster, so its lines never tear where it repeats
      vec3 p = position + vec3(sin(time * .32 + own.x * 50.), cos(time * .27 + own.x * 90.), 0.) * .42;
      p.y += ${wrap('own.y + time * .12')};
      return vec4(p, 1.);
    }
    float wake(vec3 w){ vec2 off = (w.xy - ear) * .32; return exp(-dot(off, off)); }
    float glow(vec3 w){ return seen(w) * mix(.62, 1., smoothstep(loud.y - 2., loud.y + 2., w.y) * (1. - smoothstep(loud.x - 2., loud.x + 2., w.y))); }`;
  const blue = [COLOURS[2], COLOURS[0], COLOURS[3], COLOURS[1]];
  const [spots, lines]: Record<'position' | 'colour' | 'own' | 'link', number[]>[] = [0, 1].map(() => ({ position: [], colour: [], own: [], link: [] }));
  const put = (to: typeof spots, n: { p: THREE.Vector3; c: THREE.Color; own: number }, base: number) => { to.position.push(...n.p.toArray()); to.colour.push(n.c.r, n.c.g, n.c.b); to.own.push(n.own, base); };
  for (let cluster = 0; cluster < (phone ? 34 : 78); cluster++) {
    const [x, z, base] = [(random() * 2 - 1) * wide, -2.5 - random() * 6, random() * TALL];
    const nodes = Array.from({ length: 2 + Math.floor(random() * 5) }, () => ({ p: new THREE.Vector3(x + (random() - 0.5) * 4.4, (random() - 0.5) * 3.6, z + random() - 0.5), c: random() < 0.8 ? blue[Math.floor(random() * 4)] : pick(random), own: random() }));
    nodes.forEach((a, i) => {
      put(spots, a, base);
      nodes.slice(i + 1).filter((b) => a.p.distanceTo(b.p) < 2.9).forEach((b) => { const phase = random(); [a, b].forEach((n, t) => { put(lines, n, base); lines.link.push(t, phase); }); });
    });
  }
  d.add(new THREE.LineSegments(geometry({ position: [lines.position, 3], colour: [lines.colour, 3], own: [lines.own, 2], link: [lines.link, 2] }), d.material(`${move}
    attribute vec2 link; varying vec2 vLink;
    void main(){ vec4 w = drift(); vLink = link; vColour = colour * glow(w.xyz) * (1. + wake(w.xyz) * 1.8); gl_Position = projectionMatrix * viewMatrix * w; }`, `
    uniform float time; varying vec3 vColour; varying vec2 vLink;
    void main(){ float off = (vLink.x - fract(time * .2 + vLink.y) * 2.4 + .7) * 5.; gl_FragColor = vec4(vColour * (.24 + 1.1 * exp(-off * off)), 0.); }`, extra)));
  d.add(new THREE.Points(geometry({ position: [spots.position, 3], colour: [spots.colour, 3], own: [spots.own, 2] }), d.material(`${move}
    varying vec2 vCell;
    void main(){
      vec4 w = drift(); vec4 v = viewMatrix * w; float k = wake(w.xyz);
      float turn = time * (.35 + own.x * .5) + own.x * 40.; float fresh = 1. - fract(turn);
      float sign = floor(fract(sin(floor(turn) * 12.99 + own.x * 78.2) * 43758.5) * 63.99);
      vCell = vec2(mod(sign, 8.), floor(sign / 8.));
      vColour = (colour + .18) * glow(w.xyz) * (.6 + .5 * pow(fresh, 6.) + k * .7); // flashes when it changes
      gl_Position = projectionMatrix * v; gl_PointSize = (.12 + own.x * .07 + k * .04) * tall / -v.z * 2.;
    }`, 'uniform sampler2D signs; varying vec3 vColour; varying vec2 vCell; void main(){ gl_FragColor = vec4(vColour * texture2D(signs, (vCell + gl_PointCoord) / 8.).a, 0.); }', extra)));

  const [position, rise, index]: number[][] = [[], [], []];
  for (let i = 0; i < (phone ? 34 : 80); i++) {
    const [x, z, how] = [(random() * 2 - 1) * wide, -2 - random() * 7, [random() * TALL, 0.7 + random() * 1.6, 0.8 + random() * 1.6]]; // height, speed, length
    for (const [s, e] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { position.push(x + s * 0.013, e, z); rise.push(...how); }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  }
  d.add(new THREE.Mesh(geometry({ position: [position, 3], rise: [rise, 3] }, index), d.material(`
    attribute vec3 rise; varying float vUp, vSeen;
    void main(){ vec3 p = position; p.y = ${wrap('rise.x + time * rise.y')} + position.y * rise.z; vUp = position.y; vSeen = seen(p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
  'varying float vUp, vSeen; void main(){ gl_FragColor = vec4((vec3(.16, .56, 1.) * pow(vUp, 1.6) + vec3(.4, .5, .4) * pow(vUp, 14.)) * vSeen * .85, 0.); }')));
  return { ...d, loud };
}

/** Contact: jellyfish that swim up past the bottle. */
export function makeJellies(shared: Uniforms, random: Random, phone: boolean): Depth & { swim: (time: number, width: number) => void } {
  const d = depth(shared);
  const PULSE = `
    uniform float phase; uniform vec3 colour; varying vec3 vN, vView; varying vec2 vUv; varying float vSeen;
    float beat(float late){ float t = time * 1.5 + phase * 6.283 - late; return pow(.5 + .5 * sin(t), 1.6); }
    void place(vec3 p, vec3 n){
      vec4 w = modelMatrix * vec4(p, 1.); vec4 v = viewMatrix * w; vSeen = seen(w.xyz);
      vN = normalize(normalMatrix * n); vView = normalize(-v.xyz); gl_Position = projectionMatrix * v;
    }`;
  // The bell: a dome that turns inwards at its rim
  const rim = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 1.95; return new THREE.Vector2(Math.sin(a) + 0.0001, Math.cos(a) * 0.86); });
  const bell = new THREE.LatheGeometry(rim, 56);
  const bellSkin = (u: Uniforms) => d.material(`${PULSE}
    void main(){
      vUv = uv; float low = uv.y * uv.y; float b = beat(low * 1.2);
      vec3 p = position; p.xz *= 1. + low * (.2 - b * .42); p.y += b * .16 + low * b * .1;
      p.xz *= 1. + sin(uv.x * 100.53) * .025 * low;
      place(p, normal);
    }`, `
    uniform vec3 colour; varying vec3 vN, vView; varying vec2 vUv; varying float vSeen;
    void main(){
      float edge = 1. - abs(dot(normalize(vN), vView));
      float ribs = pow(.5 + .5 * cos(vUv.x * 100.53), 6.) * smoothstep(.12, .7, vUv.y);
      float spots = pow(.5 + .5 * cos(vUv.x * 50.27), 10.) * smoothstep(.05, .0, abs(vUv.y - .9));
      vec3 c = colour * (.12 + pow(edge, 1.8) * 1.05 + ribs * .24 + spots * .7) + pow(edge, 7.) * .4;
      gl_FragColor = vec4(c * vSeen, 0.);
    }`, u);
  // Threads from the rim, and four frilled arms from the middle: strips of position (angle, side, down) and shape (start, length, width)
  const [position, shape, index]: number[][] = [[], [], []];
  const strip = (angle: number, from: number, long: number, wide: number) => {
    for (let i = 0; i <= 26; i++) {
      for (const s of [-1, 1]) { position.push(angle, s, i / 26); shape.push(from, long, wide); }
      if (i < 26) { const n = position.length / 3; index.push(n - 2, n - 1, n, n, n - 1, n + 1); }
    }
  };
  for (let i = 0; i < 22; i++) strip((i / 22) * 6.283, 0.86, 2.6 + random() * 2.4, 0.009);
  for (let i = 0; i < 4; i++) strip((i / 4) * 6.283 + 0.4, 0.14, 2 + random() * 0.8, 0.12);
  const threads = geometry({ position: [position, 3], shape: [shape, 3] }, index);
  const threadSkin = (u: Uniforms) => d.material(`${PULSE}
    attribute vec3 shape;
    void main(){
      float a = position.x, down = position.z; vUv = vec2(position.y, down); float arm = step(.05, shape.z);
      float r = shape.x * (1. + (.2 - beat(1.2 + down * 2.4) * .42) * (1. - arm)) * (1. - down * .35);
      float sway = sin(down * 5. - time * 1.5 + a * 2. + phase * 9.) * down * .34;
      vec3 p = vec3(cos(a) * r + sway, -.3 - down * shape.y + beat(down * 2.) * .15, sin(a) * r + cos(down * 4. - time * 1.2 + a) * down * .25);
      float wide = shape.z * (1. - down * .8) * (1. + arm * sin(down * 34. - time * 2. + a * 3.) * .45);
      p.x += position.y * wide; p.z += arm * sin(down * 22. + position.y * 2. + a) * .06;
      place(p, vec3(0., 0., 1.));
    }`, `
    uniform float time; uniform vec3 colour; varying vec2 vUv; varying float vSeen;
    void main(){
      float glint = pow(.5 + .5 * sin(vUv.y * 9. - time * 2.4), 6.);
      gl_FragColor = vec4(colour * (.38 + glint * .5) * pow(1. - vUv.y, .8) * vSeen, 0.);
    }`, u);
  const swarm = Array.from({ length: phone ? 4 : 7 }, (_, i) => {
    const u = { phase: { value: random() }, colour: { value: screenColour(['#4cc3ff', '#7a6bff', '#22d3c5', '#ff6f86', '#1f9df0', '#4cc3ff', '#7a6bff'][i]) } };
    const one = new THREE.Group();
    for (const [g, m] of [[bell, bellSkin(u)], [threads, threadSkin(u)]] as const) { const mesh = d.add(new THREE.Mesh(g, m)); one.add(mesh); }
    d.group.add(one);
    return { one, x: [-0.62, 0.3, 0.86, -0.18, -0.95, 0.6, 0.05][i], z: [-5, -8, -4, -11, -9, -13, -6][i], size: [0.62, 0.8, 0.44, 0.9, 0.7, 0.9, 0.36][i], start: (i * 0.382) % 1, speed: 0.16 + random() * 0.12, phase: u.phase.value };
  });
  const swim = (time: number, width: number) => swarm.forEach((j) => {
    const [high, deep] = [d.span.x + 5, d.span.y - 4];
    j.one.position.set(j.x * width * 0.5 * (1 - j.z / 17) + Math.sin(time * 0.17 + j.phase * 9) * 0.7, deep + ((j.start * (high - deep) + time * j.speed + Math.sin(time * 1.5 + j.phase * 6.283 - 1) * 0.09) % (high - deep)), j.z);
    j.one.rotation.set(0.18, time * 0.1 + j.phase * 6, Math.sin(time * 0.23 + j.phase * 20) * 0.22);
    j.one.scale.setScalar(j.size * (phone ? 0.8 : 1));
  });
  return { ...d, swim };
}
