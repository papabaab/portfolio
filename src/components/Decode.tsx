import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

const GLYPHS = '01<>/{}[]#$%&*+=ABDEFKLMNRSTXZ';

/** Text whose letters flicker through code before settling. The real letters keep their place, so nothing shifts. */
export const Decode = ({ children, active = true, delay = 0 }: { children: string; active?: boolean; delay?: number }) => {
  const box = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();

  useEffect(() => {
    if (still || !active) return;
    const cells = [...box.current!.querySelectorAll<HTMLElement>('[data-c]')];
    const from = performance.now() + delay;
    let raf = 0;
    const tick = (now: number) => {
      const t = now - from;
      let busy = false;
      cells.forEach((el, i) => {
        const mask = el.lastElementChild as HTMLElement;
        const done = t > i * 26 + 320;
        if (done) { if (mask.textContent) { mask.textContent = ''; el.style.color = ''; } return; }
        busy = true;
        el.style.color = 'transparent';
        if (Math.random() < 0.35 || !mask.textContent) mask.textContent = t > i * 26 - 60 ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : '\u00a0';
      });
      if (busy) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      cells.forEach((el) => { el.style.color = ''; el.lastElementChild!.textContent = ''; });
    };
  }, [active, delay, still, children]);

  return (
    <>
      <span className="sr-only">{children}</span>
      <span ref={box} aria-hidden="true">
        {children.split(' ').map((word, w) => (
          <span key={w}>
            {w > 0 && ' '}
            <span className="inline-block whitespace-nowrap">
              {[...word].map((c, i) => (
                <span key={i} data-c="" className="relative inline-block">
                  {c}
                  <span className="absolute inset-0 overflow-visible text-center text-sky" />
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </>
  );
};
