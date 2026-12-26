import * as THREE from 'three';
import { day, INK, makeCanvas, picture } from './studio';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { ICE, SKY } from './board';

/** Height of the middle of the code window and phones. */
export const MID = 2.4;
export const WINDOW = { w: 4.6, h: 3.16 };
export const PHONE = { w: 1.86, h: 3.8 };
/** Taxibokko ran on a 2019 phone: shorter screen, room for a speaker above it and a home button below. It stands alone, so it is a little bigger. */
const OLD = { screen: (PHONE.w * 682) / 440, scale: 1.1, up: 0.22 };

const rows: [number, [string, string][]][] = (() => {
  const [b, o, w] = ['#4fc0ff', '#a8dcff', '#ffffff'];
  return [
    [0, [['public class ', b], ['FirstApp ', o], ['extends ', b], ['Activity {', w]]],
    [0, []],
    [1, [['@Override', o]]],
    [1, [['protected void ', b], ['onCreate(Bundle b) {', w]]],
    [2, [['super', b], ['.onCreate(b);', w]]],
    [2, [['setContentView(', w], ['R.layout.main', o], [');', w]]],
    [1, [['}', w]]],
    [0, [['}', w]]],
  ];
})();
const LINE = { first: 138, step: 66, left: 128, w: 1024, h: 704 };

function codeTexture() {
  const c = makeCanvas();
  c.width = LINE.w;
  c.height = LINE.h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#031b38'; g.fillRect(0, 0, LINE.w, LINE.h);
  g.fillStyle = '#0a2c52'; g.fillRect(0, 0, LINE.w, 84); // title bar
  ['#ffffff', '#1699E5', '#386e7d'].forEach((k, i) => { g.fillStyle = k; g.beginPath(); g.arc(44 + i * 36, 42, 10, 0, 7); g.fill(); });
  g.font = '600 34px ui-monospace, Menlo, monospace';
  const ends: number[] = []; // where each line's text stops, in pixels
  rows.forEach(([indent, parts], i) => {
    let x = LINE.left + indent * 56;
    const y = LINE.first + i * LINE.step;
    g.fillStyle = 'rgba(168,220,255,.45)';
    g.fillText(`${i + 1}`, 48, y);
    for (const [s, k] of parts) { g.fillStyle = k; g.fillText(s, x, y); x += g.measureText(s).width; }
    ends.push(x + 10);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { t, ends };
}

/** Points on the outlines of a picture, over a w x h rectangle. Outlines, because app screens are mostly white. */
function outline(image: CanvasImageSource, n: number, w: number, h: number, rand: () => number, y0 = MID) {
  const [cw, ch] = [230, Math.round((230 * h) / w)];
  const c = makeCanvas();
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0, cw, ch);
  const px = g.getImageData(0, 0, cw, ch).data;
  const lum = (x: number, y: number) => { const i = (y * cw + x) * 4; return px[i] + px[i + 1] + px[i + 2]; };
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let [x, y] = [0, 0];
    if (i % 6 === 0) { // the frame itself
      const d = rand() * 2 * (cw + ch);
      [x, y] = d < cw ? [d, 0] : d < cw * 2 ? [d - cw, ch] : d < cw * 2 + ch ? [0, d - cw * 2] : [cw, d - cw * 2 - ch];
    } else for (let k = 0; k < 40; k++) {
      x = 1 + Math.floor(rand() * (cw - 2));
      y = 1 + Math.floor(rand() * (ch - 2));
      if (Math.abs(lum(x + 1, y) - lum(x - 1, y)) + Math.abs(lum(x, y + 1) - lum(x, y - 1)) > 130) break;
    }
    out.set([(x / cw - 0.5) * w, y0 + (0.5 - y / ch) * h, 0.14 + (rand() - 0.5) * 0.08], i * 3);
  }
  return out;
}

