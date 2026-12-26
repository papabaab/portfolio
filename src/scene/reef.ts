import * as THREE from 'three';
import { seeded } from './board';
import { live } from './live';
import { LIGHT, overPage } from './studio';

// The water behind Selected work: a valley of glowing sea flowers that slides past with the scroll,
// and streaks of current that curl into whirlpools behind the pointer.

const { clamp, lerp } = THREE.MathUtils;
const LENGTH = 46; // the valley repeats after this many units
const SWIRLS = 26;
const COLOURS = ['#1f9df0', '#1699e5', '#4cc3ff', '#1c7fe0', '#22d3c5', '#7a6bff', '#ffab4a', '#ff6f86', '#5ee08a'];

function makeGarden(count: number, uniforms: Record<string, THREE.IUniform>) {
  const random = seeded(41);
  const position = new Float32Array(count * 3);
  const colour = new Float32Array(count * 3);
  const kind = new Float32Array(count * 4); // petals (0 is a speck of plankton), size, turn, rhythm
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const speck = random() < 0.62;
    const x = (random() * 2 - 1) * 24;
    const ground = 0.009 * x * x + Math.sin(x * 0.7) * 0.25;
    position.set([x, speck ? ground + random() ** 2 * 7 : ground + random() * 0.55, random() * LENGTH], i * 3);
    c.set(COLOURS[Math.floor(random() * COLOURS.length)]).convertLinearToSRGB(); // added straight onto the page, so kept as screen colours
    colour.set([c.r, c.g, c.b], i * 3);
    kind.set([speck ? 0 : 5 + Math.floor(random() * 4), speck ? 0.1 + random() * 0.14 : 0.55 + random() ** 3 * 1.25, random() * 6.28, random()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('colour', new THREE.BufferAttribute(colour, 3));
  g.setAttribute('kind', new THREE.BufferAttribute(kind, 4));
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms, ...LIGHT, depthTest: false,
    vertexShader: `
      uniform float time, travel, tall, aspect; uniform vec2 pointer;
      attribute vec3 colour; attribute vec4 kind; varying vec3 vColour; varying vec4 vKind; varying float vOpen, vShine;
      void main(){
        vec3 p = position;
        p.z = -mod(p.z - travel, ${LENGTH.toFixed(1)});
        float drift = kind.x < .5 ? 1. : .16;
        p.x += sin(time * .5 + kind.w * 40. + p.z * .3) * .5 * drift;
        p.y += sin(time * .7 + kind.w * 60.) * .28 * drift;
        vec4 view = viewMatrix * vec4(p, 1.);
        float far = -view.z;
        gl_Position = projectionMatrix * view;
        // The pointer pushes them apart and wakes them up
        vec2 off = gl_Position.xy / gl_Position.w - pointer; off.x *= aspect;
        float near = exp(-dot(off, off) * 14.);
        gl_Position.xy += normalize(off + 1e-4) * vec2(1. / aspect, 1.) * near * .09 * gl_Position.w;
        vOpen = smoothstep(26., 7., far) * .8 + .2 + near * .3;
        gl_PointSize = min(kind.y * tall / far * (1. + near * .35), tall * .17);
        vShine = smoothstep(${LENGTH.toFixed(1)}, 22., far) * smoothstep(1.4, 4.5, far) * (.72 + .28 * sin(time * 1.3 + kind.w * 90.)) * (1. + near * 1.4);
        vColour = colour; vKind = kind;
      }`,
    fragmentShader: `
      uniform float glow, day; varying vec3 vColour; varying vec4 vKind; varying float vOpen, vShine;
      void main(){
        vec2 p = gl_PointCoord * 2. - 1.; float r = length(p);
        if (r > 1.) discard;
        float halo = pow(1. - r, 2.4) * .22;
        vec3 col = vColour * halo; float ink = halo * .5;
        if (vKind.x > .5) {
          float wave = abs(cos((atan(p.y, p.x) + vKind.z) * vKind.x * .5));
          float edge = mix(.16, .74, vOpen) * (.42 + .58 * pow(wave, .7));
          float petal = smoothstep(edge, edge - .12, r);
          col += vColour * petal * (.12 + .75 * pow(r / max(edge, .01), 1.5)) + vec3(1., .93, .78) * smoothstep(.15, .02, r) * .75;
          ink += petal * (.3 + .6 * pow(r / max(edge, .01), 1.5)) + smoothstep(.15, .02, r) * .5;
        } else { col += (vColour + .25) * smoothstep(.42, .0, r); ink += smoothstep(.42, .0, r) * .8; }
        ink = min(ink * vShine, 1.);
        gl_FragColor = mix(vec4(col * vShine * glow, 0.), vec4(vColour * vColour * ink, ink), day); // by day: petals of ink on paper
      }`,
  }));
  points.frustumCulled = false;
  return points;
}

