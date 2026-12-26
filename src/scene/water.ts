import * as THREE from 'three';

// Dark mode: the whole board lies under moonlit water. Light mode: a bright, almost white room.
const c = (hex: string) => new THREE.Color(hex);
/** Each value as [moon, sun]. Values over 1 because film never quite reaches white. */
const LOOK = {
  fog: [c('#021a3c'), new THREE.Color(1.75, 1.98, 2.15)],
  surface: [c('#0d4f80'), new THREE.Color(2.7, 2.85, 2.95)],
  light: [c('#a9cdf2'), c('#fff8ec')],
  floor: [c('#010d28'), c('#8fa9bd')],
};

/** Net of light that sunlight draws on a sea floor. Baked once, tiles. */
function causticTexture() {
  const n = 256;
  const data = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [px, py] = [(i / n) * Math.PI * 2 - 250, (j / n) * Math.PI * 2 - 250];
    let [x, y, sum] = [px, py, 1];
    for (let k = 1; k <= 5; k++) {
      const t = 23 * (1 - 3.5 / k);
      [x, y] = [px + Math.cos(t - x) + Math.sin(t + y), py + Math.sin(t - y) + Math.cos(t + x)];
      sum += 1 / Math.hypot((px * 0.005) / Math.sin(x + t), (py * 0.005) / Math.cos(y + t));
    }
    data[j * n + i] = Math.min(255, Math.abs(1.17 - (sum / 5) ** 1.4) ** 8 * 255);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function makeWater(scene: THREE.Scene, time: { value: number }, phone: boolean) {
  const caustics = { value: causticTexture() };
  const ripple = { value: 1 };
  const fog = new THREE.Fog('#000', 20, 66);
  scene.fog = fog;
  scene.background = fog.color;
  const sky = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  // Behind the scene and to the left: light rakes over the metal, shadows fall towards us
  const from = new THREE.Vector3(-0.62, 0.74, -0.5).normalize();
  key.castShadow = true;
  key.shadow.mapSize.setScalar(phone ? 2048 : 4096);
  Object.assign(key.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 60 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 1.6;
  scene.add(key.target);
  const [right, up] = [new THREE.Vector3(0, 1, 0).cross(from).normalize(), new THREE.Vector3()];
  up.crossVectors(from, right);
  /** Keeps the shadows round the place we look at, moving in whole shadow pixels so they do not shimmer. */
  const follow = (x: number, z: number) => {
    const at = new THREE.Vector3(x, 0, z);
    const texel = 30 / key.shadow.mapSize.x;
    const [a, b] = [right, up].map((v) => Math.round(at.dot(v) / texel) * texel);
    key.target.position.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(from, at.dot(from));
    key.position.copy(key.target.position).addScaledVector(from, 30);
  };
  // Where the sun or moon is, seen from anywhere on the board
  const toward = new THREE.Vector3(0.12, 0.42, -1).normalize();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { fog: { value: fog.color }, surface: { value: new THREE.Color() }, light: { value: new THREE.Color() }, toward: { value: toward }, time, caustics },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 fog, surface, light, toward; uniform float time; uniform sampler2D caustics; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float near = max(dot(d, toward), 0.);
        vec3 col = mix(fog, surface, smoothstep(.0, .5, d.y) * .8 + pow(near, 9.) * smoothstep(-.05, .2, d.y) * .5);
        // The rippling surface overhead
        vec2 q = d.xz / max(d.y, .06) * .16;
        float net = min(texture2D(caustics, q + time * .008).r, texture2D(caustics, q * 1.31 - time * .006).r);
        col += light * net * smoothstep(.1, .4, d.y) * .5 + light * pow(near, 60.) * .35;
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  dome.renderOrder = -2;
  dome.frustumCulled = false;
  scene.add(sky, key, dome);

  /** Lets the net of light play over everything solid. Call once, when the scene is complete. */
  const soak = () => {
    const done = new Set<THREE.Material>();
    scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material;
      for (const m of mat ? [mat].flat() : []) {
        if (!(m instanceof THREE.MeshStandardMaterial) || done.has(m)) continue;
        done.add(m);
        const key = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.userData.kind ?? m.uuid : 'soaked'; // materials with their own shader changes share nothing, unless they are of one kind
        const before = m.onBeforeCompile;
        m.customProgramCacheKey = () => key;
        m.onBeforeCompile = (s, r) => {
          before.call(m, s, r);
          Object.assign(s.uniforms, { caustics, ripple, waterTime: time });
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D caustics; uniform float ripple, waterTime;')
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
              mat3 toWorld = transpose(mat3(viewMatrix));
              vec3 wet = cameraPosition - toWorld * vViewPosition;
              vec2 net = (wet.xz + wet.y * .45) * .105;
              float ray = min(texture2D(caustics, net + waterTime * vec2(.011, .008)).r, texture2D(caustics, net * 1.27 - waterTime * vec2(.009, .012)).r);
              float focused = 1. + ripple * (ray * 9. - .28); // bends the sunlight itself, so shade stays shade
              reflectedLight.directDiffuse *= focused; reflectedLight.directSpecular *= focused;
              vec3 sunlight = reflectedLight.directDiffuse; // white armour must not burn out under a ripple
              reflectedLight.directDiffuse = sunlight / (1. + max(max(sunlight.r, max(sunlight.g, sunlight.b)) - 1.1, 0.) * .6);
              // Gold and copper stay warm in blue water
              vec3 own = material.specularColorBlended; vec3 grey = vec3(.3333);
              float warm = clamp((own.r - own.b) * 2.2, 0., .85);
              vec3 pure = mix(own / max(dot(own, grey), .001), vec3(1.), .28);
              reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, pure * dot(reflectedLight.indirectSpecular, grey), warm);
              reflectedLight.directSpecular = mix(reflectedLight.directSpecular, pure * dot(reflectedLight.directSpecular, grey), warm);
              // Highlights roll off as on film instead of burning out
              vec3 hot = reflectedLight.directSpecular;
              reflectedLight.directSpecular = hot / (1. + max(hot.r, max(hot.g, hot.b)) * .55);`);
        };
        m.needsUpdate = true;
      }
    });
  };

  /** day: 0 moonlight, 1 sunlight */
  const light = (day: number, renderer: THREE.WebGLRenderer, rays: { value: THREE.Color }) => {
    const mix = (to: THREE.Color, [a, b]: THREE.Color[]) => to.lerpColors(a, b, day);
    const lerp = THREE.MathUtils.lerp;
    mix(fog.color, LOOK.fog);
    mix(dome.material.uniforms.surface.value, LOOK.surface);
    mix(dome.material.uniforms.light.value, LOOK.light);
    mix(key.color, LOOK.light);
    key.intensity = lerp(2.6, 3.4, day);
    mix(sky.color, LOOK.surface);
    mix(sky.groundColor, LOOK.floor);
    sky.intensity = lerp(0.35, 0.42, day);
    ripple.value = lerp(0.7, 0.22, day);
    mix(rays.value, LOOK.light).multiplyScalar(lerp(0.13, 0.3, day));
    scene.environmentIntensity = lerp(0.6, 0.8, day);
    renderer.toneMappingExposure = lerp(1.1, 1.1, day);
  };
  return { dome, toward, light, soak, follow };
}
