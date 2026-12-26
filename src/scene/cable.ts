import * as THREE from 'three';
import { seeded } from './board';
import { live } from './live';
import { glowTexture, LIGHT, overPage, studio } from './studio';

// The cable behind Experience: glass fibres that carry light up from the deep, through one metal repeater per job.
// 100 screen pixels are one unit, and whatever stands at depth 0 lines up with the page.

const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const PX = 100;
export const FOV = 30;
const END = 2.24; // from the middle of a repeater to where the cable leaves it
export const FIBRES = ['#1f9df0', '#22d3c5', '#ffab4a', '#7a6bff', '#ff6f86'];
const UP = new THREE.Vector3(0, 1, 0);

/** Light added to the page behind the canvas instead of covering it. */
export const screenColour = (c: string) => new THREE.Color(c).convertLinearToSRGB();

export const TUBE = `
  varying vec2 vUv; varying vec3 vN, vView; varying float vY;
  void main(){
    vUv = uv; vN = normalize(normalMatrix * normal);
    vec4 w = modelMatrix * vec4(position, 1.); vY = w.y;
    vec4 v = viewMatrix * w; vView = normalize(-v.xyz);
    gl_Position = projectionMatrix * v;
  }`;

export type Uniforms = Record<string, THREE.IUniform>;

export const fibre = (shared: Uniforms, colour: string, phase: number, dim = 1) => new THREE.ShaderMaterial({
  uniforms: { ...shared, colour: { value: screenColour(colour) }, phase: { value: phase }, dim: { value: dim }, runs: { value: 1 } },
  vertexShader: TUBE,
  fragmentShader: `
    uniform float time, front, phase, dim, runs; uniform vec3 colour, deep; varying vec2 vUv; varying vec3 vN, vView; varying float vY;
    void main(){
      float lit = smoothstep(front - .5, front + .5, vY);
      float face = max(dot(normalize(vN), vView), 0.);
      float comet = pow(1. - fract(vUv.x * runs + time * .16 + phase), 9.);
      vec3 c = colour * (.2 + .5 * lit) * (.35 + .65 * face) + (colour + .35) * comet * (.3 + lit) * face;
      gl_FragColor = vec4(mix(deep, c, dim), 1.);
    }`,
});

export const jacket = (shared: Uniforms) => new THREE.ShaderMaterial({
  uniforms: shared, ...LIGHT, vertexShader: TUBE,
  fragmentShader: `
    uniform float front, day; varying vec3 vN, vView; varying float vY;
    void main(){
      vec3 n = normalize(vN);
      float rim = pow(1. - max(dot(n, vView), 0.), 2.2);
      float shine = pow(max(dot(n, normalize(vec3(-.45, .75, .6))), 0.), 40.);
      vec4 dark = vec4(vec3(.42, .74, .98) * rim * (.45 + .3 * smoothstep(front - .5, front + .5, vY)) + shine * .75, 0.);
      float ink = rim * .6;
      gl_FragColor = mix(dark, vec4(vec3(.16, .42, .66) * ink + shine * .8, min(ink + shine * .8, 1.)), day);
    }`,
});

/** The cable itself along a path: five fibres twisted round each other in a clear sheath. */
export function strands(curve: THREE.Curve<THREE.Vector3>, inside: THREE.ShaderMaterial[], skin: THREE.Material, put: (g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh) {
  const long = curve.getLength();
  const steps = Math.ceil(long / 0.1);
  const { normals, binormals } = curve.computeFrenetFrames(steps);
  const points = curve.getSpacedPoints(steps);
  inside.forEach((m, k) => {
    const strand = points.map((p, i) => {
      const a = (k / FIBRES.length) * Math.PI * 2 + (i / steps) * long * 2.6;
      return p.clone().addScaledVector(normals[i], Math.cos(a) * 0.072).addScaledVector(binormals[i], Math.sin(a) * 0.072);
    });
    m.uniforms.runs.value = long / 9;
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strand), steps * 2, 0.034, 6), m);
  });
  put(new THREE.TubeGeometry(curve, steps, 0.135, 14), skin).renderOrder = 1;
  return long;
}

