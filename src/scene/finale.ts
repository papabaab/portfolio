import * as THREE from 'three';
import { seeded } from './board';
import { helper } from './build';
import { FOV, makeSnow, PX } from './cable';
import { makeDrift, makeFlow, makeJellies, makeSound } from './depths';
import { makeBadge, makeBall, makeBook, makeBottle, makeBubbles, makeCap, makeHalo, makeShade } from './keepsakes';
import { live } from './live';
import { ease } from './route';
import { glowTexture, overPage, studio } from './studio';

// The scene behind "About me", "Education" and "Contact". A small robot stands by in each of them.
// 100 screen pixels are one unit, and whatever stands at depth 0 lines up with the page.

const { lerp, clamp } = THREE.MathUtils;

export async function createFinale(canvas: HTMLCanvasElement, section: HTMLElement, still: boolean) {
  const phone = innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const rooms: Record<string, THREE.Texture> = {};
  const room = (isDay: boolean) => (rooms[String(isDay)] ??= studio(renderer, isDay, phone));
  scene.environment = room(!document.documentElement.classList.contains('dark'));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);
  const sun = new THREE.DirectionalLight('#eaf7ff', 2);
  scene.add(sun, sun.target, new THREE.HemisphereLight('#cfeaff', '#5fb0e8', 1));

  const shared = { time: { value: 0 }, day: { value: 0 }, tall: { value: 1 } };
  const random = seeded(41);
  const glow = glowTexture('#7fd0ff', '#0d4f86', '#000');
  const metal = (color: string, metalness: number, roughness: number) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat: 1, clearcoatRoughness: 0.12 });
  const suit = [metal('#eef3f7', 0.15, 0.24), metal('#0d3a78', 0.55, 0.3), metal('#04080e', 0.2, 0.12), metal('#b9c3cb', 1, 0.25)] as const;
  const [carrier, graduate, postman] = [-1, -1, 0].map((tool) => { const h = helper(tool, glow, ...suit); scene.add(h.group); return { ...h, look: new THREE.Vector3(0, 0, 5) }; });

  const box = (name: string) => section.querySelector<HTMLElement>(`[data-${name}]`)!;
  const [badgeBox, ballBox, stack, bottleBox] = ['badge', 'ball', 'books', 'bottle'].map(box);
  const shelves = [...section.querySelectorAll<HTMLElement>('[data-book]')];

  const badge = await makeBadge();
  const ball = makeBall();
  const shade = makeShade(shared);
  const cap = makeCap();
  cap.group.position.y = 0.2;
  cap.group.rotation.set(0.12, 0, -0.09);
  graduate.group.add(cap.group);
  const bottle = makeBottle(shared);
  const bubbles = makeBubbles(shared, random);
  const snow = makeSnow(shared, phone ? 140 : 340, random);
  const halos = [0, 1, 2].map(() => { const h = makeHalo(shared); scene.add(h); return h; });
  const ear = { value: new THREE.Vector2(0, 99) }; // where the pointer is, in the scene
  const [sound, jellies, drift, flow] = [makeSound(shared, ear, phone), makeJellies(shared, seeded(12), phone), makeDrift(shared, seeded(9), ear, phone), makeFlow(shared)];
  const depths = [sound, jellies, drift, flow];
  scene.add(badge.swing, ball, shade, bottle.group, bubbles, snow, ...depths.map((d) => d.group));
  let books: THREE.Group[] = [];

  let [width, height, tall] = [0, 0, 1];
  /** The middle of a box of the page, in the scene. */
  const place = (el: HTMLElement) => {
    const [b, top] = [el.getBoundingClientRect(), section.getBoundingClientRect().top];
    return { x: (b.left + b.width / 2 - width / 2) / PX, y: -(b.top - top + b.height / 2) / PX, w: b.width / PX, h: b.height / PX };
  };
  let at = { badge: place(badgeBox), ball: place(ballBox), stack: place(stack), bottle: place(bottleBox), shelves: shelves.map(place) };
  const lay = () => {
    at = { badge: place(badgeBox), ball: place(ballBox), stack: place(stack), bottle: place(bottleBox), shelves: shelves.map(place) };
    books.forEach((b) => { scene.remove(b); b.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const k = m.material as THREE.MeshPhysicalMaterial | undefined; k?.map?.dispose(); k?.alphaMap?.dispose(); k?.dispose(); }); });
    books = at.shelves.map((s, i) => { const b = makeBook(i, s.w * [0.94, 0.88, 0.97, 0.85, 0.92, 0.96][i], s.h * 0.995); scene.add(b); return b; });
    const top = section.getBoundingClientRect().top;
    const heights = (id: string) => { const q = section.querySelector(`#${id}`)!.getBoundingClientRect(); return [-(q.top - top) / PX, -(q.bottom - top) / PX] as const; };
    sound.span.set(...heights('about'));
    drift.loud.set(...heights('education'));
    jellies.span.set(...heights('contact'));
    for (const d of [drift, flow]) d.span.set(0, -height / PX);
    section.querySelectorAll<HTMLElement>('[data-quiet]').forEach((el, i) => { const t = place(el); for (const d of depths) d.quiet[i].set(t.x, t.y, t.w / 2, t.h / 2); });
    [[at.badge, 1.7], [at.stack, 1.5], [at.bottle, 1.5]].forEach(([b, k], i) => { const { x, y, w, h } = b as typeof at.badge; halos[i].position.set(x, y, -4); halos[i].scale.set(w * (k as number), h * (k as number), 1); });
  };
  const resize = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const ratio = Math.min(devicePixelRatio, phone ? 1.5 : 1.75);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    tall = (h * ratio) / (2 * Math.tan((FOV * Math.PI) / 360));
    snow.material.uniforms.tall.value = bubbles.material.uniforms.tall.value = shared.tall.value = tall;
    if (w === width && section.offsetHeight === height) return;
    [width, height] = [w, section.offsetHeight];
    lay();
  };

  let kick = () => undefined as void; // draws one frame when nothing moves
  const off = new AbortController();
  const on = (el: EventTarget, type: string, f: (e: never) => void, passive = true) => el.addEventListener(type, f as EventListener, { signal: off.signal, passive });

  // ---- The badge: a pendulum that can be dragged, and a card that turns round its strap
  let [angle, speed, turned, turning, side] = [0.5, 0, 0, 0, 0];
  let held: { x: number; y: number; moved: boolean; from: number } | null = null;
  let dragged = false;
  on(badgeBox, 'pointerdown', (e: PointerEvent) => { held = { x: e.clientX, y: e.clientY, moved: false, from: turned }; dragged = false; });
  on(window, 'pointermove', (e: PointerEvent) => {
    if (!held || still) return;
    const dx = e.clientX - held.x;
    if (Math.abs(dx) > 6) dragged = held.moved = true;
    if (!held.moved) return;
    speed = (clamp(dx / 800, -0.24, 0.24) - angle) * 9;
    turned = held.from + dx * 0.0085;
    turning = 0;
  });
  const drop = () => { if (held?.moved) side = Math.round(turned / Math.PI); held = null; };
  on(window, 'pointerup', drop);
  on(window, 'pointercancel', drop);
  on(badgeBox, 'click', () => { if (dragged) { dragged = false; return; } side += 1; speed += 1.1; kick(); });

  // ---- The ball
  const RADIUS = 0.62;
  const b = { y: 4.5, v: 0, x: 0, vx: 0, spin: 0, row: 0, seen: false };
  /** Just hard enough to stay under the text above it. */
  const up = () => Math.sqrt(26 * Math.max(0.4, at.ball.h - 2 * RADIUS - 0.25));
  const tell = () => ballBox.dispatchEvent(new CustomEvent('kicks', { detail: b.row }));
  on(ballBox, 'pointerdown', () => { if (still) return; b.v = up(); b.vx = (random() - 0.5) * 2.4; b.spin = -b.vx * 3 - 5; b.row += 1; tell(); });
  on(ballBox, 'keydown', (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { if (e.repeat || still) return; b.v = up(); b.spin = -6; b.row += 1; tell(); } });

  // ---- The letter
  let sent = -1; // seconds since it was sent
  on(bottleBox, 'letter', (e: CustomEvent<string>) => { if (sent < 0) bottle.write(e.detail); kick(); });
  on(bottleBox, 'sent', () => { if (still) { bottle.write(''); kick(); } else sent = 0; });

  const [aim, eye] = [new THREE.Vector2(), new THREE.Vector2()];
  if (!still) on(window, 'pointermove', (e: PointerEvent) => { if (e.pointerType !== 'touch') aim.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); });

  const v = new THREE.Vector3();
  let [day, middle, landed, before] = [-1, 0, 0, NaN];
  const out = shelves.map(() => 0); // how far each book is pulled out
  const near = (y: number, h: number, high: number) => Math.abs(y - middle) < (h + high) / 2 + 2;
  const draw = (dt: number) => {
    const goal = document.documentElement.classList.contains('dark') ? 0 : 1;
    day = still || day < 0 ? goal : lerp(day, goal, 1 - Math.exp(-dt * 4));
    const time = (shared.time.value += dt);
    const move = still ? 0 : 1;
    const soft = (k: number) => (still ? 1 : 1 - Math.exp(-dt * k));
    eye.lerp(aim, soft(4));
    const high = canvas.clientHeight / PX;
    middle = (section.getBoundingClientRect().top - canvas.getBoundingClientRect().top) / PX - high / 2;
    const scroll = Number.isNaN(before) ? 0 : clamp(middle - before, -0.6, 0.6);
    before = middle;
    const far = high / (2 * Math.tan((FOV * Math.PI) / 360));
    camera.position.set(eye.x * 0.5, middle + eye.y * 0.35, far);
    camera.lookAt(0, middle, 0);
    snow.material.uniforms.middle.value = middle;
    shared.day.value = day;
    for (const m of [snow.material, bubbles.material, shade.material, bottle.glass]) overPage(m, day > 0.5);
    scene.environment = room(day > 0.5);
    scene.environmentIntensity = lerp(0.8, 1, day);
    sun.intensity = lerp(1.2, 2.2, day);
    sun.position.set(-4, middle + 9, 7);
    sun.target.position.set(0, middle, 0);

    /** Puts a robot somewhere and lets it look at a point, or at the visitor. */
    const stand = (h: typeof carrier, x: number, y: number, z: number, size: number, look?: THREE.Vector3) => {
      h.group.position.set(x, y, z);
      h.group.scale.setScalar(size);
      h.look.lerp(look ?? v.set((eye.x * width) / PX / 2, middle + (eye.y * high) / 2, 7), soft(5));
      h.group.lookAt(h.look);
      h.eyes.forEach((e) => e.scale.set(1, still || (time + size * 3) % 4.1 > 0.14 ? 1 : 0.1, 1));
      h.jet.color.setScalar((0.5 + 0.12 * Math.sin(time * 20) * move) * (1 - day));
    };

    // About me: the badge
    const { badge: a } = at;
    const here = near(a.y, a.h, high);
    badge.swing.visible = carrier.group.visible = halos[0].visible = here;
    if (here) {
      const size = Math.min(a.w / 3.3, a.h / 6.95);
      if (still) [angle, turned] = [0, side * Math.PI];
      else {
        speed += (-angle * 9 - speed * 0.9) * dt + scroll * 1.5 * dt * 9;
        angle = clamp(angle + speed * dt, -0.9, 0.9);
        if (!held?.moved) { turning += ((side * Math.PI - turned) * 26 - turning * 5.2) * dt; turned += turning * dt; }
      }
      const y = a.y + a.h / 2 - 0.85 * size + Math.sin(time * 1.1) * 0.06 * move;
      stand(carrier, a.x + angle * 0.18, y, 0, size * 2.3);
      badge.swing.position.set(a.x + angle * 0.18, y - 0.05 * size, 0);
      badge.swing.scale.setScalar(size);
      badge.swing.rotation.set(eye.y * -0.05, 0, angle + Math.sin(time * 0.9) * 0.025 * move);
      badge.card.rotation.y = turned + (Math.sin(time * 0.7) * 0.13 + eye.x * 0.22) * move;
      badge.prints.forEach((m) => m.color.setScalar(lerp(0.9, 1, day)));
    }

    // The ball
    const { ball: c } = at;
    ball.visible = shade.visible = (still || b.seen) && near(c.y, c.h, high);
    const floor = c.y - c.h / 2 + 0.12;
    if (!b.seen && !still && c.y > middle - high * 0.42) { b.seen = true; b.x = 0; }
    if (still) b.y = 0;
    else if (b.seen) {
      b.v -= 13 * dt;
      b.y += b.v * dt;
      b.vx += (-b.x * 5 - b.vx * 1.2) * dt;
      b.x += b.vx * dt;
      if (b.y < 0) { b.y = 0; if (b.v < -1.1) { b.v *= -0.62; b.spin *= 0.7; } else { b.v = 0; b.spin = -b.vx * 1.6; } if (b.row) { b.row = 0; tell(); } }
    }
    if (ball.visible) {
      ball.scale.setScalar(RADIUS);
      ball.position.set(c.x + b.x, floor + RADIUS + b.y, 0);
      ball.rotation.x += b.spin * dt * 0.7 * move;
      ball.rotation.z += -b.vx * dt * 1.6 * move;
      if (still) ball.rotation.set(0.4, 0.5, 0);
      shade.position.set(c.x + b.x, floor, -0.1);
      shade.material.uniforms.seen.value = clamp(1 - b.y / 3.2, 0, 1);
    }

    // Education: the books fall into place, the first course at the bottom
    const { stack: s, shelves: all } = at;
    const shown = near(s.y, s.h + 4, high);
    if (all[0].y > middle - high * 0.4) landed = still ? 3 : Math.min(3, landed + dt);
    const over = stack.dataset.out;
    books.forEach((book, i) => {
      const order = 5 - i;
      const t = clamp((landed - order * 0.16) / 0.42, 0, 1);
      const fall = (1 - t * t) * 7;
      const hop = Math.max(0, Math.sin(clamp((landed - order * 0.16 - 0.42) / 0.26, 0, 1) * Math.PI)) * 0.09;
      out[i] = lerp(out[i], over === String(i) ? 1 : 0, soft(9));
      book.visible = shown && t > 0;
      const tilt = [0.05, -0.075, 0.035, -0.05, 0.085, -0.03][i];
      book.position.set(all[i].x + [0.05, -0.1, 0, 0.12, -0.06, 0.03][i], all[i].y - all[i].h / 2 + fall + hop, -0.35 + out[i] * 1.5);
      // Seen from far below, a deep book would show nothing but its underside
      book.scale.z = 1 - 0.9 * THREE.MathUtils.smoothstep(all[i].y - middle, high * 0.28, high * 0.5) * +(i === 5);
      book.rotation.set(0, tilt * (1 - out[i]) - out[i] * 0.1 + eye.x * 0.02, 0);
    });
    graduate.group.visible = halos[1].visible = shown && landed > 1.2;
    if (graduate.group.visible) {
      const size = Math.min(width < 1024 ? 2.4 : 3.4, s.w * 0.62);
      const down = ease(landed, 1.25, 2);
      const cheer = Math.max(0, Math.sin(clamp((landed - 2.05) / 0.5, 0, 1) * Math.PI)) * 0.4;
      stand(graduate, all[0].x, all[0].y + all[0].h / 2 + 0.23 * size + (1 - down) * 6 + cheer + (0.05 + Math.sin(time * 1.3) * 0.035) * move, -0.1, size);
      cap.tassel.rotation.y = Math.sin(time * 1.6) * 0.12 * move;
      cap.group.rotation.z = -0.09 + (cheer - (1 - down) * 0.3) * 0.5;
    }

    // Contact: the letter in the bottle
    const { bottle: q } = at;
    const close = near(q.y, q.h, high);
    bottle.group.visible = postman.group.visible = halos[2].visible = close;
    if (sent >= 0) { sent += dt; if (sent > 4.6) sent = -1; else if (sent > 3 && !bottle.letter.userData.clean) { bottle.write(''); bottle.letter.userData.clean = true; } }
    else bottle.letter.userData.clean = false;
    bubbles.visible = close && sent > 0.5 && sent < 3;
    if (close) {
      const size = Math.min(q.h / 6.6, q.w / 4.5);
      const x = q.x - 0.3 * size;
      const shut = sent < 0 ? 0 : sent < 3 ? ease(sent, 0.05, 0.4) : 1 - ease(sent, 4, 4.6);
      const gone = sent < 0 ? 0 : sent < 3 ? (Math.max(0, sent - 0.6) / 1.3) ** 2 * 9 : -(1 - ease(sent, 3, 4.3)) * 9;
      const y = q.y - 0.35 * size + Math.sin(time * 0.8) * 0.09 * move;
      const lean = (-0.2 + Math.sin(time * 0.6) * 0.045 * move) * (1 - ease(sent, 0.3, 0.9) * +(sent < 3));
      bottle.group.position.set(x, y + gone, 0);
      bottle.group.scale.setScalar(size);
      bottle.group.rotation.set(0.06 - eye.y * 0.05, eye.x * 0.25, lean);
      bottle.cork.position.set(lerp(0.36, 0, shut), lerp(3.32, 2.62, shut), 0);
      bottle.cork.rotation.z = lerp(-0.5, 0, shut);
      bubbles.position.set(x, y - 1.5, 0.3);
      bubbles.material.uniforms.k.value = clamp((sent - 0.5) / 2.4, 0, 1);
      const writing = bottleBox.parentElement!.querySelector('form')!.contains(document.activeElement);
      const wave = sent > 0.4 && sent < 3 ? Math.abs(Math.sin(sent * 7)) * 0.22 : 0;
      stand(postman, x + 1.52 * size, y + 1.75 * size + wave + Math.sin(time * 1.25) * 0.07 * move, 0.5, size * 2.1, sent > 0.6 && sent < 3 ? v.set(q.x, y + 7, 2) : writing ? v.set(q.x - 0.4, y - 0.6, 2.6) : undefined);
    }
    ear.value.set((eye.x * width) / PX / 2, middle + (eye.y * high) / 2);
    for (const d of depths) {
      d.strength.value = 1 - day;
      d.group.visible = day < 0.99 && middle - high / 2 < d.span.x + 1 && middle + high / 2 > d.span.y - 1;
    }
    if (jellies.group.visible) jellies.swim(time, width / PX);
    renderer.render(scene, camera);
  };

  resize();
  // Prepared in the background, so scrolling never freezes: see createCable
  const nudge = setInterval(() => renderer.getContext().flush(), 60);
  await Promise.race([renderer.compileAsync(scene, camera), new Promise((done) => setTimeout(done, 4000))]);
  clearInterval(nudge);
  const stop = live(section, still, resize, draw, true);
  if (still) kick = () => draw(0.016);
  section.dataset.ready = '';

  return () => {
    stop();
    off.abort();
    delete section.dataset.ready;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const k = m.material as THREE.MeshPhysicalMaterial | undefined;
      k?.map?.dispose();
      k?.alphaMap?.dispose();
      k?.dispose();
    });
    Object.values(rooms).forEach((t) => t.dispose());
    renderer.dispose();
  };
}

