import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { can3d } from '../scene/can3d';
import { useNear } from '../scene/useNear';

export type Scene = (canvas: HTMLCanvasElement, section: HTMLElement, still: boolean) => (() => void) | Promise<() => void>;

/** A 3D scene that stays behind its section. It loads when the section gets close; until then the plain water shows. */
export const Backdrop = ({ load }: { load: () => Promise<Scene> }) => {
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);
  const still = !!useReducedMotion();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!near || !can3d()) return;
    // A new canvas every time: the graphics memory of the old one only comes back when its context is given up
    const canvas = Object.assign(document.createElement('canvas'), { className: 'h-full w-full' });
    box.current!.replaceChildren(canvas);
    let dead = false;
    let dispose: (() => void) | undefined;
    const free = (stop?: () => void) => { stop?.(); canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); };
    // Not at once: a menu link flies past several sections on its way
    const wait = setTimeout(() => load()
      .then((create) => (dead ? undefined : create(canvas, box.current!.closest<HTMLElement>('[data-scene], section')!, still)))
      .then((stop) => { if (dead) free(stop); else { dispose = stop; setReady(true); } })
      .catch((e) => { console.warn('3D background unavailable, showing plain water.', e); }), 300);
    return () => { clearTimeout(wait); dead = true; setReady(false); if (dispose) free(dispose); };
  }, [load, near, still]);
  return (
    <div aria-hidden="true" className="pointer-events-none sticky top-0 -mb-[100lvh] h-lvh">
      <div ref={box} className={`h-full w-full transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  );
};
