import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { makeBoard, makeChip, makeLines, makeTraces, seeded } from './board';
import { makeComponents, makeLabels, TOP } from './components';
import { clearLabels } from './parts';
import { makeCrystal } from './crystal';
import { makeRobot, Pose } from './robot';
import { cameraAt, LAST, LEGS, moment, STATIONS, travelled, VIEWS, way, hop, ride } from './route';
import { makeSoftware, MID } from './software';
import { makeWater } from './water';
import { warm } from './warm';
import { day, glowTexture, picture, studio } from './studio';

/** What the scene has to know about the page. It never asks the page itself, so it can run in a worker. */
export interface Page {
  /** 0 hero, 1 story title, 2 to 7 the milestones, 8 "Learn, always" */
  at: number;
  /** size of the canvas, width of the window, pixels per point */
  w: number; h: number; window: number; density: number;
  dark: boolean;
  /** on screen */
  seen: boolean;
  /** the mouse, -0.5 to 0.5; nothing until it moves */
  mouse?: [number, number];
  /** performance.timeOrigin of the page: its clock */
  born: number;
}
/** What the scene asks from the page. */
export interface Asks { sides: (side: number, away: number) => void; film: (play: boolean) => void }
export interface Running { wake: () => void; film: (frame: ImageBitmap) => void; dispose: () => void }

const { clamp, lerp, smoothstep, smootherstep } = THREE.MathUtils;

/** What each stop of the page looks like. The camera of each stop is in route.ts. */
interface Stop {
  /** what the light becomes: 0 circuits, 1 robot, 2 code, 3 Taxibokko, 4 KAIROS, 5 city */
  light: number;
  /** which side the text is on: -1 left, 1 right */
  text: -1 | 1;
  /** head turn, nod, tilt; body turn, lean; right arm x4; left arm x4; right leg x3; left leg x3 */
  pose: number[];
}
/** The crystal ball, from the top of the processor: on the hero it is exactly where the camera looks, so the loading ball in index.css can lie over it; at the story title it floats over the open processor. */
const HERO = { y: VIEWS[0][3] + 0.22 - TOP, r: 1.3 };
const OVER = { y: 4.25, r: 0.75 };
const REST = [0, 0, 0, 0, 0, 0, 0.13, 0.12, 0, 0, 0.13, 0.12, 0, 0.02, 0.12, 0.08, 0.02, 0.12, 0.08];
const STOPS: Stop[] = [
  { light: 1, text: -1, pose: [-0.05, 0.1, 0, 0.08, 0, 0, 0.13, 0.1, 0, 0.02, 0.13, 0.16, 0, 0.16, 0.1, 0.16, -0.06, 0.12, 0.05] }, // processor
  { light: 0, text: 1, pose: REST },
  { light: 1, text: -1, pose: [-0.1, -0.05, 0.12, -0.15, 0, 0.55, 0.6, 1.95, 0, 0.02, 0.14, 0.15, 0, 0.04, 0.12, 0.08, 0.28, 0.16, 0.45] }, // fan
  { light: 1, text: 1, pose: [0.35, 0.02, 0, 0.12, 0, 0.02, 0.13, 0.14, 0, 0.75, 0.2, 1.6, 0.4, 0.3, 0.12, 0.35, -0.08, 0.13, 0.12] }, // memory
  { light: 5, text: -1, pose: REST }, // power
  { light: 2, text: 1, pose: REST }, // disk
  { light: 3, text: -1, pose: REST }, // graphics card
  { light: 4, text: 1, pose: REST }, // network
  { light: 1, text: -1, pose: [-0.1, -0.04, 0, -0.05, 0, 0.35, 0.36, 0.8, 0.3, 0.35, 0.36, 0.8, 0.3, 0.2, 0.18, 0.2, 0.05, 0.18, 0.1] }, // second processor
];

const FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** How open each place is to the light: less where things meet. Drawn at half size; the lens smooths it. x: open, y: distance. */
const makeShade = () => new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null as THREE.Texture | null }, aspect: { value: 1 }, proj: { value: new THREE.Vector4() } },
  vertexShader: FULL,
  fragmentShader: `
    uniform sampler2D tDepth; uniform float aspect; uniform vec4 proj; varying vec2 vUv;
    // Always the middle of a depth pixel: this picture is half as large, so its own pixels fall right between two of them
    vec3 place(vec2 uv){ vec2 size = vec2(textureSize(tDepth, 0)); uv = (floor(uv * size + .25) + .5) / size; float d = 8. / (80. - textureLod(tDepth, uv, 0.).r * 79.9); return vec3((uv * 2. - 1. + proj.zw) * proj.xy * d, -d); } // seen from the camera
    vec3 least(vec3 a, vec3 b){ return dot(a, a) < dot(b, b) ? a : b; }
    void main(){
      vec3 p = place(vUv);
      float mid = -p.z, shut = 0.;
      if (mid < 34.) {
        vec2 px = 1. / vec2(textureSize(tDepth, 0));
        vec3 dx = least(place(vUv + vec2(px.x, 0.)) - p, p - place(vUv - vec2(px.x, 0.))), dy = least(place(vUv + vec2(0., px.y)) - p, p - place(vUv - vec2(0., px.y)));
        vec3 face = normalize(cross(dx, dy));
        vec2 cell = mod(floor(gl_FragCoord.xy), 4.);
        float reach = min(.42 / (mid * proj.y * 2.), .06), turn = mod(cell.x * 5. + cell.y * 7. + cell.x * cell.y * 2., 16.) / 16. * 6.2832; // every square of 4 by 4 covers all directions
        for (int i = 0; i < 14; i++) {
          float a = float(i) * 2.39996 + turn;
          vec2 at = vUv + sqrt((float(i) + .5) / 14.) * reach * vec2(cos(a) / aspect, sin(a));
          if (at != clamp(at, 0., 1.)) continue; // outside the picture
          vec3 v = place(at) - p;
          float l = dot(v, v);
          shut += max(dot(v, face) - .004 * mid, 0.) / (l + .012) * smoothstep(.5, .1, l);
        }
      }
      gl_FragColor = vec4(mix(pow(max(1. - shut * .047, 0.), 1.6), 1., smoothstep(20., 34., mid)), mid, 0., 1.);
    }`,
});

/** The camera lens. Everything near is crisp and only the far background softens. It also adds the shafts of light from the surface. */
const Lens = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, tShade: { value: null as THREE.Texture | null }, aspect: { value: 1 }, focus: { value: 12 }, time: { value: 0 }, fine: { value: 1 }, day, sun: { value: new THREE.Vector2(0.5, 1.3) }, rays: { value: new THREE.Color() } },
  vertexShader: FULL,
  fragmentShader: `
    uniform sampler2D tDiffuse, tDepth, tShade; uniform float aspect, focus, time, fine, day; uniform vec2 sun; uniform vec3 rays; varying vec2 vUv;
    float hash(float n){ return fract(sin(n * 91.345) * 47453.5453); }
    float noise(float x){ float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
    float away(vec2 uv){ return 8. / (80. - textureLod(tDepth, uv, 0.).r * 79.9); } // near .1, far 80
    vec3 look(vec2 uv){ vec3 c = textureLod(tDiffuse, uv, 0.).rgb; return c / (1. + max(c.r, max(c.g, c.b))); } // 0 to 1, so a lamp does not swamp its neighbours
    void main(){
      vec2 px = 1. / vec2(textureSize(tDiffuse, 0));
      float mid = away(vUv), far = smoothstep(1.7, 3.6, mid / focus) * step(mid, 70.); // open water stays clear, and so does what floats in it
      // Under water, but only far away: moving a pixel by a fraction softens it
      vec2 uv = vUv + far * .0009 * vec2(sin(vUv.y * 24. + time * .9), cos(vUv.x * 19. + time * .7));
      vec3 c = textureLod(tDiffuse, uv, 0.).rgb;
      if (far > .02) {
        float n = 1.;
        for (int i = 1; i < 16; i++) {
          float a = float(i) * 2.39996;
          vec2 at = uv + sqrt(float(i) / 16.) * .0008 * far * vec2(cos(a), sin(a) * aspect);
          if (away(at) < mid * .8) continue; // what is close keeps its edge
          c += min(textureLod(tDiffuse, at, 0.).rgb, 9.); n += 1.;
        }
        c /= n;
      } else {
        vec3 own = look(uv), n = look(uv + vec2(0., px.y)), s = look(uv - vec2(0., px.y)), e = look(uv + vec2(px.x, 0.)), w = look(uv - vec2(px.x, 0.));
        vec3 low = min(own, min(min(n, s), min(e, w))), high = max(own, max(max(n, s), max(e, w)));
        own = clamp(own + (own - (n + s + e + w) * .25) * .4, low, min(high, .995)); // crisper, without rims
        c = own / (1. - max(own.r, max(own.g, own.b)));
      }
      // Darker where things meet, but light itself is never in the shade
      vec2 half1 = 1. / vec2(textureSize(tShade, 0));
      vec2 open = vec2(0.);
      for (int i = 0; i < 4; i++) {
        vec2 near = textureLod(tShade, vUv + half1 * vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.), 0.).xy;
        float w = exp(-abs(near.y - mid) * 2.5) + .001;
        open += vec2(near.x, 1.) * w;
      }
      c *= mix(1., mix(open.x / open.y, 1., smoothstep(mix(.9, 9., day), mix(2.5, 18., day), max(c.r, max(c.g, c.b)))), fine);
      vec2 to = (vUv - sun) * vec2(aspect, 1.);
      float angle = atan(to.x, -to.y);
      float shaft = noise(angle * 7. + time * .11) * .65 + noise(angle * 19. - time * .17) * .35;
      shaft = smoothstep(.42, .95, shaft) * smoothstep(1.7, .15, length(to)) + .25 * smoothstep(1.2, .1, length(to));
      shaft *= mix(.08, 1., smoothstep(focus * 1.05, focus * 2.2, mid)); // the light falls behind whatever is close
      float dither = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5; // hides banding
      gl_FragColor = vec4(c + rays * max(shaft, 0.) + dither * mix(.004, .01 * c.g, day), 1.);
    }`,
};

