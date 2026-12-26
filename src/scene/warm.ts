import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Lets the page breathe between two pieces of work. Not in a worker: the page does not wait for it, and on a busy computer every turn costs up to 0.2 s. */
export const pause = async () => { if (typeof document !== 'undefined') await new Promise((done) => setTimeout(done)); };

/**
 * Draws one object of every material, then every effect, one per turn, so the graphics card can prepare them while the page stays smooth.
 * (compileAsync is not enough: browsers do the slow half of the work at the first draw.)
 */
export async function warm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget, effects: THREE.Material[]) {
  const seen = new Set<string>();
  const undo: (() => void)[] = [];
  const queue: THREE.Object3D[] = [];
  scene.traverse((o) => {
    const { visible, frustumCulled } = o;
    const mask = o.layers.mask;
    undo.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; o.layers.mask = mask; });
    o.visible = true;
    const mesh = o as THREE.Mesh;
    if (!mesh.material) return;
    o.frustumCulled = false;
    o.layers.set(1); // the camera sees layer 0
    const key = [[mesh.material].flat().map((m) => m.uuid), (o as THREE.InstancedMesh).isInstancedMesh, o.castShadow, o.receiveShadow, Object.keys(mesh.geometry?.attributes ?? {})].join();
    if (!seen.has(key)) { seen.add(key); queue.push(o); }
  });
  renderer.setRenderTarget(target); // the programs depend on it: without this most of them are made twice
  await renderer.compileAsync(scene, camera);
  const gl = renderer.getContext();
  for (const o of queue) {
    o.layers.set(0);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    gl.finish();
    o.layers.set(1);
    await pause();
  }
  undo.forEach((f) => f());
  const spare = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  for (const m of effects) {
    renderer.setRenderTarget(spare);
    new FullScreenQuad(m).render(renderer);
    gl.finish();
    await pause();
  }
  spare.dispose();
  renderer.setRenderTarget(null);
}
