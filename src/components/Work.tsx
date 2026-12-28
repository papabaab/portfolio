import { createContext, CSSProperties, lazy, MouseEvent, ReactNode, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { motion, useInView, useMotionTemplate, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { Layers, Pause, Play } from 'lucide-react';
import { moreWork, Project, projects, SmallProject } from '../data/work';
import { Backdrop } from './Backdrop';
import { Decode } from './Decode';
import { Links } from './Links';
import { Logo } from './ToolList';
import type { Opened } from './ProjectDetails';
import { useSlide } from './useSlide';

const ProjectDetails = lazy(() => import('./ProjectDetails').then((m) => ({ default: m.ProjectDetails })));

/** True while a project's details cover the page: the clips behind them wait. */
const Covered = createContext(false);

/** A silent looping clip that loads when it gets close and plays only while it is on screen. */
const useClip = (clip: string, picture: string, label: string) => {
  const video = useRef<HTMLVideoElement>(null);
  const near = useInView(video, { margin: '400px 0px', once: true });
  const seen = useInView(video, { amount: 0.3 });
  const still = !!useReducedMotion();
  const [choice, setChoice] = useState<boolean>(); // what the visitor asked for, if anything
  const on = choice ?? !still;
  const covered = useContext(Covered);

  useEffect(() => {
    if (!near) return;
    if (on && seen && !covered) video.current!.play().catch(() => { /* the browser said no: the still picture stays */ });
    else video.current!.pause();
  }, [near, on, seen, covered]);

  const Icon = on ? Pause : Play;
  return {
    video: (
      <video ref={video} src={near ? `/assets/${clip}` : undefined} poster={near ? `/assets/${picture}` : undefined} muted loop playsInline preload="none" aria-label={label} className="h-full w-full object-cover object-top" />
    ),
    button: (
      <button type="button" onClick={() => setChoice(!on)} aria-label={`${on ? 'Pause' : 'Play'} the video: ${label}`} className="grid h-11 w-11 place-items-center rounded-full border border-mist/40 bg-night/70 text-ink transition-colors duration-200 hover:border-sky active:scale-95">
        <Icon size={16} aria-hidden="true" />
      </button>
    ),
  };
};

/** Phone, tablet or server rack with real thickness: a stack of plates behind the screen, visible when it turns. */
const Device = ({ kind, children }: { kind: 'phone' | 'tablet' | 'rack'; children: ReactNode }) => (
  <div className={`device ${kind}`}>
    {[5, 4, 3, 2, 1].map((n) => <span key={n} className="plate" style={{ transform: `translateZ(${n * -3}px)` }} />)}
    <div className="screen">{children}</div>
  </div>
);

const ScreenClip = ({ project }: { project: Project }) => {
  const { video, button } = useClip(`${project.media}.mp4`, `${project.media}.webp`, project.shows);
  return (
    <>
      <Device kind={project.device as 'phone' | 'tablet'}>{video}</Device>
      <div className="mt-5 flex justify-center">{button}</div>
    </>
  );
};

/** SENSID can't be shown, so this draws the idea: a made-up card, a beam, a record filling in. */
const Scanner = ({ label }: { label: string }) => {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { amount: 0.6 });
  return (
    <div ref={box} role="img" aria-label={label} className={`scanner ${seen ? 'scan' : ''}`}>
      <div className="id-card">
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect x="24" y="24" width="96" height="6" rx="3" fill="currentColor" opacity=".8" />
          <rect x="24" y="52" width="82" height="104" rx="10" fill="currentColor" opacity=".16" />
          <circle cx="65" cy="91" r="17" fill="currentColor" opacity=".55" />
          <path d="M33 156c0-22 14-34 32-34s32 12 32 34z" fill="currentColor" opacity=".55" />
          {[58, 84, 110, 136].map((y, i) => <rect key={y} x="126" y={y} width={[150, 118, 136, 84][i]} height="9" rx="4.5" fill="currentColor" opacity=".42" />)}
          <rect x="24" y="174" width="272" height="5" rx="2.5" fill="currentColor" opacity=".3" />
        </svg>
        <span className="beam" />
      </div>
      <div className="record">
        {[62, 88, 74, 54, 80].map((w, i) => (
          <span key={i} className="line"><i style={{ width: `${w}%`, animationDelay: `${0.9 + i * 0.32}s` }} /></span>
        ))}
      </div>
    </div>
  );
};

/** A server has no screen to film, so this draws it: a rack with one unit per layer. Each request lights them on its way down and back up. */
const Server = ({ project }: { project: Project }) => {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { amount: 0.6 });
  const { layers } = project.details!;
  return (
    <div ref={box} role="img" aria-label={project.shows} className={seen ? 'busy' : ''}>
      <Device kind="rack">
        <div aria-hidden="true">
          <div className="calls">
            {project.calls!.map(([ask, answer], k) => <p key={ask} style={{ '--k': k } as CSSProperties}>{ask}<b>{answer}</b></p>)}
          </div>
          {layers.map((l, i) => (
            <div key={l.name} className="unit" style={{ '--down': i, '--up': layers.length * 2 - i } as CSSProperties}>
              <span className="glow" /><span className="glow back" />
              <span className="logo"><Logo tool={l.tools[0]} /></span>
              <span className="name">{l.name}</span>
              <span className="vents" />
              <span className="led" />
            </div>
          ))}
        </div>
      </Device>
    </div>
  );
};

