import { CSSProperties, ReactNode, useEffect, useRef, useState } from 'react';
import { motion, useMotionTemplate, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { RESUME, RESUME_FR } from '../data/links';
import { milestones } from '../data/story';
import { Stage, type Scroll } from '../scene/Stage';
import { Decode } from './Decode';

type Side = -1 | 1;

/** Screens to scroll from one stop to the next: lower is faster. Stops overlap, so each text stays pinned for PIN screens all the same. */
const STEP = 0.85;
const PIN = 0.7;
/** Turns a place between two stops (0 = pinned here, 1 = pinned at the next) into the progress of this stop's own scroll. */
const at = (f: number) => (1 + f * STEP) / (2 + PIN);
const [COMING, HERE, LEAVING, GONE] = [-0.27, -0.06, 0.45, 0.64].map(at);

/** One stop of the story: tall, with its text pinned while the 3D scene plays. The text swings in from its own side. */
const Stop = ({ side, still, children, className = '' }: { side: Side; still: boolean; className?: string; children: (active: boolean) => ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  // 0 when the stop enters at the bottom, 1 when it has left at the top.
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  useMotionValueEvent(p, 'change', (v) => setActive(v > COMING && v < GONE));
  const opacity = useTransform(p, [COMING, HERE, LEAVING, GONE], [0, 1, 1, 0]);
  const x = useTransform(p, [COMING, HERE, LEAVING, GONE], [side * 160, 0, 0, side * 160]);
  const y = useTransform(p, [COMING, HERE, LEAVING, GONE], [60, 0, 0, -60]);
  const turn = useTransform(p, [COMING, HERE, LEAVING, GONE], [side * -38, 0, 0, side * -30]);
  const lit = useTransform(p, [at(-0.2), at(0)], [0, 1]);
  const transform = useMotionTemplate`perspective(1100px) translate3d(calc(${x}px * var(--swing)), ${y}px, 0) rotateY(calc(${turn}deg * var(--swing)))`;

  return (
    <div ref={ref} style={still ? undefined : { height: `${(1 + PIN) * 100}svh`, marginBottom: `${(STEP - 1 - PIN) * 100}svh` }} className={still ? 'min-h-svh' : undefined}>
      <div className="sticky top-0 flex h-svh items-end pb-6 lg:items-center lg:pb-0">
        <motion.div
          style={still ? undefined : ({ opacity, transform, '--lit': lit } as never)}
          className={`w-full [--swing:.35] lg:[--swing:1] ${side > 0 ? 'lg:ml-auto lg:origin-right' : 'lg:origin-left'} ${className}`}
        >
          {children(still || active)}
        </motion.div>
      </div>
    </div>
  );
};

/** Words light up one after the other as the visitor scrolls. */
const Lit = ({ children }: { children: string }) => {
  const words = children.split(' ');
  return (
    <p className="lit mt-4 text-base leading-relaxed text-mist sm:text-lg">
      {words.map((w, i) => (
        <span key={i} style={{ '--i': i / words.length } as CSSProperties}>{w}{i < words.length - 1 && ' '}</span>
      ))}
    </p>
  );
};

/** Hero and story share one 3D scene: circuits, then a robot, then software. */
export const Intro = () => {
  const still = !!useReducedMotion();
  const scroll = useRef<Scroll>({ at: 0, moved: () => undefined }).current;
  const story = useRef<HTMLElement>(null);

  // Scroll position as a stop number: 0 at the top, 1 when the story title is pinned, then one per milestone.
  useEffect(() => {
    let stops: number[] = [];
    const update = () => {
      const next = stops.findIndex((y) => y > scrollY);
      scroll.at = next < 0 ? stops.length - 1 : next - 1 + (scrollY - stops[next - 1]) / (stops[next] - stops[next - 1]);
      scroll.moved();
    };
    const measure = () => {
      stops = [0, ...[...story.current!.querySelectorAll('[data-stop]')].map((el) => el.getBoundingClientRect().top + scrollY)];
      update();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(story.current!);
    addEventListener('scroll', update, { passive: true });
    return () => {
      ro.disconnect();
      removeEventListener('scroll', update);
    };
  }, [scroll]);

  // Never transparent: the text can be read from the first picture of the page
  const rise = (delay: number) => ({
    initial: { y: still ? 0 : 28 },
    animate: { y: 0 },
    transition: { duration: still ? 0 : 0.8, delay: still ? 0 : delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <div className="relative">
      <Stage scroll={scroll} still={still} />

      <section id="home" className="relative flex min-h-svh lg:items-center">
        <div className="mx-auto w-full max-w-[1360px] px-5 pb-16 pt-28 md:px-10">
          <div className="lg:w-[52%]">
            <h1 className="text-[clamp(2.750rem,6.2vw,6.250rem)] font-bold leading-[0.98] tracking-[-0.025em] text-ink">
              <span className="mb-[0.06em] block whitespace-nowrap font-dots max-[359px]:text-[2.35rem] font-black tracking-[-0.05em] text-sky"><Decode delay={250}>Hi, I’m Papa.</Decode> </span>
              <span className="sr-only">I am a Thinker and a Tinker.</span>
              <motion.span aria-hidden="true" className="thinker mt-[0.08em] block" {...rise(0)}>
                I am a <span className="whitespace-nowrap">Thinker</span> and a{' '}
                <span className="whitespace-nowrap">T<span className="spare"><span>h</span></span>inker.</span>
              </motion.span>
            </h1>
            <motion.p {...rise(0.08)} className="mt-6 max-w-[33rem] text-lg font-medium leading-relaxed text-mist md:text-xl md:leading-relaxed">
              Mobile &amp; full-stack engineer in Dakar. I build apps that make people’s lives easier, including one used by about a dozen schools in many countries in West Africa.
            </motion.p>
            <motion.div {...rise(0.16)} className="mt-7 flex flex-wrap gap-2 sm:gap-3">
              <a href="#work" className="shine rounded-full bg-sky px-5 py-3.5 text-[0.9375rem] font-semibold sm:px-7 sm:py-4 sm:text-base text-night transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.97]">See my work</a>
              <a href={RESUME} download className="rounded-full border border-mist/40 bg-night/40 px-5 py-3.5 text-[0.9375rem] font-semibold sm:px-7 sm:py-4 sm:text-base text-ink backdrop-blur-sm transition-colors duration-200 hover:border-sky active:scale-[0.97]">Download my resume</a>
              <a href={RESUME_FR} hrefLang="fr" lang="fr" download className="self-center py-3.5 sm:px-2 text-[0.9375rem] font-semibold text-ink underline decoration-sky underline-offset-4 transition-colors duration-200 hover:text-sky sm:text-base">CV en français</a>
            </motion.div>
          </div>
        </div>
      </section>

      <section id="story" ref={story} aria-labelledby="story-title" className="relative overflow-x-clip">
        <div className="mx-auto max-w-[1360px] px-5 md:px-10">
          <div data-stop="">
            <Stop side={1} still={still} className="max-w-[38rem] lg:max-w-[min(38rem,42vw)]">
              {(active) => (
                <h2 id="story-title" className="text-balance pb-8 text-[clamp(2.750rem,6vw,5.750rem)] font-bold leading-[1] tracking-[-0.025em] text-ink lg:pb-0">
                  <Decode active={active}>My story: from circuits to code</Decode>
                </h2>
              )}
            </Stop>
          </div>
          <ol>
            {milestones.map((m, i) => (
              <li key={m.title} data-stop="">
                <Stop side={i % 2 ? 1 : -1} still={still} className="max-w-[34rem] lg:max-w-[min(34rem,42vw)]">
                  {(active) => (
                    <div className="glass rounded-[1.75rem] p-5 sm:p-8">
                      {m.period && <p className="text-[clamp(2rem,3.6vw,3.250rem)] font-dots font-black leading-none tracking-[-0.04em] text-sky"><Decode active={active}>{m.period}</Decode></p>}
                      <h3 className="mt-1 text-[clamp(1.625rem,3vw,2.625rem)] font-bold leading-tight tracking-[-0.015em] text-ink"><Decode active={active} delay={160}>{m.title}</Decode></h3>
                      <Lit>{m.text}</Lit>
                    </div>
                  )}
                </Stop>
              </li>
            ))}
          </ol>
          <div data-stop="" className="flex h-svh items-end pb-[10vh] lg:items-center lg:pb-0">
            <motion.p
              initial={{ opacity: 0, x: still ? 0 : -80 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ amount: 0.5 }}
              transition={{ duration: still ? 0.2 : 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-[7ch] text-[clamp(3.750rem,9vw,8.500rem)] font-bold leading-[0.92] tracking-[-0.03em] text-ink"
            >
              Learn, always.
            </motion.p>
          </div>
        </div>
      </section>
    </div>
  );
};
