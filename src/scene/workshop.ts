import * as THREE from 'three';
import { seeded } from './board';
import { makeBuild } from './build';
import { FIBRES, fibre, FOV, jacket, makeSnow, PX, strands } from './cable';
import { makeDrift, makeFlow, makeSea, makeTraces } from './depths';
import { makeKeyboard } from './keyboard';
import { live } from './live';
import { glowTexture, LIGHT, overPage, studio } from './studio';

// The scene behind "How I build" and "Skills". The cable of Experience comes in at the top, runs behind the phone and ends in the keyboard.
// 100 screen pixels are one unit, and whatever stands at depth 0 lines up with the page.

const { lerp, clamp } = THREE.MathUtils;
const TILT = 0.98; // how far the keyboard leans towards us

export async function createWorkshop(canvas: HTMLCanvasElement, section: HTMLElement, still: boolean) {
  const phone = innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const rooms: Record<string, THREE.Texture> = {};
  const room = (isDay: boolean) => (rooms[String(isDay)] ??= studio(renderer, isDay, phone));
  scene.environment = room(!document.documentElement.classList.contains('dark'));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);
  const sun = new THREE.DirectionalLight('#eaf7ff', 2);
  const lamp = new THREE.PointLight('#dff2ff', 30, 14); // follows the pointer
  scene.add(sun, sun.target, lamp, new THREE.HemisphereLight('#cfeaff', '#5fb0e8', 1));

  const shared = { time: { value: 0 }, front: { value: 0 }, day: { value: 0 }, tall: { value: 1 }, deep: { value: new THREE.Color() } };
  const random = seeded(23);
  const glow = glowTexture('#7fd0ff', '#0d4f86', '#000');
  const build = await makeBuild(shared, glow, random, phone);
  const board = makeKeyboard(phone);
  board.group.rotation.x = TILT;
  const shine = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, ...LIGHT, toneMapped: false }));
  shine.renderOrder = -1;
  const snow = makeSnow(shared, phone ? 140 : 360, random);
  const inside = FIBRES.map((c, i) => fibre(shared, c, i * 0.37));
  const skin = jacket(shared);
  const traces = makeTraces(shared, seeded(31), phone);
  const sea = makeSea(shared, phone, TILT);
  const flow = makeFlow(shared);
  const ear = { value: new THREE.Vector2(0, 99) }; // where the pointer is, in the scene
  const drift = makeDrift(shared, seeded(8), ear, phone);
  scene.add(build.group, board.group, shine, snow, flow.group, drift.group, traces.group, sea.group);

  const track = section.querySelector<HTMLElement>('[data-build]')!;
  const stand = section.querySelector<HTMLElement>('[data-phone]')!;
  const desk = section.querySelector<HTMLElement>('[data-keys]')!;
  let laid: THREE.Mesh[] = [];
  let [width, height, tall] = [0, 0, 1];

  /** The middle of a box of the page, in the scene. */
  const place = (el: HTMLElement) => {
    const [b, top] = [el.getBoundingClientRect(), section.getBoundingClientRect().top];
    return { x: (b.left + b.width / 2 - width / 2) / PX, y: -(b.top - top + b.height / 2) / PX, w: b.width / PX, h: b.height / PX };
  };

  const lay = () => {
    laid.forEach((m) => { scene.remove(m); m.geometry.dispose(); });
    laid = [];
    const wide = width >= 1024;
    const at = (x: number, y: number, z = 0) => new THREE.Vector3((x - width / 2) / PX, -y / PX, z);
    const keys = place(desk);
    const size = Math.min((keys.w * 0.98) / board.size.w, (keys.h * 0.92) / (board.size.d * Math.sin(TILT) + 0.9));
    board.group.scale.setScalar(size);
    board.group.position.set(keys.x, keys.y - 0.12, 0);
    const [start, whole] = [track.getBoundingClientRect(), section.getBoundingClientRect()];
    const below = -(start.bottom - whole.top) / PX;
    traces.span.set(2, below - 1);
    sea.span.set(below, -height / PX);
    for (const d of [flow, drift]) d.span.set(0, -height / PX);
    section.querySelectorAll<HTMLElement>('[data-quiet]').forEach((el, i) => { const t = place(el); for (const d of [drift, traces, sea]) d.quiet[i].set(t.x, t.y, t.w / 2, t.h / 2); });
    sea.place(keys.x, keys.y - 1);
    shine.position.set(keys.x, keys.y, -2);
    shine.scale.set(keys.w * 1.5, keys.h * 2, 1);
    board.group.updateMatrixWorld(true);
    const end = board.plug.getWorldPosition(new THREE.Vector3());
    const out = new THREE.Vector3(0, 0, -1).transformDirection(board.plug.matrixWorld);
    // Where the cable of the last section leaves it, then down behind the phone in slow waves
    const path = wide ? [at(width * 0.6, -60), at(width * 0.56, 200)] : [at(width - 13, -60), at(still ? width - 13 : width * 0.5, 200)];
    const [from, to] = [wide ? 700 : 520, -end.y * PX - 420];
    const waves = Math.max(2, Math.round((to - from) / 620));
    for (let i = 0; i <= waves; i++) path.push(at(still && !wide ? width - 13 : width / 2 + (i % 2 ? 1 : -1) * 34, // the plain list needs the room
       lerp(from, to, i / waves), -2.6));
    path.push(end.clone().addScaledVector(out, 1.5), end.clone().addScaledVector(out, 0.3), end);
    strands(new THREE.CatmullRomCurve3(path, false, 'centripetal'), inside, skin, (g, m) => { const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -2; scene.add(mesh); laid.push(mesh); return mesh; });
  };

  const resize = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const ratio = Math.min(devicePixelRatio, phone ? 1.5 : 1.75);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    tall = (h * ratio) / (2 * Math.tan((FOV * Math.PI) / 360));
    snow.material.uniforms.tall.value = shared.tall.value = tall;
    if (w === width && section.offsetHeight === height) return;
    [width, height] = [w, section.offsetHeight];
    lay();
  };

  const [aim, eye] = [new THREE.Vector2(), new THREE.Vector2()];
  const move = (e: PointerEvent) => { if (e.pointerType !== 'touch') aim.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); };

  // Keys under the pointer
  const ray = new THREE.Raycaster();
  let over = '';
  const press = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
    const name = ray.intersectObjects(board.keys, false)[0]?.object.name ?? '';
    if (name === over && e.type !== 'pointerdown') return;
    over = name;
    if (name) desk.dispatchEvent(new CustomEvent('key', { detail: name }));
  };
  desk.addEventListener('pointermove', press);
  desk.addEventListener('pointerdown', press);

  const [night, sunlit] = [new THREE.Color(0.004, 0.05, 0.14), new THREE.Color(0.9, 0.94, 0.965)];
  let day = -1;
  let p = -1; // the step, following the scroll
  let come = 0;
  let [struck, wait] = ['', 0]; // the last key that sent a ring over the sea, and the time to the next one
  const draw = (dt: number) => {
    const goal = document.documentElement.classList.contains('dark') ? 0 : 1;
    day = still || day < 0 ? goal : lerp(day, goal, 1 - Math.exp(-dt * 4));
    const time = (shared.time.value += dt);
    if (!still) eye.lerp(aim, 1 - Math.exp(-dt * 4));

    const high = canvas.clientHeight / PX;
    const middle = (section.getBoundingClientRect().top - canvas.getBoundingClientRect().top) / PX - high / 2;
    camera.position.set(eye.x * 0.5, middle + eye.y * 0.35, high / (2 * Math.tan((FOV * Math.PI) / 360)));
    camera.lookAt(0, middle, 0);
    snow.material.uniforms.middle.value = middle;
    shared.front.value = middle - high * 0.7; // lit as far as one can see
    shared.deep.value.lerpColors(night, sunlit, day);
    shared.day.value = day;
    for (const m of [skin, snow.material, ...build.inks]) overPage(m, day > 0.5);
    scene.environment = room(day > 0.5);
    scene.environmentIntensity = lerp(0.8, 1, day);
    sun.intensity = lerp(1.2, 2.2, day);
    sun.position.set(-4, middle + 9, 7);
    sun.target.position.set(0, middle, 0);
    lamp.position.set((eye.x * width) / PX / 2, middle + (eye.y * high) / 2, 3.4);

    const t = track.getBoundingClientRect();
    const want = track.dataset.build === 'done' ? 6.9 : clamp(-t.top / Math.max(1, t.height - innerHeight), 0, 1) * 7;
    p = still || p < 0 ? want : lerp(p, want, 1 - Math.exp(-dt * 9));
    build.group.visible = t.bottom > -200 && t.top < innerHeight + 200;
    if (build.group.visible) {
      const box = place(stand);
      build.group.position.set(box.x, box.y, 0);
      build.group.scale.setScalar(Math.min(box.h / 4.35, box.w / 3.5));
      build.group.updateMatrixWorld();
      build.update(p, time, dt, still, eye, tall, day);
    }

    const k = desk.getBoundingClientRect();
    board.group.visible = shine.visible = k.top < innerHeight + 200 && k.bottom > -200;
    if (board.group.visible) {
      const seen = clamp((innerHeight - k.top) / (innerHeight * 0.75), 0, 1);
      come = still ? 1 : Math.max(come, lerp(come, seen * 1.15, 1 - Math.exp(-dt * 6))); // once down, they stay
      board.update(time, dt, still, desk.dataset.pressed, come, day);
      board.group.rotation.set(TILT - eye.y * 0.05, 0, 0);
      board.group.rotation.z = eye.x * -0.02;
      shine.material.color.setScalar(0.4 * (1 - day));
    }
    const dark = 1 - day;
    ear.value.set((eye.x * width) / PX / 2, middle + (eye.y * high) / 2);
    flow.strength.value = drift.strength.value = traces.strength.value = sea.strength.value = dark;
    flow.group.visible = drift.group.visible = dark > 0.01;
    traces.group.visible = dark > 0.01 && middle - high < 2 && middle + high > traces.span.y;
    sea.group.visible = dark > 0.01 && middle - high / 2 < sea.span.x + 1;
    const name = desk.dataset.pressed ?? '';
    wait -= dt;
    if (sea.group.visible && !still && (wait < 0 || (name && name !== struck))) {
      const key = board.keys.find((k) => k.name === name) ?? board.keys[Math.floor(random() * board.keys.length)];
      sea.hit(key.getWorldPosition(new THREE.Vector3()));
      wait = 2.6;
    }
    struck = name;
    renderer.render(scene, camera);
  };

  resize();
  // Prepared in the background, so scrolling never freezes: see createCable
  const nudge = setInterval(() => renderer.getContext().flush(), 60);
  await Promise.race([renderer.compileAsync(scene, camera), new Promise((done) => setTimeout(done, 4000))]);
  clearInterval(nudge);
  const stop = live(section, still, resize, draw, true);
  const keys = new MutationObserver(() => { if (still) draw(0.016); });
  keys.observe(desk, { attributeFilter: ['data-pressed'] });
  if (!still) addEventListener('pointermove', move, { passive: true });

  return () => {
    stop();
    keys.disconnect();
    removeEventListener('pointermove', move);
    desk.removeEventListener('pointermove', press);
    desk.removeEventListener('pointerdown', press);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.MeshStandardMaterial | undefined)?.map?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    Object.values(rooms).forEach((t) => t.dispose());
    renderer.dispose();
  };
}