const DetailsButton = ({ of, onClick }: { of: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-sky/50 bg-sky/15 px-5 font-semibold text-ink transition-colors duration-200 hover:border-sky hover:bg-sky/30 active:scale-[0.98]">
    <Layers size={17} aria-hidden="true" />See how it’s built<span className="sr-only">: {of}</span>
  </button>
);

const Row = ({ project, side, open }: { project: Project; side: -1 | 1; open: (p: Opened) => void }) => {
  const still = !!useReducedMotion();
  const device = useRef<HTMLDivElement>(null);
  const text = useSlide(side);

  // The device swings in from its side, faces the visitor, then keeps turning gently as it leaves
  const { scrollYProgress: d } = useScroll({ target: device, offset: ['start end', 'end start'] });
  const turn = useTransform(d, [0, 0.42, 0.62, 1], [side * 52, side * 13, side * 7, side * -16]);
  const lean = useTransform(d, [0, 0.45, 1], [14, 2, -8]);
  const x = useTransform(d, [0, 0.4], [side * 150, 0]);
  const lift = useTransform(d, [0, 0.5, 1], [70, 0, -50]);
  const transform = useMotionTemplate`perspective(1300px) translate3d(calc(${x}px * var(--swing)), ${lift}px, 0) rotateX(${lean}deg) rotateY(calc(${turn}deg * var(--turn)))`;

  return (
    <li id={project.slug} className="grid scroll-mt-36 items-center gap-10 [--swing:.35] [--turn:.6] lg:grid-cols-12 lg:gap-x-10 xl:gap-x-14 lg:[--swing:1] lg:[--turn:1]">
      <div ref={device} className={`${project.device === 'phone' ? 'lg:col-span-5' : 'lg:col-span-7'} ${side > 0 ? 'lg:order-2' : ''} ${side > 0 && project.device === 'phone' ? 'lg:col-start-8' : ''}`}>
        <motion.div style={still ? undefined : { transform }} className="[transform-style:preserve-3d]">
          {project.device === 'scanner' ? <Scanner label={project.shows} /> : project.device === 'server' ? <Server project={project} /> : <ScreenClip project={project} />}
        </motion.div>
      </div>
      <motion.div ref={text.ref} style={text.style} className={`veil ${project.device === 'phone' ? 'lg:col-span-6' : 'lg:col-span-5'} ${side < 0 && project.device === 'phone' ? 'lg:col-start-7' : ''}`}>
        <h3 className="font-dots text-[clamp(2.25rem,4.2vw,4rem)] font-black leading-[0.95] tracking-[-0.045em] text-sky"><Decode active={text.active}>{project.name}</Decode></h3>
        <p className="mt-3 text-pretty text-[clamp(1.5rem,2.4vw,2.125rem)] font-bold leading-tight tracking-[-0.015em] text-ink">{project.title}</p>
        <p className="mt-3 font-medium text-mist/80">{project.meta}</p>
        <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-mist">{project.text}</p>
        {project.result && <p className="mt-4 max-w-[60ch] text-lg leading-relaxed text-ink"><strong>Result:</strong> {project.result}</p>}
        {project.links && <div className="mt-4"><Links links={project.links} of={project.name} /></div>}
        {project.details && <div className="mt-6"><DetailsButton of={project.name} onClick={() => open({ ...project, details: project.details! })} /></div>}
      </motion.div>
    </li>
  );
};

const FolderClip = ({ project }: { project: SmallProject }) => {
  const { video, button } = useClip(project.clip!, project.picture!, project.shows!);
  return (
    <>
      {project.phone ? <Device kind="phone">{video}</Device> : <div className="sheet">{video}</div>}
      <div className="absolute right-6 top-[3.75rem]">{button}</div>
    </>
  );
};

/** A frosted folder: its picture slides out when the visitor points at it or tabs into it, and a click opens the details. */
const Folder = ({ project, i, open }: { project: SmallProject; i: number; open: (p: Opened) => void }) => {
  const still = !!useReducedMotion();
  return (
    <motion.li
      initial={{ opacity: 0, y: still ? 0 : 70, rotate: still ? 0 : (i % 3 - 1) * 5 }}
      whileInView={{ opacity: 1, y: 0, rotate: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: still ? 0.2 : 0.7, delay: still ? 0 : (i % 3) * 0.09, ease: [0.22, 1, 0.36, 1] }}
      className="folder"
      onClick={(e: MouseEvent) => !(e.target as Element).closest('a, button') && open(project)}
    >
      <span className="back" />
      {project.clip ? <FolderClip project={project} /> : (
        <div className="sheet">
          <img src={`/assets/${project.picture}`} alt={project.shows} loading="lazy" className="h-full w-full object-cover object-top" />
        </div>
      )}
      <div className="front">
        <h4 className="text-2xl font-bold tracking-[-0.01em] text-ink">{project.name}</h4>
        <p className="mt-1.5 leading-relaxed text-mist first-letter:uppercase">{project.text}</p>
        {project.stack && <p className="mt-2 font-medium text-mist/80">{project.stack}</p>}
        <div className="mt-auto pt-3">
          {project.links && <Links links={project.links} of={project.name} />}
          <div className="mt-2"><DetailsButton of={project.name} onClick={() => open(project)} /></div>
        </div>
      </div>
    </motion.li>
  );
};

/** Glowing sea garden behind the section. */
const reef = () => import('../scene/reef').then((m) => m.createReef);

export const Work = () => {
  const title = useRef<HTMLHeadingElement>(null);
  const active = useInView(title, { amount: 0.5, once: true });
  const [opened, setOpened] = useState<Opened>();
  // A project with its own address opens from it, and shows it while its panel is open
  useEffect(() => {
    const look = () => { const p = projects.find((p) => p.slug && `#${p.slug}` === location.hash); if (p) setOpened(p as Opened); };
    look();
    addEventListener('hashchange', look);
    return () => removeEventListener('hashchange', look);
  }, []);
  const open = (p: Opened) => { if (p.slug) history.replaceState(null, '', `#${p.slug}`); setOpened(p); };
  const close = () => { if (opened?.slug) history.replaceState(null, '', location.pathname + location.search); setOpened(undefined); };
  return (
    <Covered.Provider value={!!opened}>
      <section id="work" aria-labelledby="work-title" className="work">
        <Backdrop load={reef} />
        <div className="relative mx-auto max-w-[1360px] px-5 pb-32 pt-24 md:px-10 lg:pt-32">
          <h2 ref={title} id="work-title" className="text-[clamp(3rem,8vw,7.5rem)] font-bold leading-[0.95] tracking-[-0.03em] text-ink"><Decode active={active}>Selected work</Decode></h2>
          <ul className="mt-16 space-y-28 lg:mt-20 lg:space-y-44">
            {projects.map((p, i) => <Row key={p.name} project={p} side={i % 2 ? -1 : 1} open={open} />)}
          </ul>
          <h3 className="mt-32 text-[clamp(2.25rem,5vw,4.5rem)] font-bold leading-none tracking-[-0.025em] text-ink lg:mt-44">More work</h3>
          <ul className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {moreWork.map((p, i) => <Folder key={p.name} project={p} i={i} open={setOpened} />)}
          </ul>
        </div>
      </section>
      {opened && <Suspense fallback={null}><ProjectDetails project={opened} onClose={close} /></Suspense>}
    </Covered.Provider>
  );
};
