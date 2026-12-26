import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { can3d } from '../scene/can3d';

export type Scene = (canvas: HTMLCanvasElement, section: HTMLElement, still: boolean) => (() => void) | Promise<() => void>;

/** A 3D scene that stays behind its section. It loads when the section gets close; until then the plain water shows. */
export const Backdrop = ({ load }: { load: () => Promise<Scene> }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const near = useInView(canvas, { margin: '100% 0px', once: true });
  const still = !!useReducedMotion();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!near || !can3d()) return;
    let dead = false;
    let dispose: (() => void) | undefined;
    load()
      .then((create) => (dead ? undefined : create(canvas.current!, canvas.current!.closest<HTMLElement>('[data-scene], section')!, still)))
      .then((stop) => { if (dead) stop?.(); else { dispose = stop; setReady(true); } })
      .catch((e) => { console.warn('3D background unavailable, showing plain water.', e); });
    return () => { dead = true; dispose?.(); };
  }, [load, near, still]);
  return (
    <div aria-hidden="true" className="pointer-events-none sticky top-0 -mb-[100lvh] h-lvh">
      <canvas ref={canvas} className={`h-full w-full transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  );
};
