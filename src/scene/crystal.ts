import * as THREE from 'three';
import { day, glowTexture, INK } from './studio';

/** The two orbits, crossing like in an atom: size in ball radii, tilt and lean in degrees, seconds per turn, head start. The loading ball in index.css draws the same ones. */
const ORBIT = { r: 1.5, tilt: 74, turn: 1.6, each: [{ lean: -24, start: 0 }, { lean: 24, start: 0.5 }] };
const rad = THREE.MathUtils.degToRad;
const [WHITE, PLAIN, BLUE] = [new THREE.Color('#dff3ff').multiplyScalar(7), new THREE.Color('#fff'), new THREE.Color(0.01, 0.33, 1)];

/** The two versions of the logo as a ball. At night the white one: white glass, black letters and a black ring. By day the black one, with a white ring. Everything is worked out from the way the surface faces us, so it looks the same from anywhere, and the same as the pictures public/assets/scene/crystal*.webp. */
export const glass = (je: THREE.Texture) => new THREE.ShaderMaterial({
  uniforms: { je: { value: je }, power: { value: 1 }, day },
  vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vV = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
  fragmentShader: `
    uniform sampler2D je; uniform float power, day; varying vec3 vN, vV;
    float soft(vec2 p, vec2 half_, float blur){ vec2 d = abs(p) - half_; return smoothstep(blur, -blur, max(d.x, d.y)); }
    // The room round the ball: deep water, the surface above, two large lamps
    vec3 room(vec3 d){
      vec3 c = mix(vec3(.002, .012, .045), vec3(.02, .19, .5), smoothstep(-.45, .95, d.y));
      c += vec3(.45, .75, 1.) * smoothstep(.1, .0, abs(d.y + .02)) * .1;
      c += vec3(1., .98, .94) * 5. * soft(d.xy - vec2(-.52, .6), vec2(.17, .15), .02) * step(0., d.z);
      c += vec3(.8, .92, 1.) * 1.5 * soft(d.xy - vec2(.72, .1), vec2(.05, .34), .025);
      return c;
    }
    void main(){
      vec3 toUs = normalize(-vV), n = normalize(vN);
      // Turn the surface so that the way to us is straight ahead
      vec3 side = normalize(cross(vec3(0., 1., 0.), toUs)); vec3 up = cross(toUs, side);
      n = vec3(dot(n, side), dot(n, up), max(dot(n, toUs), 0.));
      vec3 look = vec3(0., 0., -1.);
      float rim = 1. - n.z;
      vec3 r = refract(look, n, 1. / 1.45);
      vec2 at = n.xy + r.xy * (n.z / -r.z); // where the ray meets the lettering, in the middle of the ball
      float ink = texture2D(je, at / 1.32 + .5).r * step(length(at), .92); // the letters
      vec3 back = n + r * (-2. * dot(n, r));
      vec3 c;
      for (int i = 0; i < 3; i++) c[i] = room(refract(r, -back, 1.4 + .035 * float(i)))[i] ; // each colour bends its own way
      float white = pow(rim, 2.);
      c = c * (1. - .5 * white) + vec3(.84, .93, 1.) * white * 1.05; // frosted white towards the edge
      c += vec3(.9, .97, 1.) * smoothstep(.34, .0, abs(length(n.xy - vec2(.16, -.2)) - .74)) * smoothstep(.1, -.75, n.y - n.x * .35) * .5; // light gathered at the foot
      // White inside: a cloud of milk, lit from above on the left, in a shell of clear glass
      float lit = dot(n, normalize(vec3(-.45, .7, .55)));
      vec3 milk = mix(vec3(.42, .56, .74), vec3(2.2, 2.24, 2.26), smoothstep(-.8, .6, lit));
      float shell = length(n.xy);
      c = mix(c, milk, .93 * smoothstep(1.02, .8, shell));
      c *= pow(1. - max(ink * power, smoothstep(.91, .935, shell)), 2.6) * .998 + .002; // the curve keeps the edges of black on white smooth
      vec3 mirror = room(reflect(look, n));
      c += mirror * mix(.035, .13, pow(rim, 3.));
      c = mix(c, vec3(.5, .72, .95), smoothstep(.975, .995, shell) * (.35 + .65 * smoothstep(-.9, .5, dot(n.xy, vec2(-.5, .85))))); // moonlight on the very edge keeps the black ring off the dark water
      // By day: black glass, white letters, and the white ring as the bright edge of the glass
      float grey = dot(mirror, vec3(.33));
      vec3 b = vec3(.0015) + vec3(.045, .05, .056) * smoothstep(.5, .95, shell) * smoothstep(.3, -.9, dot(n.xy, vec2(-.5, .85))); // light gathered at the foot
      b += grey * mix(.09, .5, pow(rim, 3.));
      b = mix(b, vec3(1.9), smoothstep(.93, .965, shell) * (.55 + .45 * smoothstep(-.9, .5, dot(n.xy, vec2(-.5, .85)))));
      b = mix(b, vec3(.16, .2, .25), smoothstep(.98, 1., shell));
      b += vec3(2.6) * ink * mix(.6, 1., power);
      c = mix(c, b, day);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** The crystal ball that the robot folds into, with its two electrons. Radius 1. */
export function makeCrystal(je: THREE.Texture) {
  const group = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), glass(je));
  ball.castShadow = true;
  // Solid, but drawn after the drifting light, which would otherwise eat into the letters
  ball.material.transparent = true;
  ball.renderOrder = 5;
  const orbit = new THREE.Group(); // always seen from the same side
  const halo = glowTexture('rgba(190,232,255,.95)', 'rgba(40,150,240,.28)', 'rgba(20,110,220,0)');
  const electrons = ORBIT.each.map(({ lean, start }) => {
    const plane = new THREE.Group();
    plane.rotation.set(rad(-ORBIT.tilt), 0, 0);
    // The path, bright where the electron has just been
    const trail = new THREE.Mesh(new THREE.TorusGeometry(ORBIT.r, 0.011, 8, 160), new THREE.ShaderMaterial({
      ...INK,
      uniforms: { day, head: { value: 0 }, seen: { value: 1 } },
      vertexShader: 'varying float vA; void main(){ vA = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float head, seen, day; varying float vA; void main(){ float behind = fract(head - vA); float a = (.16 + 2.4 * pow(1. - behind, 3.5)) * seen; gl_FragColor = vec4(mix(mix(vec3(.2, .62, 1.), vec3(1.), pow(1. - behind, 9.)) * a, vec3(.01, .3, .85) * min(a + .1, 1.), day), min(a + .1, 1.) * day); }',
    }));
    const electron = new THREE.Group();
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(0.62);
    const spark = new THREE.MeshBasicMaterial();
    electron.add(new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), spark), glow);
    plane.add(trail, electron);
    const leaning = new THREE.Group();
    leaning.rotation.z = rad(-lean);
    leaning.add(plane);
    orbit.add(leaning);
    return { electron, path: trail.material.uniforms, start, spark, glow: glow.material };
  });
  orbit.traverse((o) => { if (!(o instanceof THREE.Group)) o.renderOrder = 6; }); // a group with an order of its own would leave the queue
  group.add(ball, orbit);

  /** t in seconds since the page opened, so the electrons carry on where the loading ones were. seen: how much of the orbit is there. */
  const update = (t: number, camera: THREE.Camera, seen: number) => {
    orbit.visible = seen > 0;
    orbit.quaternion.copy(camera.quaternion);
    orbit.scale.setScalar(0.72 + 0.28 * seen);
    for (const { electron, path, start, spark, glow } of electrons) {
      spark.color.lerpColors(WHITE, BLUE, day.value);
      glow.blending = day.value > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
      glow.color.lerpColors(PLAIN, BLUE, day.value);
      const turn = (t / ORBIT.turn + start) % 1;
      path.head.value = turn;
      path.seen.value = seen;
      electron.position.set(Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2), 0).multiplyScalar(ORBIT.r);
      electron.scale.setScalar(Math.max(seen, 0.001));
    }
    ball.material.uniforms.power.value = 0.25 + 0.75 * seen;
  };
  return { group, update };
}
