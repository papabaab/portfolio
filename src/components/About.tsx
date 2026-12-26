import { CSSProperties, useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { about } from '../data/about';
import { Decode } from './Decode';
import { useSlide } from './useSlide';

const Rule = ({ i }: { i: number }) => {
  const { ref, active, style } = useSlide(-1);
  const { name, text } = about.rules[i];
  return (
    <li>
      <div ref={ref}>
        <motion.div style={style} className="flex items-baseline gap-5 [--swing:.3] lg:[--swing:1]">
          <span aria-hidden="true" className="font-dots text-5xl font-black leading-none text-sky md:text-6xl">{i + 1}</span>
          <p className="text-lg leading-snug text-mist"><strong className="block text-2xl font-bold text-ink md:text-3xl"><Decode active={active}>{name}</Decode></strong>{text}</p>
        </motion.div>
      </div>
    </li>
  );
};

/** Papa's badge hangs from a small robot (scene/finale.ts): drag it to swing it, press it to turn it over. */
export const About = () => {
  const title = useRef<HTMLHeadingElement>(null);
  const titled = useInView(title, { amount: 0.5, once: true });
  const ball = useRef<HTMLButtonElement>(null);
  const [kicks, setKicks] = useState(0);
  useEffect(() => {
    const el = ball.current!;
    const count = (e: Event) => setKicks((e as CustomEvent<number>).detail);
    el.addEventListener('kicks', count);
    return () => el.removeEventListener('kicks', count);
  }, []);

  return (
    <section id="about" aria-labelledby="about-title" className="relative mx-auto max-w-[1360px] px-5 pt-28 md:px-10 lg:pt-36">
      <div className="grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
        <div data-quiet="">
          <h2 ref={title} id="about-title" className="text-[clamp(3rem,8vw,7.5rem)] font-bold leading-[0.95] tracking-[-0.03em] text-ink"><Decode active={titled}>{about.title}</Decode></h2>
          <p className="traits mt-8 text-[clamp(1.75rem,3.6vw,3.25rem)] font-bold leading-[1.15] tracking-[-0.02em] text-sky" data-on={titled || undefined}>
            <span className="calm">{[...about.words[0]].map((c, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{c}</span>)}<span className="sr-only">{about.words[0]}</span></span>{' '}
            <span className="sharp">{about.words[1]}</span>{' '}
            <span className="ear">{about.words[2]}<span aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</span></span>
          </p>
          <p className="mt-8 max-w-[44ch] text-pretty text-xl leading-relaxed text-mist">{about.lead}</p>
          <ol className="mt-9 space-y-8">{about.rules.map((r, i) => <Rule key={r.name} i={i} />)}</ol>
        </div>
        <button type="button" data-badge="" aria-label="Badge of Papa Amadou Diallo, Mobile and Full-Stack Engineer, with a portrait. Turn it over." className="badge-box">
          <img src="/assets/about/portrait.webp" alt="" width={960} height={1061} loading="lazy" />
        </button>
      </div>
      <div className="mt-16 grid items-end gap-x-12 gap-y-6 md:grid-cols-[1fr_auto] lg:mt-10">
        <div data-quiet="" className="max-w-[44rem]">
          <p className="text-pretty text-[clamp(1.375rem,2.3vw,2rem)] font-semibold leading-snug text-ink">{about.serving}</p>
          <p className="mt-6 text-pretty text-xl leading-relaxed text-mist">{about.away}</p>
        </div>
        <div className="relative justify-self-center md:mr-[8vw]">
          <button ref={ball} type="button" data-ball="" aria-label="Kick the ball" className="block h-56 w-56 cursor-pointer rounded-3xl" />
          <p aria-live="polite" className="absolute inset-x-0 top-full text-center font-dots text-2xl font-black text-sky">{kicks > 1 && `${kicks} in a row`}</p>
        </div>
      </div>
    </section>
  );
};
