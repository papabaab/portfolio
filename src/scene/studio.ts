import * as THREE from 'three';

/** 0 at night, 1 by day, for the shaders of the main scene. */
export const day = { value: 0 };
/** At night these things are light, added to the dark. By day the room is white, so they are blue ink on it: the shader gives (colour x strength, strength x day). */
export const INK = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
/**
 * The same for a see-through canvas over the page. At night bright things that overlap do not burn out.
 * Every light is as solid as it is bright: on a wide-colour (P3, HDR) screen Chrome throws away light that has no alpha.
 */
export const LIGHT = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  onBeforeCompile: (s: { fragmentShader: string }) => {
    const end = s.fragmentShader.lastIndexOf('}');
    s.fragmentShader = `${s.fragmentShader.slice(0, end)}
      float bright = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
      #ifdef USE_MAP
        gl_FragColor.a = bright; // a glow on a black picture: the black is not there
      #else
        gl_FragColor.a = max(gl_FragColor.a, bright);
      #endif
    }`;
  },
} as const;
export const overPage = (m: THREE.Material, isDay: boolean) => { m.blendDst = isDay ? THREE.OneMinusSrcAlphaFactor : THREE.OneMinusSrcColorFactor; };

/** The main scene also runs outside the page, in a worker, where there is no document. */
export const makeCanvas = () => (typeof document === 'undefined' ? (new OffscreenCanvas(1, 1) as unknown as HTMLCanvasElement) : document.createElement('canvas'));
/** A picture file as a texture, there as well. */
export async function picture(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bits = await createImageBitmap(await res.blob());
  const c = makeCanvas();
  c.width = bits.width;
  c.height = bits.height;
  c.getContext('2d')!.drawImage(bits, 0, 0);
  bits.close();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function glowTexture(...stops: string[]) {
  const c = makeCanvas();
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach((c, i) => r.addColorStop([0, 0.45, 1][i], c));
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Reflections: a photo studio with large soft lamps, brighter in the middle, over a dark sea, or in a white room by day. On a phone at half the size: a quarter of the memory. */
export function studio(renderer: THREE.WebGLRenderer, isDay = false, phone = false) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(isDay ? '#a9bccb' : '#04101f');
  // Lamps with a clear edge: what makes a reflection read as polished metal
  const c = makeCanvas();
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 90);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(1, '#8a8a8a');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  g.filter = 'blur(1.5px)';
  g.fillStyle = fade;
  g.beginPath();
  g.roundRect(5, 5, 118, 118, 12);
  g.fill();
  const soft = new THREE.CanvasTexture(c);
  soft.colorSpace = THREE.SRGBColorSpace;
  const mist = glowTexture('#fff', '#999', '#0a0a0a');
  const panel = (color: string, power: number, x: number, y: number, z: number, w: number, h: number, map: THREE.Texture = soft) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel('#fff6ea', 11, -7, 5, -4, 6, 6);
  panel('#ffffff', 7, 0, 9, -2, 9, 5);
  panel('#eaf4ff', 6, 8, 4, 2, 4, 7);
  panel('#ffffff', 4, -7, 3, 6, 3, 7);
  panel('#1699E5', 4, 6, 2, -8, 9, 4, mist);
  panel('#0c4f86', 3, 0, 1.5, 9, 16, 4, mist);
  panel('#ffc48a', 3, 5, 6, 6, 4, 2);
  // Thin strips, for the long bright lines along each edge
  panel('#ffffff', 16, -5, 1, 7, 0.5, 9);
  panel('#dff0ff', 14, 6, 0, 6, 0.4, 9);
  panel('#ffffff', 12, 0, 7, 5, 8, 0.45);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0, 0.1, 100, { size: phone ? 256 : 512 }).texture;
  pmrem.dispose();
  return env;
}