/** Drifting streaks. Each one is a thin sliver, bright at the head and gone at the tail. */
function makeCurrent(count: number, uniforms: Record<string, THREE.IUniform>) {
  const random = seeded(7);
  const at = new Float32Array(count * 2).map(() => random() * 2.2 - 1.1);
  const v = new Float32Array(count * 2);
  const position = new THREE.BufferAttribute(new Float32Array(count * 9), 3).setUsage(THREE.DynamicDrawUsage);
  const light = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) light[i * 3] = light[i * 3 + 1] = 0.35 + random() ** 2 * 0.65; // both corners of the head; the tail stays dark
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', position);
  g.setAttribute('light', new THREE.BufferAttribute(light, 1));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms, ...LIGHT, depthTest: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float light; varying float vLight; void main(){ vLight = light * (1. - smoothstep(.35, .95, position.y)); gl_Position = vec4(position, 1.); }',
    fragmentShader: 'uniform float glow, day; uniform vec3 streak; varying float vLight; void main(){ float ink = max(vLight, 0.) * .7; gl_FragColor = mix(vec4(streak * vLight * glow, 0.), vec4(vec3(.1, .47, .78) * ink, ink), day); }',
  }));
  mesh.frustumCulled = false;

  const swirls = Array.from({ length: SWIRLS }, () => ({ x: 0, y: 0, spin: 0 }));
  let next = 0;
  const stir = (x: number, y: number, spin: number) => { swirls[next] = { x, y, spin }; next = (next + 1) % SWIRLS; };

  /** Moves everything on by dt seconds. x runs from -aspect to aspect, y from -1 to 1. */
  const update = (dt: number, time: number, aspect: number, tall: number) => {
    for (const s of swirls) { s.x += dt * 0.07; s.spin *= Math.exp(-dt * 0.55); }
    const p = position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      let [x, y] = [at[i * 2] * aspect, at[i * 2 + 1]];
      let vx = 0.09 + 0.03 * Math.sin(y * 5 + time * 0.2);
      let vy = 0.03 * Math.sin(x * 2.2 - time * 0.25 + y * 3);
      for (const s of swirls) {
        if (Math.abs(s.spin) < 0.004) continue;
        const [dx, dy] = [x - s.x, y - s.y];
        const pull = s.spin / (dx * dx + dy * dy + 0.012);
        vx -= dy * pull;
        vy += dx * pull;
      }
      const speed = Math.hypot(vx, vy);
      const cap = Math.min(1, 1.5 / (speed || 1));
      const ease = Math.min(1, dt * 7);
      v[i * 2] += (vx * cap - v[i * 2]) * ease;
      v[i * 2 + 1] += (vy * cap - v[i * 2 + 1]) * ease;
      const [ux, uy] = [v[i * 2], v[i * 2 + 1]];
      x += ux * dt;
      y += uy * dt;
      if (x > aspect * 1.1) { x = -aspect * 1.1; y = Math.random() * 2.2 - 1.1; }
      if (x < -aspect * 1.12) x = aspect * 1.08;
      if (Math.abs(y) > 1.15) y = -Math.sign(y) * 1.1;
      at[i * 2] = x / aspect;
      at[i * 2 + 1] = y;
      const now = Math.hypot(ux, uy) || 1;
      const long = 0.025 + now * 0.2;
      const wide = 3 / tall;
      const [nx, ny] = [(-uy / now) * wide, (ux / now) * wide];
      p.set([(x + nx) / aspect, y + ny, 0, (x - nx) / aspect, y - ny, 0, (x - (ux / now) * long) / aspect, y - (uy / now) * long, 0], i * 9);
    }
    position.needsUpdate = true;
  };
  return { mesh, update, stir };
}