/** Glowing specks that sink slowly. They wrap around the camera, so a few are enough for a whole section. */
export function makeSnow(shared: Uniforms, specks: number, random: () => number) {
  const dust = new THREE.BufferGeometry();
  dust.setAttribute('position', new THREE.BufferAttribute(new Float32Array(specks * 3).map((_, i) => (i % 3 === 2 ? random() * 15 - 11 : random() * 30 - 15)), 3));
  const snow = new THREE.Points(dust, new THREE.ShaderMaterial({
    uniforms: { ...shared, middle: { value: 0 }, tall: { value: 1 } }, ...LIGHT,
    vertexShader: `
      uniform float time, middle, tall; varying float vGlow;
      void main(){
        vec3 p = position; float own = fract(p.x * 7.13);
        p.x += sin(time * .3 + own * 40.) * .4;
        p.y = middle + mod(p.y - time * (.08 + own * .12) - middle, 30.) - 15.;
        vec4 v = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * v;
        gl_PointSize = (.035 + own * .05) * tall / -v.z * 2.;
        vGlow = .35 + .4 * sin(time + own * 60.);
      }`,
    fragmentShader: 'uniform float day; varying float vGlow; void main(){ float r = length(gl_PointCoord * 2. - 1.); float a = smoothstep(1., 0., r) * max(vGlow, .08); gl_FragColor = mix(vec4(vec3(.45, .8, 1.) * a, 0.), vec4(vec3(.1, .47, .78) * a, a), day); }',
  }));
  snow.frustumCulled = false;
  return snow;
}

/** Coloured fibres coiled under the glass at each end of a repeater. */
const coil = (time: THREE.IUniform, on: THREE.IUniform) => new THREE.ShaderMaterial({
  uniforms: { time, on, ...Object.fromEntries(FIBRES.map((c, i) => [`c${i}`, { value: screenColour(c) }])) },
  vertexShader: TUBE,
  fragmentShader: `
    uniform float time, on; uniform vec3 c0, c1, c2, c3, c4; varying vec2 vUv; varying vec3 vN, vView;
    void main(){
      float turn = vUv.x * 5. + vUv.y * 10.; float at = fract(turn); float k = floor(mod(turn, 5.));
      vec3 c = k < 1. ? c0 : k < 2. ? c1 : k < 3. ? c2 : k < 4. ? c3 : c4;
      float round = sin(at * 3.1416);
      float run = pow(.5 + .5 * sin(vUv.x * 6.283 - time * 3. + k * 1.7), 4.);
      gl_FragColor = vec4(c * round * (.22 + on * (.55 + run)) * (.4 + .6 * max(dot(normalize(vN), vView), 0.)) + run * on * round * .25, 1.);
    }`,
});