const rounded = (w: number, h: number, r: number) => {
  const shape = new THREE.Shape();
  shape.absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  shape.absarc(r - w, h - r, r, Math.PI / 2, Math.PI, false);
  shape.absarc(r - w, r - h, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(w - r, r - h, r, Math.PI * 1.5, Math.PI * 2, false);
  return shape;
};
/** Rounded metal slab, 0.2 thick; w and h are half sizes. */
const slab = (w: number, h: number, r: number) =>
  new THREE.ExtrudeGeometry(rounded(w, h, r), { depth: 0.12, bevelSize: 0.035, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -0.06);
const metal = () => new THREE.MeshPhysicalMaterial({ color: '#7d8a96', metalness: 1, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.4, transparent: true });

/** Phone body with its side buttons. */
function phoneBody() {
  const [w, h] = [PHONE.w / 2 + 0.04, PHONE.h / 2 + 0.04];
  const button = (x: number, y: number, long: number) => new THREE.BoxGeometry(0.05, long, 0.07).toNonIndexed().translate(x * (w + 0.035), y, 0);
  return mergeGeometries([
    slab(w, h, 0.24),
    button(1, 0.62, 0.42), button(-1, 0.95, 0.3), button(-1, 0.55, 0.3),
  ]);
}

/** A phone whose screen slides from one picture to the next. */
function makePhone(first: THREE.Texture, shell: THREE.BufferGeometry) {
  const group = new THREE.Group();
  const body = metal();
  group.add(new THREE.Mesh(shell, body));
  const [w, h] = [PHONE.w + 0.08, PHONE.h + 0.08]; // the glass
  const screen = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { a: { value: first }, b: { value: first }, k: { value: 0 }, video: { value: 0 }, seen: { value: 1 }, glint: { value: 0 }, old: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D a, b; uniform float k, video, seen, glint, old; varying vec2 vUv;
      float box(vec2 p, vec2 size, float r) { vec2 q = abs(p) - size * .5 + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      float ink(float d) { return smoothstep(.5, -.5, d / fwidth(d)); }
      void main(){
        vec2 p = (vUv - .5) * vec2(${w.toFixed(3)}, ${h.toFixed(3)});
        float glass = box(p, vec2(${w.toFixed(3)}, ${h.toFixed(3)}), .24);
        if (glass > 0.) discard;
        vec2 size = vec2(${PHONE.w.toFixed(3)}, mix(${PHONE.h.toFixed(3)}, ${OLD.screen.toFixed(3)}, old));
        vec2 u = p / size + .5 + vec2(k, 0.);
        vec3 c = u.x > 1. ? texture2D(b, u - vec2(1., 0.)).rgb : texture2D(a, u).rgb;
        if (video > .5) c = pow(c, vec3(2.2)); // video frames arrive without the sRGB decode
        vec3 front = vec3(.004, .005, .007);
        if (old > .5) {
          front += .05 * ink(box(p - vec2(0., 1.68), vec2(.36, .035), .017)); // speaker
          front += vec3(.01, .03, .07) * ink(length(p - vec2(-.34, 1.68)) - .035); // camera
          front += .16 * ink(abs(length(p - vec2(0., -1.68)) - .15) - .008); // home button
        }
        c = mix(front, c * .82, ink(box(p, size, mix(.2, .015, old))));
        c += .1 * smoothstep(.16, 0., abs(vUv.x + vUv.y * .5 - glint));
        gl_FragColor = vec4(c, seen);
      }`,
  });
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, 0, 0.106), screen));
  return { group, body, u: screen.uniforms };
}

export async function makeSoftware(count: number, trackPoints: [number, number][], city: [number, number, number][], robot: THREE.BufferGeometry, rand: () => number, rainCount: number, play: (on: boolean) => void) {
  const group = new THREE.Group();
  const stage = new THREE.Group(); // moves from component to component
  group.add(stage);
  const [taxi, ...kairos] = await Promise.all(['taxibokko', 'kairos-grades', 'kairos-schedule', 'kairos-home', 'kairos-journal'].map((name) => picture(`/assets/scene/${name}.jpg`)));

  // Computer screen: the code types itself, one line after the other
  const { t: codeTex, ends } = codeTexture();
  const code = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { map: { value: codeTex }, ends: { value: ends }, typed: { value: 0 }, time: { value: 0 }, seen: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D map; uniform float ends[${rows.length}], typed, time, seen; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(map, vUv);
        vec2 p = vec2(vUv.x * ${LINE.w}., (1. - vUv.y) * ${LINE.h}.);
        float row = floor((p.y - ${LINE.first - 44}.) / ${LINE.step}.);
        float x = p.x;
        float part = typed * ${rows.length}. - row; // 0 to 1 while this row is being typed
        float stop = ends[int(clamp(row, 0., ${rows.length - 1}.))];
        float at = mix(${LINE.left}., stop, part);
        bool text = row >= 0. && row < ${rows.length}. && p.x > ${LINE.left - 6}. && p.x < 1000.;
        if (text && part < 1. && (part <= 0. || x > at)) c = vec4(.001, .011, .04, 1.);
        float dy = p.y - ${LINE.first - 30}. - row * ${LINE.step}.;
        if (text && part > 0. && (part < 1. || (row > ${rows.length - 1.5} && fract(time) < .55)) && abs(x - (part < 1. ? at : stop)) < 7. && dy > 0. && dy < 38.) c = vec4(.6, 1.4, 2.2, 1.);
        gl_FragColor = vec4(c.rgb, c.a * seen);
      }`,
  });
  const [w, h] = [WINDOW.w / 2 + 0.12, WINDOW.h / 2 + 0.12];
  const casing = metal();
  const bezel = new THREE.MeshBasicMaterial({ color: '#05070a', transparent: true }); // unlit: a glossy one flares under the lamps
  const monitor = new THREE.Group();
  monitor.add(
    new THREE.Mesh(mergeGeometries([
      slab(w, h, 0.14),
      new THREE.BoxGeometry(0.8, MID - h + 0.9, 0.09).toNonIndexed().translate(0, (0.9 - MID - h) / 2, -0.2), // stand
      new THREE.CylinderGeometry(0.95, 1, 0.08, 64).toNonIndexed().translate(0, 0.05 - MID, -0.1), // foot
    ]), casing),
    new THREE.Mesh(new THREE.ShapeGeometry(rounded(w, h, 0.14)).translate(0, 0, 0.103), bezel),
    new THREE.Mesh(new THREE.PlaneGeometry(WINDOW.w, WINDOW.h).translate(0, 0, 0.112), code),
  );
  monitor.position.y = MID;
  stage.add(monitor);
  /** seen: 0 hidden, 1 there. typed: how much of the code is written. */
  const setMonitor = (seen: number, typed: number, t: number) => {
    monitor.visible = seen > 0;
    code.uniforms.seen.value = casing.opacity = bezel.opacity = seen;
    code.uniforms.typed.value = typed;
    code.uniforms.time.value = t;
  };

  // Three phones: one in front, two that fan out from behind it
  const shell = phoneBody();
  const [main, left, right] = [taxi, kairos[2], kairos[1]].map((t) => makePhone(t, shell));
  const phones = new THREE.Group();
  phones.position.y = MID;
  phones.add(left.group, right.group, main.group);
  stage.add(phones);

  // The real Taxibokko recording. The page plays it and hands over its pictures, upside down as the graphics card wants them.
  const film = Object.assign(new THREE.Texture<ImageBitmap>(), { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter });
  let wanted = false;
  const show = (frame: ImageBitmap) => {
    film.image?.close();
    film.image = frame;
    film.needsUpdate = true;
  };

  // Light that carries one shape into the next. Shapes: 0 circuits, 1 robot, 2 code, 3 Taxibokko, 4 KAIROS, 5 city.
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(robot));
  Object.assign(sampler, { randomFunction: rand }); // missing from the library's types
  sampler.build();
  const v = new THREE.Vector3();
  const body = new Float32Array(count * 3);
  const tracks = new Float32Array(count * 3);
  const towers = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    sampler.sample(v);
    body.set([v.x, v.y, v.z], i * 3);
    towers.set(city[Math.floor(rand() * city.length)], i * 3);
    const [x, z] = trackPoints[Math.floor(rand() * trackPoints.length)];
    tracks.set([x, 0.04 - 0.55 + rand() * rand() * 0.5, z], i * 3);
  }
  const shapes = [tracks, body, outline(codeTex.image, count, WINDOW.w, WINDOW.h, rand), outline(taxi.image, count, PHONE.w * OLD.scale, OLD.screen * OLD.scale, rand, MID + OLD.up), outline(kairos[0].image, count, PHONE.w, PHONE.h, rand), towers];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(shapes[0], 3));
  shapes.slice(1).forEach((s, i) => geo.setAttribute(`s${i + 1}`, new THREE.BufferAttribute(s, 3)));
  geo.setAttribute('seed', new THREE.BufferAttribute(Float32Array.from({ length: count }, rand), 1));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    ...INK,
    uniforms: { day, from: { value: [1, 0, 0, 0, 0, 0] }, to: { value: [1, 0, 0, 0, 0, 0] }, trip: { value: 0 }, moving: { value: 0 }, track: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, storm: { value: 0 }, time: { value: 0 }, size: { value: 1 }, alpha: { value: 1 }, sky: { value: SKY }, ice: { value: ICE } },
    vertexShader: `
      attribute vec3 s1, s2, s3, s4, s5; attribute float seed;
      uniform float from[6], to[6]; uniform vec3 track[4]; // x, z, distance
      uniform float storm, time, size, trip, moving;
      varying float vSeed;
      void main(){
        float late = fract(seed * 7.13);
        float k = mix(trip, smoothstep(.05 + late * .2, .67 + late * .2, trip), moving);
        vec3 a0 = position * from[0] + s1 * from[1] + s2 * from[2] + s3 * from[3] + s4 * from[4] + s5 * from[5];
        vec3 a1 = position * to[0] + s1 * to[1] + s2 * to[2] + s3 * to[3] + s4 * to[4] + s5 * to[5];
        vec3 p = mix(a0, a1, k);
        float low = min(1., sin(k * 3.1416) * 1.6) * moving; // on the way it runs along the main track
        p = mix(p, vec3(p.x * .28, -.35 + seed * seed * 1.5, p.z * .5), low);
        float d = k * track[3].z;
        vec2 at = d < track[1].z ? mix(track[0].xy, track[1].xy, d / max(track[1].z, .001))
          : d < track[2].z ? mix(track[1].xy, track[2].xy, (d - track[1].z) / (track[2].z - track[1].z))
          : mix(track[2].xy, track[3].xy, (d - track[2].z) / max(track[3].z - track[2].z, .001));
        p.xz += at * moving;
        float a = seed * 6.283 + time * .9 + p.y * 1.3;
        p += storm * vec3(cos(a) * (.5 + seed), sin(a * 1.7) * .45 + seed * .5, sin(a) * (.5 + seed));
        p += .02 * vec3(sin(time * 2. + seed * 40.), cos(time * 1.6 + seed * 60.), sin(time + seed * 90.));
        vSeed = seed;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_PointSize = size * (1. + seed * 1.6) * (13. / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 sky, ice; uniform float alpha, day; varying float vSeed;
      void main(){
        float d = length(gl_PointCoord - .5);
        if (d > .5) discard;
        float a = smoothstep(.5, .05, d) * alpha;
        gl_FragColor = vec4(mix(mix(sky * 1.3, ice, step(.8, vSeed)), mix(vec3(.004, .1, .36), vec3(.01, .34, .8), vSeed), day) * a, min(a * 1.3, 1.) * day);
      }`,
  }));
  points.frustumCulled = false;
  group.add(points);

  // Air bubbles and characters of code, rising through the water
  const glyphs = '01{}<>;=()[]/*+-&|!?#$@AaBbDdEeFfGgHhKkLlMmNnPpRrSsTtVvXxYyZz789';
  const atlas = makeCanvas();
  atlas.width = atlas.height = 1024;
  const ag = atlas.getContext('2d')!;
  ag.scale(2, 2);
  ag.font = '700 46px ui-monospace, Menlo, monospace';
  ag.textAlign = 'center';
  ag.fillStyle = '#fff';
  for (let i = 0; i < 64; i++) ag.fillText(glyphs[i % glyphs.length], (i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 48);
  // Last cell: an air bubble
  ag.clearRect(448, 448, 64, 64);
  ag.strokeStyle = '#fff';
  ag.lineWidth = 3;
  ag.beginPath(); ag.arc(480, 480, 21, 0, 7); ag.stroke();
  ag.lineWidth = 5;
  ag.beginPath(); ag.arc(480, 480, 13, 3.5, 4.6); ag.stroke();
  ag.fillStyle = 'rgba(255,255,255,.12)'; ag.beginPath(); ag.arc(480, 480, 21, 0, 7); ag.fill();
  const drops = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    const z = -7 + rand() * 9;
    drops.set([(rand() - 0.5) * 17, rand() * 9, z > -0.8 && z < 1 ? -3 : z], i * 3);
  }
  const rain = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(drops, 3)).setAttribute('seed', new THREE.BufferAttribute(Float32Array.from({ length: rainCount }, rand), 1)), new THREE.ShaderMaterial({
    ...INK,
    uniforms: { day, map: { value: new THREE.CanvasTexture(atlas) }, time: { value: 0 }, amount: { value: 0 }, air: { value: 1 }, size: { value: 1 }, sky: { value: SKY }, ice: { value: ICE } },
    vertexShader: `
      attribute float seed; uniform float time, size, amount, air; varying float vSeed, vGlyph, vA;
      void main(){
        vec3 p = position;
        float bubble = step(fract(seed * 13.7), .12);
        p.y = mod(position.y + time * (.3 + seed * .7 + bubble * .35), 9.) - .4;
        p.x += sin(time * (.7 + seed) + seed * 40.) * .16;
        vSeed = seed;
        vGlyph = mix(floor(mod(seed * 630. + floor(time * (1. + seed * 3.)), 63.)), 63., bubble);
        vA = mix(amount, air * .6, bubble) * smoothstep(-.4, 1., p.y) * smoothstep(8.6, 6.5, p.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_PointSize = size * mix(.7 + step(.92, seed) * .7, .35 + fract(seed * 91.) * 1.1, bubble) * (13. / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 sky, ice; uniform float day; varying float vSeed, vGlyph, vA;
      void main(){
        vec2 cell = vec2(mod(vGlyph, 8.), 7. - floor(vGlyph / 8.));
        float a = texture2D(map, (cell + vec2(gl_PointCoord.x, 1. - gl_PointCoord.y)) / 8.).a;
        float hot = step(.92, vSeed);
        gl_FragColor = vec4(mix(mix(sky * .55, ice * 1.5, hot), mix(vec3(.05, .36, .8), vec3(.004, .1, .32), hot), day) * a * vA * (1. + day * 1.6), min(a * vA * 2.6, 1.) * day);
      }`,
  }));
  rain.frustumCulled = false;
  stage.add(rain);

  // Beam from the chip
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 0.7, 4.2, 48, 1, true).translate(0, 2.1, 0),
    new THREE.ShaderMaterial({
      ...INK, side: THREE.DoubleSide,
      uniforms: { day, amount: { value: 0 }, sky: { value: SKY }, time: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vFlat; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vFlat = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float amount, time, day; uniform vec3 sky; varying vec2 vUv; varying float vFlat; void main(){ float s = .7 + .3 * sin(vUv.x * 90. + time * 2.) + .5 * smoothstep(.05, 0., abs(fract(vUv.y - time * .25) - .5)); float a = pow(max(0., 1. - vUv.y), 2.2) * s * .36 * smoothstep(0., .85, vFlat) * amount; gl_FragColor = vec4(sky * a * (1. + day), a * day); }',
    }),
  );
  stage.add(beam);

  /** The three phones. show: 0 hidden, 1 there. modern: 0 Taxibokko, 1 KAIROS, side phones fanned out. */
  const setPhones = (show: number, modern: number, t: number, still: boolean) => {
    phones.visible = show > 0;
    const on = show > 0.05 && modern < 0.9 && !still;
    if (on !== wanted) play((wanted = on));
    if (!show) return;
    const live = wanted && !!film.image; // until then, or if the browser refuses, the still picture
    const flip = modern > 0.5;
    main.u.video.value = !flip && live ? 1 : 0;
    main.u.old.value = flip ? 0 : 1;
    main.group.scale.setScalar(THREE.MathUtils.lerp(OLD.scale, 1, modern));
    main.group.position.y = OLD.up * (1 - modern);
    main.group.rotation.y = modern * (1 - modern) * 4 * Math.PI * 0.5;
    if (!flip) { main.u.a.value = main.u.b.value = live ? film : taxi; main.u.k.value = 0; }
    [main, left, right].forEach((p, i) => {
      const every = 3.4;
      const beat = t / every + i * 0.33;
      const n = Math.floor(beat);
      const from = i === 0 ? [0, 3][n % 2] : i === 1 ? [2, 0][n % 2] : [1, 3][n % 2];
      const to = i === 0 ? [3, 0][n % 2] : i === 1 ? [0, 2][n % 2] : [3, 1][n % 2];
      if (i || flip) {
        p.u.a.value = kairos[from];
        p.u.b.value = kairos[to];
        p.u.k.value = still ? 0 : THREE.MathUtils.smootherstep(beat - n, 0.8, 1);
      }
      p.u.glint.value = ((t * 0.35 + i * 0.4) % 3) - 0.4;
      p.u.seen.value = i ? show * THREE.MathUtils.smoothstep(modern, 0.3, 0.7) : show;
      p.body.opacity = p.u.seen.value;
      if (!i) return;
      p.group.visible = modern > 0.3;
      const k = THREE.MathUtils.smootherstep(modern, 0.4, 1) * (i === 1 ? -1 : 1);
      p.group.position.set(k * 1.72, -Math.abs(k) * 0.12 + (still ? 0 : Math.sin(t * 0.9 + i * 2) * 0.06), -0.35 - Math.abs(k) * 0.35);
      p.group.rotation.set(0, -k * 0.42, -k * 0.07);
      p.group.scale.setScalar(0.9);
    });
  };

  return { group, stage, monitor, setMonitor, phones, setPhones, points: points.material, rain: rain.material, beam: beam.material, film: show };
}