export function createReef(canvas: HTMLCanvasElement, section: HTMLElement, still: boolean) {
  const phone = innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setClearColor(0, 0);
  const uniforms = {
    time: { value: 0 }, travel: { value: 0 }, tall: { value: 1 }, aspect: { value: 1 }, glow: { value: 1 }, day: { value: 0 },
    pointer: { value: new THREE.Vector2(9, 9) }, streak: { value: new THREE.Color(0.45, 0.8, 1) },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 80);
  const garden = makeGarden(phone ? 1200 : 3400, uniforms);
  const current = makeCurrent(phone ? 280 : 900, uniforms);
  scene.add(garden, current.mesh);

  const aim = new THREE.Vector2(9, 9);
  const last = new THREE.Vector2(9, 9);
  let turn = 1;
  const spot = (e: PointerEvent) => aim.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  /** Moving water sheds whirlpools that turn left, right, left, right. */
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    spot(e);
    const a = uniforms.aspect.value;
    const [dx, dy] = [(aim.x - last.x) * a, aim.y - last.y];
    const step = Math.hypot(dx, dy);
    if (step > 1) last.copy(aim); // first move, or the pointer came back from outside
    else if (step > 0.13) {
      turn = -turn;
      current.stir(aim.x * a - (dy / step) * 0.05 * turn, aim.y + (dx / step) * 0.05 * turn, turn * clamp(step * 0.6, 0.06, 0.15));
      last.copy(aim);
    }
  };
  const press = (e: PointerEvent) => {
    spot(e);
    const x = aim.x * uniforms.aspect.value;
    current.stir(x, aim.y + 0.09, -0.15);
    current.stir(x, aim.y - 0.09, 0.15);
    if (e.pointerType === 'touch') aim.set(9, 9);
  };

  const resize = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const ratio = Math.min(devicePixelRatio, phone ? 1.5 : 1.4);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    uniforms.tall.value = h * ratio;
    uniforms.aspect.value = w / h;
  };

  let day = document.documentElement.classList.contains('dark') ? 0 : 1;
  let auto = 0;
  let scrolled = 0;
  const draw = (dt: number) => {
    const time = (uniforms.time.value += dt);
    const goal = -section.getBoundingClientRect().top / innerHeight;
    scrolled = still || !scrolled ? goal : lerp(scrolled, goal, 1 - Math.exp(-dt * 7));
    uniforms.travel.value = 100 + scrolled * 7 + time * 0.35;
    day = lerp(day, document.documentElement.classList.contains('dark') ? 0 : 1, still ? 1 : 1 - Math.exp(-dt * 4));
    uniforms.day.value = day;
    overPage(garden.material, day > 0.5);
    overPage(current.mesh.material, day > 0.5);
    uniforms.pointer.value.lerp(aim, aim.x > 5 || uniforms.pointer.value.x > 5 ? 1 : 1 - Math.exp(-dt * 9));
    // Without a pointer there are still whirlpools: water passing a rock on the left
    auto += dt;
    if (auto > 1.5) { auto = 0; turn = -turn; current.stir(-uniforms.aspect.value * 0.8, -0.3 + turn * 0.12 + Math.sin(time * 0.13) * 0.4, turn * 0.07); }
    camera.position.set(Math.sin(time * 0.11 + scrolled * 0.6) * 1.6, 2.5, 0);
    camera.lookAt(Math.sin(scrolled * 0.5) * 2.4, 3.9, -14);
    current.update(dt, time, uniforms.aspect.value, canvas.clientHeight);
    renderer.render(scene, camera);
  };
  resize();
  if (still) for (let i = 0; i < 90; i++) current.update(0.05, i * 0.05, uniforms.aspect.value, canvas.clientHeight);
  const stop = live(section, still, resize, draw);
  if (!still) { addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', press, { passive: true }); }

  return () => {
    stop();
    removeEventListener('pointermove', move);
    removeEventListener('pointerdown', press);
    for (const m of [garden, current.mesh]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    renderer.dispose();
  };
}