/** Brushed titanium with the company and the year marked in dots, the way real parts are, on both faces. */
function engraved(name: string, year: string, side: number, random: () => number) {
  const c = document.createElement('canvas');
  const [w, h] = [c.width, c.height] = [1024, 768];
  const g = c.getContext('2d')!;
  g.fillStyle = '#c3cdd5';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgb(${random() < 0.5 ? '70 86 100' : '255 255 255'} / ${random() * 0.13})`;
    g.fillRect(0, random() * h, w, 0.5 + random() * 1.6);
  }
  for (const y of [0, h - 74]) { // navy bands with a light edge
    g.fillStyle = '#0b3f6d';
    g.fillRect(0, y, w, 74);
    g.fillStyle = '#1699E5';
    g.fillRect(0, y ? y - 8 : 74, w, 8);
  }
  g.fillStyle = '#06182c';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const x of [w / 4, (w * 3) / 4]) {
    g.save();
    g.translate(x, h / 2);
    g.rotate((-side * Math.PI) / 2);
    let size = 190;
    g.font = `900 ${size}px "Doto Variable", monospace`;
    size *= Math.min(1, (h - 200) / g.measureText(name).width);
    g.font = `900 ${size}px "Doto Variable", monospace`;
    g.fillText(name, 0, -34);
    g.fillText(name, 1.5, -34); // struck twice: deeper dots
    g.font = '900 88px "Doto Variable", monospace';
    g.fillText(year, 0, 88);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** The shapes every repeater shares, standing upright around the middle. */
function shapes() {
  const boot: THREE.Vector2[] = [];
  for (let i = 0; i <= 48; i++) { // ribbed rubber that keeps the cable from bending too sharply
    const t = i / 48;
    boot.push(new THREE.Vector2(lerp(0.4, 0.17, t ** 0.7) + (Math.sin(t * 6 * Math.PI * 2) > 0 ? 0.035 : 0), 1.46 + t * 0.78));
  }
  const flange = [[0.3, -0.06], [0.55, -0.06], [0.58, -0.03], [0.58, 0.03], [0.55, 0.06], [0.3, 0.06]].map(([x, y]) => new THREE.Vector2(x, y));
  return {
    body: new THREE.CylinderGeometry(0.5, 0.5, 1.9, 72, 1, true).rotateY(-Math.PI / 2),
    boot: new THREE.LatheGeometry(boot, 40),
    flange: new THREE.LatheGeometry(flange, 56),
    bolt: new THREE.CylinderGeometry(0.045, 0.045, 0.07, 6),
    core: new THREE.CylinderGeometry(0.34, 0.34, 0.36, 48, 1, true),
    glass: new THREE.CylinderGeometry(0.46, 0.46, 0.36, 48, 1, true),
    ring: new THREE.TorusGeometry(0.515, 0.022, 10, 72).rotateX(Math.PI / 2),
    clamp: new THREE.CylinderGeometry(0.2, 0.2, 0.2, 24),
    clampEdge: new THREE.TorusGeometry(0.2, 0.025, 8, 28).rotateX(Math.PI / 2),
  };
}

export async function createCable(canvas: HTMLCanvasElement, section: HTMLElement, still: boolean) {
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
  const sun = new THREE.DirectionalLight('#e6f6ff', 2);
  const lamp = new THREE.PointLight('#dff2ff', 40, 14); // follows the pointer
  const water = new THREE.HemisphereLight('#cfeaff', '#5fb0e8', 1.5); // light bounced around by the sea
  scene.add(sun, sun.target, lamp, water);

  const shared = { time: { value: 0 }, front: { value: 0 }, day: { value: 0 }, deep: { value: new THREE.Color() } };
  const random = seeded(19);
  const shape = shapes();
  const steel = new THREE.MeshStandardMaterial({ color: '#8d99a4', metalness: 0.95, roughness: 0.28 });
  const rubber = new THREE.MeshPhysicalMaterial({ color: '#0a1a2b', roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.35 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.16, depthWrite: false });
  const halo = glowTexture('#7fd0ff', '#0d4f86', '#000');

  const repeaters = [...section.querySelectorAll<HTMLElement>('[data-node]')].map((box, i) => {
    const on = { value: 0 };
    const group = new THREE.Group();
    const barrel = new THREE.Group(); // this part turns
    const led = new THREE.MeshBasicMaterial({ toneMapped: false });
    const fibres = coil(shared.time, on);
    const etched = new THREE.MeshStandardMaterial({ metalness: 0.93, roughness: 0.33 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => { const mesh = new THREE.Mesh(g, m); mesh.position.y = y; barrel.add(mesh); return mesh; };
    add(shape.body, etched);
    for (const end of [-1, 1]) {
      add(shape.flange, steel, end * 0.99);
      add(shape.flange, steel, end * 1.43);
      add(shape.core, fibres, end * 1.21);
      add(shape.glass, glass, end * 1.21).renderOrder = 2;
      add(shape.ring, led, end * 0.9);
      add(shape.boot, rubber).rotation.x = end > 0 ? 0 : Math.PI;
      const bolts = new THREE.InstancedMesh(shape.bolt, steel, 10);
      for (let b = 0; b < 10; b++) bolts.setMatrixAt(b, new THREE.Matrix4().makeTranslation(Math.sin(b * 0.628) * 0.49, end * 1.51, Math.cos(b * 0.628) * 0.49));
      barrel.add(bolts);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, ...LIGHT, toneMapped: false }));
    glow.position.z = -1.2; // behind the metal, so it lights the water and not the engraving
    glow.scale.setScalar(8);
    group.add(barrel, glow);
    scene.add(group);
    return { box, row: box.parentElement!, first: !i, group, barrel, on, led, etched, glow, side: 0, tilt: 0 };
  });

  const snow = makeSnow(shared, phone ? 160 : 420, random);
  scene.add(snow);

  const inside = FIBRES.map((c, i) => fibre(shared, c, i * 0.37));
  const far = [0, 1, 2, 3].map((i) => fibre(shared, FIBRES[i], i * 0.23, 0.3));
  const skin = jacket(shared);
  let laid: THREE.Mesh[] = [];
  let [width, height] = [0, 0];

  /** Lays the cable along the page: through every repeater, and clear of the text between them. */
  const lay = () => {
    laid.forEach((m) => { scene.remove(m); if (m.geometry !== shape.clamp && m.geometry !== shape.clampEdge) m.geometry.dispose(); (m as THREE.InstancedMesh).dispose?.(); });
    laid = [];
    const top = section.getBoundingClientRect().top;
    const wide = width >= 1024;
    const at = (x: number, y: number, z = 0) => new THREE.Vector3((x - width / 2) / PX, -y / PX, z);
    const path: THREE.Vector3[] = [];

    repeaters.forEach((r, i) => {
      const b = r.box.getBoundingClientRect();
      const row = r.row.getBoundingClientRect();
      const side = wide && b.left + b.width / 2 > width / 2 ? 1 : -1; // which way its upper end leans
      const size = wide ? clamp(width / 1440, 0.78, 1.15) * (r.first ? 1.36 : 1) : clamp(width / 420, 0.72, 1.1);
      r.tilt = -side * (wide ? 0.92 : 1.05);
      const middle = at(b.left + b.width / 2, b.top - top + b.height / 2);
      const along = UP.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), r.tilt);
      r.group.position.copy(middle);
      r.group.scale.setScalar(size);
      if (side !== r.side) {
        r.etched.map?.dispose();
        r.etched.map = engraved(r.box.dataset.node!, r.box.dataset.year!, side, random);
        r.etched.needsUpdate = true;
        r.side = side;
      }
      const end = (n: number) => middle.clone().addScaledVector(along, n * size);
      const [above, below] = [end(END + 0.9), end(-END - 0.9)];
      if (!i) path.push(at(side > 0 ? width + 160 : -160, b.top - top + (wide ? -60 : 16), -1));
      else {
        const before = repeaters[i - 1].row.getBoundingClientRect();
        const gap = (before.bottom + row.top) / 2 - top;
        if (wide) path.push(at(width / 2 + (path[path.length - 1].x + above.x) * PX * 0.5, gap, -1.2), new THREE.Vector3(lerp(middle.x, above.x, 0.35), above.y + 0.75, -0.7));
        else path.push(at(width - 13, before.bottom - top - 50), at(width * 0.55, gap + 6, -0.5));
      }
      path.push(above, end(END - 0.5), end(0), end(0.5 - END), below);
      if (!wide) path.push(at(width - 13, b.bottom - top + 60));
      if (i === repeaters.length - 1) path.push(at(wide ? width * 0.6 : width - 13, height - 60), at(width * 0.5, height + 200));
    });

    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
    const put = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); scene.add(mesh); laid.push(mesh); return mesh; };
    const long = strands(curve, inside, skin, put);

    // Steel clamps along the cable, except inside the repeaters
    const spots: THREE.Matrix4[] = [];
    for (let d = 0.8; d < long; d += 1.7) {
      const p = curve.getPointAt(d / long);
      if (repeaters.some((r) => r.group.position.distanceTo(p) < (END + 0.35) * r.group.scale.x)) continue;
      spots.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(UP, curve.getTangentAt(d / long)), new THREE.Vector3(1, 1, 1)));
    }
    for (const g of [shape.clamp, shape.clampEdge]) {
      const all = new THREE.InstancedMesh(g, steel, spots.length);
      spots.forEach((m, i) => all.setMatrixAt(i, m));
      scene.add(all);
      laid.push(all);
    }

    // Other lines of the network, far behind
    const bottom = -height / PX;
    far.forEach((m, k) => {
      const deep = -7 - k * 2.5;
      const reach = (width / PX / 2) * 1.5;
      const line: THREE.Vector3[] = [];
      for (let y = 6, i = k; y > bottom - 8; y -= 6.5, i++) line.push(new THREE.Vector3(Math.sin(i * 1.9 + k * 2.1) * reach, y, deep));
      m.uniforms.runs.value = -bottom / 12;
      const loose = new THREE.CatmullRomCurve3(line);
      put(new THREE.TubeGeometry(loose, Math.ceil(loose.getLength() * 4), 0.06, 6), m);
    });
  };

  const resize = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const ratio = Math.min(devicePixelRatio, 1.5);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    snow.material.uniforms.tall.value = (h * ratio) / (2 * Math.tan((FOV * Math.PI) / 360));
    if (w === width && section.offsetHeight === height) return;
    [width, height] = [w, section.offsetHeight];
    lay();
  };

  const aim = new THREE.Vector2();
  const eye = new THREE.Vector2();
  const move = (e: PointerEvent) => { if (e.pointerType !== 'touch') aim.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); };

  const [night, sunlit] = [new THREE.Color(0.004, 0.05, 0.14), new THREE.Color(0.9, 0.94, 0.965)];
  let day = -1;
  const draw = (dt: number) => {
    const goal = document.documentElement.classList.contains('dark') ? 0 : 1;
    day = still || day < 0 ? goal : lerp(day, goal, 1 - Math.exp(-dt * 4));
    const time = (shared.time.value += dt);
    if (!still) eye.lerp(aim, 1 - Math.exp(-dt * 4));

    const tall = canvas.clientHeight / PX;
    const middle = (section.getBoundingClientRect().top - canvas.getBoundingClientRect().top) / PX - tall / 2;
    const away = tall / (2 * Math.tan((FOV * Math.PI) / 360));
    camera.position.set(eye.x * 0.9, middle + eye.y * 0.6, away);
    camera.lookAt(0, middle, 0);
    snow.material.uniforms.middle.value = middle;
    shared.front.value = middle - tall * 0.24; // the light has come up to here
    shared.deep.value.lerpColors(night, sunlit, day);
    shared.day.value = day;
    for (const m of [skin, snow.material]) overPage(m, day > 0.5);
    scene.environment = room(day > 0.5);
    scene.environmentIntensity = lerp(0.75, 1, day);
    sun.intensity = lerp(1.1, 2.4, day);
    sun.position.set(-4, middle + 9, 6);
    sun.target.position.set(0, middle, 0);
    lamp.position.set((eye.x * width) / PX / 2, middle + (eye.y * tall) / 2, 3.2);

    for (const r of repeaters) {
      const place = (r.group.position.y - middle) / tall; // 0 in the middle of the screen, 0.5 at the top
      const lit = smoothstep(place, -0.34, -0.14);
      r.on.value = still ? lit : lerp(r.on.value, lit, 1 - Math.exp(-dt * 5));
      const on = r.on.value;
      r.group.visible = Math.abs(place) < 0.9;
      r.group.rotation.z = r.tilt;
      r.barrel.rotation.y = clamp(place * 1.7, -0.9, 0.9) + (still ? 0 : eye.x * 0.35 + Math.sin(time * 0.5 + r.group.position.y) * 0.1);
      r.led.color.setRGB(0.04 + on * 0.35, 0.12 + on * 0.78, 0.2 + on * 1.1);
      r.glow.material.opacity = 1;
      r.glow.material.color.setScalar(on * 0.42 * (1 - day) * (still ? 1 : 0.92 + Math.sin(time * 1.7) * 0.08));
    }
    renderer.render(scene, camera);
  };

  resize();
  // The materials are prepared in the background, so scrolling never freezes. A browser may only report that they
  // are ready while the context is in use, so it gets a nudge, and after four seconds the drawing starts anyway.
  const nudge = setInterval(() => renderer.getContext().flush(), 60);
  await Promise.race([renderer.compileAsync(scene, camera), new Promise((done) => setTimeout(done, 4000))]);
  clearInterval(nudge);
  const stop = live(section, still, resize, draw, true);
  if (!still) addEventListener('pointermove', move, { passive: true });

  return () => {
    stop();
    removeEventListener('pointermove', move);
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