export async function createScene(canvas: HTMLCanvasElement | OffscreenCanvas, page: Page, asks: Asks, still: boolean): Promise<Running> {
  const phone = page.window < 1024;
  /** Dark mode is moonlight, light mode is sunlight. */
  const moonlit = () => page.dark;
  // Without a graphics card every picture would take seconds: better the still ball
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // asking makes everything wait for the graphics card
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const rooms: Record<string, THREE.Texture> = {}; // reflections of the night and of the day, made when first needed
  const room = (isDay: boolean) => (rooms[String(isDay)] ??= studio(renderer, isDay, phone));
  scene.environment = room(!moonlit());
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);

  const back = new THREE.PointLight('#1699E5', 60, 30);
  const core = new THREE.PointLight('#4fc0ff', 0, 12);
  const lamp = new THREE.PointLight('#dff2ff', 13, 16); // follows the cursor
  scene.add(back, core, lamp);

  const white = new THREE.Color('#fff1e2'); // balances the blue water, so the armour reads white
  const rand = seeded(7);
  clearLabels();
  const time = { value: 0 };
  const water = makeWater(scene, time, phone);
  const lines = makeLines(rand);
  const traces = makeTraces(lines, rand, time);
  const board = await makeBoard(rand, lines, phone);
  const { all: components, cityPoints } = makeComponents(rand);
  const [logo, je, robot] = await Promise.all([
    picture('/assets/je-noir-blanc.png'),
    picture('/assets/scene/je.webp'),
    makeRobot(),
  ]);
  const chip = makeChip(rand, logo);
  chip.layers.forEach(({ obj, rest }) => { obj.position.y = rest; });
  const second = chip.group.clone(); // the processor at the end of the route
  second.position.set(STATIONS[7][0], 0, STATIONS[7][1]);
  const near: [number, number][] = [];
  for (const l of lines.slice(0, 39)) for (let i = 1; i < l.pts.length; i++) {
    const [[x0, y0], [x1, y1]] = [l.pts[i - 1], l.pts[i]];
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 5);
    for (let k = 0; k < n; k++) near.push([lerp(x0, x1, k / n), lerp(y0, y1, k / n)]);
  }
  const soft = await makeSoftware(phone ? 7000 : 16000, near, cityPoints, robot.surface(), rand, phone ? 180 : 420, asks.film);
  const crystal = makeCrystal(je);
  robot.group.add(crystal.group);
  robot.group.position.y = soft.group.position.y = TOP;
  scene.add(board.group, traces.group, makeLabels(), chip.group, second, ...components.map((c) => c.group), robot.group, soft.group);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(12,82,124,.7)', 'rgba(5,44,82,.42)', 'rgba(1,13,40,0)'), fog: false, depthWrite: false, transparent: true }));
  halo.renderOrder = -1;
  scene.add(halo);

  // Dust in the light
  const dustCount = phone ? 160 : 420;
  const dust = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: dustCount * 3 }, (_, i) => (i % 3 === 1 ? rand() * 7 : (rand() - 0.5) * 30)), 3)),
    new THREE.PointsMaterial({ color: '#7fcfff', size: 0.035, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  dust.frustumCulled = false;
  const { here } = traces.uniforms; // where the journey is now
  // It stays put on the board while we pass, and repeats every 30 units.
  dust.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { here, time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 here; uniform float time;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x += time * .12; transformed.y = mod(transformed.y + time * .1, 7.); transformed.xz = mod(transformed.xz - here.xz + 15., 30.) - 15. + here.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= smoothstep(.5, .2, distance(gl_PointCoord, vec2(.5)));');
  };
  scene.add(dust);
  // Solid things throw shadows. Light, glass and the growing city do not.
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !(mesh.material instanceof THREE.MeshStandardMaterial) || mesh.material.transparent || mesh.name === 'city') return;
    mesh.receiveShadow = true;
    if (mesh.parent !== board.group && mesh.parent !== traces.group) mesh.castShadow = true;
  });
  water.soak();

  // The scene goes into one smooth-edged picture with a depth map; the effects after it use plain ones
  const shot = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: phone ? 2 : 4, depthTexture: new THREE.DepthTexture(1, 1) });
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  const lens = new ShaderPass(Lens, 'none');
  lens.uniforms.tDiffuse.value = shot.texture;
  lens.uniforms.tDepth.value = shot.depthTexture;
  const shade = makeShade();
  const shaded = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false });
  const over = new FullScreenQuad(shade);
  shade.uniforms.tDepth.value = shot.depthTexture;
  lens.uniforms.tShade.value = shaded.texture;
  composer.addPass(lens);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.5, 3);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const best = Math.min(page.density || 1, phone ? 1.5 : 2); // like the other scenes: on a phone twice as sharp costs too much memory
  let ratio = best;
  let [w, h] = [1, 1];
  const resize = () => {
    w = page.w || 1;
    h = page.h || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    shot.setSize(w * ratio, h * ratio);
    shaded.setSize(Math.ceil((w * ratio) / 2), Math.ceil((h * ratio) / 2));
    camera.aspect = shade.uniforms.aspect.value = lens.uniforms.aspect.value = w / h;
  };

  // born: the opening, 0 to 1, only at the top of the page; it waits a moment below 0, while the loading ball fades. fold: 0 robot, 1 crystal ball.
  const now = { at: page.at, speed: 0, born: still || page.at > 0.5 ? 1 : -0.2, clock: 0, day: +!moonlit(), fold: 1 };
  const ball = new THREE.Vector3(); // where the crystal ball is, from the top of the processor
  const sun = new THREE.Vector3();
  const mouse = { x: 0, y: 0 };
  let sides = '';
  const clock = performance.timeOrigin - page.born; // the page opened earlier than a worker

  const draw = (t: number, dt = 0) => {
    time.value = t;
    const s = clamp(now.at, 0, LAST);
    const { k, f, leg, trip, run } = moment(s);
    const [A, B] = [STOPS[k - 1], STOPS[k]];
    const cross = smootherstep(f, 0.42, 0.74); // the object changes side while no text is there
    const move = leg < 0 ? smoothstep(f, 0.42, 0.95) : smoothstep(trip, 0.1, 0.85);
    const wide = page.window >= 1024;
    const drift = (speed: number, phase = 0) => (still ? 0 : Math.sin(t * speed + phase));
    /** How much of something is there, given the stops that have it. It is gone before the ball comes out of the board, and forms again once the ball has sunk into it: see `there`. */
    const seen = (has: (p: Stop) => boolean, from = 0.78, gone = 0.13) => {
      const [a, b] = [has(A), has(B)];
      if (leg >= 0) return Math.max(a ? 1 - smoothstep(trip, 0, gone) : 0, b ? smoothstep(trip, from, 1) : 0);
      return a && b ? 1 : a ? 1 - smoothstep(f, 0.42, 0.66) : b ? smoothstep(f, 0.55, 0.9) : 0;
    };
    const travelling = leg < 0
      ? (A.light === B.light ? 0 : 4 * move * (1 - move))
      : smoothstep(trip, 0, 0.22) * (1 - smoothstep(trip, 0.78, 1));
    const flying = k === 7; // the phone itself makes this trip
    const [px, pz] = way(leg, run);
    here.value.set(px, 0, pz);
    const [sx, sz] = flying ? [px, pz] : way(leg, trip < 0.5 ? 0 : 1); // swapped while nothing stands there
    soft.stage.position.set(sx, 0, sz);

    // The robot travels as a crystal ball: it folds up before it leaves and unfolds where it arrives.
    const born = now.born;
    const [was, will] = [A.light === 1, B.light === 1];
    const rolled = leg < 0 ? born < 0.04 || f > 0.46 : will && trip > 0.7 ? false : !(was && trip < 0.05);
    const pace = dt / (born < 1 ? 2.3 : 1.5); // in its own time, however fast the scroll
    now.fold = still || (leg >= 0 && !was && !will) ? +rolled : clamp(now.fold + clamp(+rolled - now.fold, -pace, pace), 0, 1);
    // ...but never slower than the trip: past the middle of the way it is a ball
    if (!still && leg >= 0 && (was || will)) now.fold = Math.max(now.fold, (was ? smoothstep(trip, 0.04, 0.32) : 1) * (will ? 1 - smoothstep(trip, 0.68, 0.96) : 1));
    const fold = now.fold;
    // It comes out of the board, or goes back into it, where the next thing is not the robot. No ball where the phone flies: they would share the track.
    const there = flying ? 0 : leg <= 0 ? 1 : (was ? 1 : smoothstep(trip, 0.13, 0.28)) * (will ? 1 : 1 - smoothstep(trip, 0.66, 0.8));
    const low = leg < 0 ? 0 : smoothstep(trip, 0.02, 0.26) * (1 - smoothstep(trip, 0.6, 0.86));
    const [y0, y1] = [leg === 0 ? OVER.y : HERO.y, HERO.y];
    const along = ride(run, smootherstep(fold, 0.6, 0.95), was && !(will && trip > 0.5));
    const [bx, bz] = way(leg, along);
    const radius = (leg < 0 ? lerp(HERO.r, OVER.r, smoothstep(f, 0.5, 0.95)) : lerp(leg === 0 ? lerp(OVER.r, 1.15, trip) : 1.15, 0.68, low)) * there;
    if (leg < 0) ball.set(bx, lerp(HERO.y, OVER.y, smoothstep(f, 0.5, 0.95)), bz);
    else {
      const [height, share] = hop(leg, along); // over the tall parts
      const y = lerp(lerp(y0, y1, smoothstep(trip, 0.3, 0.7)), 0.85 + drift(2.1) * 0.08, low) * lerp(0.1, 1, there);
      ball.set(bx, Math.max(lerp(y, height - TOP + radius, share), radius + 0.06), bz); // never into the chip it stands on
    }
    const body = there * (1 - smoothstep(fold, 0.1, 0.8)); // how much of it is a robot
    robot.group.visible = there > 0;
    crystal.group.visible = fold > 0.3;
    crystal.group.position.copy(ball).y += fold > 0.9 ? drift(1.3) * 0.05 * (leg < 0 ? smoothstep(f, 0.5, 0.9) : 1) : 0;
    crystal.group.scale.setScalar(Math.max(radius * smootherstep(fold, 0.3, 0.72), 0.001));
    const v = A.pose.map((a, i) => lerp(a, B.pose[i], move));
    const lookX = page.mouse ? mouse.x * 0.9 : drift(0.45) * 0.28;
    const lookY = page.mouse ? mouse.y * 0.45 : drift(0.31, 2) * 0.08;
    const wave = (STOPS[Math.round(s)] === STOPS[2] ? 1 - Math.abs(s - 2) * 2 : 0) * drift(4.2);
    // Milestone "Virginia": bowed over its hand like a thinker, then it looks up.
    const think = k === 3 ? smoothstep(f, 0.6, 0.85) * (1 - smoothstep(f, 0.93, 1)) : 0;
    const pose: Pose = {
      head: [v[0] + lookX, v[1] + lookY + think * 0.45, v[2] + drift(0.6, 1) * 0.04],
      body: [v[3] + lookX * 0.3 + drift(0.5) * 0.08, v[4] + drift(1.1) * 0.012],
      right: [v[5] + drift(0.8) * 0.07, v[6] + drift(0.7, 1) * 0.04 + wave * 0.1, v[7] + drift(0.9, 2) * 0.09 + wave * 0.32, v[8]],
      left: [v[9] + drift(0.8, 3) * 0.07, v[10] + drift(0.7, 4) * 0.04, v[11] + drift(0.9, 5) * 0.09, v[12] + drift(0.6) * 0.15],
      rightLeg: [v[13], v[14], v[15] + drift(1.1) * 0.02],
      leftLeg: [v[16], v[17], v[18] + drift(1.1) * 0.02],
    };
    // Hero: every few seconds the armour opens a little and locks again.
    const burst = k === 1 && born >= 1 && !still ? Math.max(0, Math.sin(now.clock * 0.55 - 1.2)) ** 10 * (1 - smoothstep(f, 0.3, 0.5)) : 0;
    if (there > 0) robot.fold(pose, fold, ball, Math.max(radius, 0.001), burst, t);

    // Light: every point runs down the track and settles into the next shape
    const u = soft.points.uniforms;
    u.from.value = [0, 1, 2, 3, 4, 5].map((i) => +(i === A.light));
    u.to.value = [0, 1, 2, 3, 4, 5].map((i) => +(i === B.light));
    u.trip.value = leg < 0 ? move : trip;
    u.moving.value = leg < 0 ? 0 : 1;
    if (leg >= 0) LEGS[leg].pts.forEach(([x, z], i) => u.track.value[i].set(x, z, LEGS[leg].cum[i]));
    u.storm.value = still ? 0 : leg < 0 ? (A.light === B.light ? 0 : travelling * 0.85) : travelling * 0.3;
    u.time.value = t;
    u.size.value = h * ratio * 0.0036;
    const calm = (p: Stop) => (p.light === 0 ? 0.75 : p.light === 5 ? 0.3 : 0);
    u.alpha.value = Math.max(lerp(calm(A), calm(B), move) * (1 - low), travelling * (was || will ? 0.05 * (1 - now.day) : 0.5)); // the ball does the travelling where there is one

    // Code window
    const code = seen((p) => p.light === 2);
    soft.setMonitor(code, still ? 1 : k === 5 ? smoothstep(f, 0.7, 0.98) : k === 6 ? 1 : 0, t);
    soft.rain.uniforms.amount.value = Math.max(code, 0.16 * (1 - travelling));
    soft.rain.uniforms.air.value = 1 - travelling;
    soft.rain.uniforms.time.value = t;
    soft.rain.uniforms.size.value = h * ratio * 0.026;

    // Phones
    const app = flying ? 1 : seen((p) => p.light === 3 || p.light === 4);
    soft.setPhones(app, flying ? smoothstep(trip, 0.6, 1) : k > 7 ? 1 : 0, t, still);
    const turn = mouse.x * 0.35 + drift(0.55) * 0.16;
    soft.phones.rotation.set(drift(0.7, 1) * 0.04 + mouse.y * 0.12, turn, 0);
    soft.phones.position.y = MID + drift(0.9) * 0.07;
    soft.monitor.rotation.y = turn * 0.8;

    // First processor: opens up at the story title, closed when the robot stands on it.
    const open = k === 1 ? smoothstep(f, 0.55, 1) : k === 2 ? 1 - smoothstep(f, 0.3, 0.55) : 0;
    chip.layers.forEach(({ obj, rest, apart }, i) => {
      const e = clamp(open * 1.6 - i * 0.12, 0, 1);
      obj.position.y = lerp(rest, apart + drift(0.9, i * 1.1) * 0.1, e * e * (3 - 2 * e));
      obj.rotation.y = e * ((i - 2) * 0.1 + drift(0.4, i) * 0.12);
    });
    // The other components sleep until the light reaches them, and stay awake behind us.
    const city = seen((p) => p.light === 5);
    components.forEach((c, i) => {
      const station = i + 1;
      c.group.visible = station >= leg - 1 && station <= leg + 2;
      if (c.group.visible) c.update(t, station <= leg ? 1 : station === leg + 1 ? smoothstep(trip, 0.42, 0.75) : 0, station === 3 ? city : 0);
    });
    second.visible = leg >= 5;
    const shine = there * smoothstep(fold, 0.6, 1); // the ball lights what is near it
    const on = Math.max(body, code, app);
    soft.beam.uniforms.amount.value = (leg < 0 ? on * 0.8 + travelling * 0.6 : on * 0.8) * (1 - body * 0.45);
    soft.beam.uniforms.time.value = t;
    core.color.set('#4fc0ff').lerp(white, body);
    core.intensity = Math.max(on, city) * lerp(1.2, 42, body) + travelling * (leg < 0 ? 5 : 1.6) + shine * 16;
    lamp.intensity = 13 - now.day * 6;
    core.position.set(bx - body * 4.2, lerp(1.2, 6.8, body), bz + lerp(1.2, 5.6, body)).lerp(sun.copy(ball).setY(ball.y + TOP - radius * 1.2), shine); // on the robot's chest when it is there, under the ball when it is that
    back.position.set(px - 4, 6, pz - 6);
    chip.mark.color.setRGB(0.35, 0.75, 1).multiplyScalar(0.9 + on * 0.6);

    // Board: the current runs just ahead of us and leaves the path lit.
    water.follow(px, pz - 3);
    board.follow(pz - 2);
    const tu = traces.uniforms;
    tu.reach.value = travelled(leg, smoothstep(trip, 0.02, 0.62)) + (leg < 0 ? lerp(12, 24, move) - travelling * 10 : lerp(k === 2 ? 24 : 9, 9, trip));
    tu.power.value = lerp(A.light === 0 ? 1.15 : 0.85, B.light === 0 ? 1.15 : 0.85, move);
    
    tu.rush.value = leg < 0 ? 0 : travelling;

    // Camera: follows the track, never parks, and leans into fast scrolling
    const start = 1 - smoothstep(born, 0, 1);
    const tall = w / h < 0.9;
    const view = cameraAt(s, tall ? 1.5 : w / h < 1.4 ? 1.2 : 1, {
      az: mouse.x * 0.22 + drift(0.17) * 0.12 + start * 0.7,
      el: mouse.y * 0.1 + drift(0.23, 1) * 0.025,
      far: start * 3 + (leg < 0 ? travelling * 1.2 : 0),
    });
    const a = view.azimuth;
    camera.position.set(...view.eye);
    camera.lookAt(...view.target);
    camera.rotateZ(clamp(now.speed * 0.05, -0.06, 0.06) + (still ? 0 : view.roll));
    halo.position.set(...view.target).sub(camera.position).multiplyScalar(2.1).add(camera.position).setY(view.target[1] + 1);
    halo.scale.setScalar(24 + drift(0.4) * 1.5);
    // Keep the object clear of the text: on the other side on computers; below the hero text, then above the cards, on phones.
    const text = lerp(A.text, B.text, cross);
    const away = A === STOPS[0] ? cross : 1; // 0 on the hero
    const top = wide ? lerp(-30, 0, away) : lerp(-326, h * 0.178, away); // on the hero: under the menu, or under the buttons on phones
    camera.setViewOffset(w, h, wide ? w * 0.21 * text : 0, top, w, h);
    lens.uniforms.focus.value = camera.position.distanceTo(sun.set(...view.target));
    if (sides !== (sides = `${text} ${away}`)) asks.sides(text, away);
    // Water: sunlight or moonlight, with its shafts pointing back at the source
    day.value = now.day;
    scene.environment = room(now.day > 0.5);
    bloom.enabled = now.day < 0.5; // in the white room it only smears
    dust.material.blending = now.day > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    dust.material.color.set(now.day > 0.5 ? '#3a86bd' : '#7fcfff');
    water.light(now.day, renderer, lens.uniforms.rays);
    if (!wide) lens.uniforms.rays.value.multiplyScalar(0.6); // text sits right under the rays on phones
    water.dome.position.copy(camera.position);
    camera.updateMatrixWorld();
    crystal.update(t, camera, smoothstep(fold, 0.84, 1));
    sun.copy(water.toward).multiplyScalar(50).add(camera.position).project(camera);
    lens.uniforms.sun.value.set(clamp(sun.x / 2 + 0.5, -0.2, 1.2), clamp(sun.y / 2 + 0.5, 1.12, 1.6));
    lens.uniforms.time.value = t;
    const e = camera.projectionMatrix.elements;
    shade.uniforms.proj.value.set(1 / e[0], 1 / e[5], e[8], e[9]);
    halo.material.opacity = 1 - now.day;
    // The lamp follows the cursor across the armour
    lamp.position.set(px + Math.sin(a + mouse.x * 2.4) * 5, 3.4 - mouse.y * 5, pz + Math.cos(a + mouse.x * 2.4) * 5);
    dust.position.y = drift(0.1) * 0.4;
    renderer.setRenderTarget(shot);
    renderer.render(scene, camera);
    if (lens.uniforms.fine.value) { renderer.setRenderTarget(shaded); over.render(renderer); }
    composer.render();
  };

  let raf = 0;
  let last = 0;
  let slow = 0;
  let frames = 0;
  let good = 0;
  let tries = 3;
  let quick = 1; // the shortest and the total time between pictures, over 60 of them
  let total = 0;
  let half = false; // a fast screen we cannot keep up with gets every second picture: steady, and the page keeps some of the graphics card
  const loop = (ms: number) => {
    raf = page.seen ? requestAnimationFrame(loop) : 0;
    if (w !== page.w || h !== page.h) { resize(); frames = 0; }
    if (half && ms - last < 12) return;
    const dt = Math.min(0.1, (ms - last) / 1000);
    last = ms;
    if (still) {
      // Calm version: no movement, just the right picture for the text being read.
      const at = Math.round(page.at);
      const day = +!moonlit();
      if (at === now.at && day === now.day && frames > 2) return;
      now.at = at;
      now.day = day;
      frames++;
      draw(0);
      return;
    }
    const ease = 1 - Math.exp(-dt * 6);
    const step = (page.at - now.at) * ease;
    now.at += step;
    now.speed += (step / Math.max(dt, 0.001) - now.speed) * ease;
    now.day = clamp(now.day + (moonlit() ? -dt : dt), 0, 1);
    if (now.born < 1) now.born = Math.min(1, now.born + dt / 3.4);
    else now.clock += dt;
    const [mx, my] = page.mouse ?? [0, 0];
    mouse.x += (mx - mouse.x) * ease * 0.6;
    mouse.y += (my - mouse.y) * ease * 0.6;
    draw((ms + clock) / 1000, dt);
    // Slower machine: draw fewer pixels rather than drop frames, and go back up when it can. The opening does not count.
    slow += dt > 0.026 ? 1 : 0;
    quick = Math.min(quick, dt);
    total += dt;
    if (now.born >= 1 && ++frames % 60 === 0) {
      if (slow > 30) {
        good = 0;
        if (ratio > 1) { ratio = Math.max(1, ratio * 0.82); resize(); }
        else lens.uniforms.fine.value = 0;
      } else if (slow < 4 && ratio < best && ++good > 4 && tries > 0) { good = 0; tries--; ratio = best; resize(); }
      if (quick < 0.0095 && total / 60 > quick * 1.25) half = true;
      slow = total = 0;
      quick = 1;
    }
  };
  const wake = () => { if (page.seen && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  resize();
  // Prepare everything while the page stays smooth, then draw once: when this function is done there is a picture.
  await warm(renderer, scene, camera, shot, [shade, lens.material, bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial]);
  draw((performance.now() + clock) / 1000);
  wake();

  const dispose = () => {
    page.seen = false;
    cancelAnimationFrame(raf);
    Object.values(rooms).forEach((t) => t.dispose());
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of [m.material].flat()) x?.dispose();
    });
    composer.dispose();
    shot.dispose();
    shaded.dispose();
    shade.dispose();
    renderer.dispose();
  };
  return { wake, film: soft.film, dispose };
}
