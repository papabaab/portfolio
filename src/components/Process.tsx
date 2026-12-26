import { useRef, useState } from 'react';
import { motion, useInView, useMotionValueEvent, useReducedMotion, useScroll } from 'framer-motion';
import { process } from '../data/process';
import { Decode } from './Decode';

const { steps } = process;

/** The seven steps take turns beside the phone that is being built (scene/workshop.ts). Without motion they are a plain list next to the finished phone. */
export const Process = () => {
  const still = !!useReducedMotion();
  const title = useRef<HTMLHeadingElement>(null);
  const titled = useInView(title, { amount: 0.5, once: true });
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] });
  const [now, setNow] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (p) => setNow(Math.min(steps.length - 1, Math.floor(p * steps.length))));

  const go = (i: number) => {
    const el = track.current!;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY + ((i + 0.62) / steps.length) * (el.offsetHeight - innerHeight) });
  };

  return (
    <section id="process" aria-labelledby="process-title" className="relative">
      <div className="mx-auto max-w-[1360px] px-5 pt-32 md:px-10 lg:pt-40">
        <div className="veil w-fit max-w-full">
          <h2 ref={title} id="process-title" className="text-[clamp(3rem,8vw,7.5rem)] font-bold leading-[0.95] tracking-[-0.03em] text-ink"><Decode active={titled}>{process.title}</Decode></h2>
          <p className="mt-6 max-w-[34ch] text-pretty text-xl font-medium leading-snug text-mist md:text-2xl">{process.lead}</p>
        </div>
      </div>

      <div ref={track} data-build={still ? 'done' : ''} className={still ? 'relative' : 'build-track relative'}>
        <div className={still ? 'mx-auto max-w-[1360px] px-5 pb-24 pt-10 md:px-10' : 'sticky top-0 h-svh overflow-clip'}>
          <div data-phone="" className={still ? 'mx-auto h-[70svh] w-full max-w-md lg:sticky lg:top-[15svh] lg:mr-0' : 'build-phone'} />
          <ol data-quiet={still ? '' : undefined} className={still ? 'relative space-y-12 pr-9 lg:pr-0 lg:-mt-[70svh] lg:max-w-[42%]' : 'build-steps'}>
            {steps.map((s, i) => {
              const side = i % 2 ? 1 : -1;
              const here = still || i === now;
              return (
                <motion.li
                  key={s.name}
                  initial={false}
                  animate={still ? undefined : { opacity: here ? 1 : 0, x: here ? 0 : `calc(${side * 90}px * var(--swing))`, y: here ? 0 : i < now ? -28 : 28 }}
                  transition={{ type: 'spring', stiffness: 210, damping: 27, opacity: { duration: here ? 0.35 : 0.18 } }}
                  className={still ? undefined : `veil [--swing:.3] lg:[--swing:1] ${side > 0 ? 'lg:justify-self-end' : ''}`}
                >
                  <span aria-hidden="true" className="block font-dots text-[clamp(3.5rem,8vw,7.5rem)] font-black leading-[0.85] tracking-[-0.06em] text-sky">{i + 1}</span>
                  <h3 className="mt-2 text-pretty text-[clamp(1.625rem,2.7vw,2.5rem)] font-bold leading-tight tracking-[-0.015em] text-ink lg:mt-4"><Decode active={here}>{s.name}</Decode></h3>
                  <p className="mt-3 text-pretty text-lg leading-relaxed text-mist lg:mt-4">{s.text}</p>
                </motion.li>
              );
            })}
          </ol>
          {!still && (
            <nav aria-label="Steps" className="build-nav">
              {steps.map((s, i) => (
                <button key={s.name} type="button" onClick={() => go(i)} aria-label={`Step ${i + 1}: ${s.name}`} aria-current={i === now ? 'step' : undefined} data-done={i <= now || undefined}>
                  <span>{i + 1}</span>
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>
    </section>
  );
};
