import { useEffect, useRef, useState } from 'react';
import { can3d } from './can3d';
import type { Page, Running } from './createScene';
import { useNear } from './useNear';
import type { Said, Start } from './worker';

/** The crystal ball while the 3D scene loads, exactly where the real one appears. Moves by CSS alone, so it keeps turning while the page is busy. */
const Loading = ({ state }: { state: 'loading' | 'ready' | 'failed' }) => {
  const box = useRef<HTMLDivElement>(null);
  // Counted from the opening of the page, like the scene's own clock, so the electrons do not jump at the handover
  useEffect(() => box.current?.getAnimations({ subtree: true }).forEach((a) => { if (a instanceof CSSAnimation) a.startTime = 0; }), []);
  return (
    <div ref={box} aria-hidden="true" className={`loading ${state}`}>
      <div className="ball" />
      <div className="orbit"><i /><b /></div>
      <div className="orbit"><i /><b /></div>
    </div>
  );
};

/** moved: called after every change of at. */
export interface Scroll { at: number; moved: () => void }

/** Runs the scene in a worker, or in the page where the browser cannot do that. */
async function run(box: HTMLElement, page: Page, still: boolean, gone: AbortSignal): Promise<Running & { tell: (news: Partial<Page>) => void }> {
  const canvas = () => { const c = Object.assign(document.createElement('canvas'), { className: 'h-full w-full' }); box.replaceChildren(c); return c; };
  let send: (frame: ImageBitmap) => void = () => undefined;
  const film = recording((frame) => send(frame));
  const sides = (side: number, away: number) => { box.parentElement!.style.setProperty('--side', String(side)); box.parentElement!.style.setProperty('--away', String(away)); };

  if ('transferControlToOffscreen' in HTMLCanvasElement.prototype && 'fonts' in document) {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    gone.addEventListener('abort', () => worker.terminate()); // also halfway through loading
    const off = canvas().transferControlToOffscreen();
    try {
      await new Promise<void>((done, fail) => {
        worker.onerror = (e) => fail(e.message);
        worker.onmessage = ({ data }: MessageEvent<Said>) => {
          if ('sides' in data) sides(...data.sides);
          else if ('film' in data) film.play(data.film);
          else if ('failed' in data) fail(data.failed);
          else done();
        };
        worker.postMessage({ canvas: off, page, still } satisfies Start, [off]);
      });
      send = (frame) => worker.postMessage(frame, [frame]);
      return { film: send, wake: () => undefined, tell: (news) => worker.postMessage(news), dispose: () => { worker.terminate(); film.stop(); } };
    } catch (e) {
      console.info('No 3D in the background, trying in the page.', e);
      worker.terminate();
    }
  }
  if (!can3d()) throw new Error('No graphics card');
  const [{ createScene }] = await Promise.all([import('./createScene'), document.fonts.load('600 20px "Chakra Petch"'), document.fonts.load('700 20px "Chakra Petch"')]);
  const scene = await createScene(canvas(), page, { sides, film: film.play }, still);
  send = scene.film;
  return { ...scene, tell: (news) => { Object.assign(page, news); scene.wake(); }, dispose: () => { scene.dispose(); film.stop(); } };
}

/** The Taxibokko recording, fetched only when the visitor gets near it. Hands over every new picture. */
function recording(show: (frame: ImageBitmap) => void) {
  const video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'none' });
  let on = false;
  let turn = 0; // only the latest start keeps going
  const next = (f: () => void) => (video.requestVideoFrameCallback ? video.requestVideoFrameCallback(f) : requestAnimationFrame(f));
  const play = (wanted: boolean) => {
    on = wanted;
    if (!on) { video.pause(); return; }
    if (!video.src) video.src = '/assets/scene/taxibokko.mp4';
    const mine = ++turn;
    const pass = async () => {
      if (!on || mine !== turn) return;
      if (video.readyState >= 2) await createImageBitmap(video, { imageOrientation: 'flipY' }).then(show, () => undefined);
      next(pass);
    };
    next(pass);
    video.play().catch(() => undefined); // refused: the still picture stays
  };
  return { play, stop: () => { on = false; video.pause(); video.removeAttribute('src'); video.load(); } };
}

/** Full-screen 3D backdrop. Starts once the text is on screen, so the page is readable straight away. */
export const Stage = ({ scroll, still }: { scroll: Scroll; still: boolean }) => {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const near = useNear(box);

  useEffect(() => {
    if (!near) return;
    const el = box.current!;
    const root = document.documentElement;
    const dark = () => root.classList.contains('dark');
    const size = () => ({ w: el.clientWidth, h: el.clientHeight, window: innerWidth });
    let page: Page = { at: scroll.at, ...size(), density: devicePixelRatio, dark: dark(), seen: true, born: performance.timeOrigin };
    const gone = new AbortController();
    let scene: Awaited<ReturnType<typeof run>> | undefined;
    const news = (n: Partial<Page>) => { page = { ...page, ...n }; scene?.tell(n); };

    scroll.moved = () => news({ at: scroll.at });
    const ro = new ResizeObserver(() => news(size()));
    const io = new IntersectionObserver(([e]) => news({ seen: e.isIntersecting }));
    const theme = new MutationObserver(() => news({ dark: dark() }));
    const mouse = (e: PointerEvent) => { if (e.pointerType === 'mouse' && page.seen) news({ mouse: [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5] }); };
    ro.observe(el);
    io.observe(el);
    theme.observe(root, { attributeFilter: ['class'] });
    addEventListener('pointermove', mouse, { passive: true });

    requestAnimationFrame(() => setTimeout(() => {
      if (gone.signal.aborted) return;
      run(el, { ...page }, still, gone.signal).then((s) => {
        if (gone.signal.aborted) { s.dispose(); return; }
        scene = s;
        s.tell(page); // what changed while it was loading
        setState('ready');
      }).catch((e) => { console.warn('3D backdrop unavailable, showing the plain background.', e); if (!gone.signal.aborted) setState('failed'); });
    }));
    return () => {
      gone.abort();
      scene?.dispose();
      setState('loading');
      scroll.moved = () => undefined;
      ro.disconnect();
      io.disconnect();
      theme.disconnect();
      removeEventListener('pointermove', mouse);
    };
  }, [scroll, still, near]);

  return (
    <>
    <div className="sticky top-0 -mb-[100lvh] h-lvh overflow-hidden" aria-hidden="true">
      <div ref={box} className={`h-full w-full transition-opacity duration-500 ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`} />
      {/* Darkens the side the text is on; the scene moves --side from -1 (left) to 1 (right) */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(var(--shade)/.6),transparent_30%)] lg:hidden" />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(var(--shade)/.72),rgb(var(--shade)/.72)_26rem,transparent_35rem)] opacity-[calc(1_-_var(--away,0))] lg:hidden" />
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(var(--shade)/.85)_15%,transparent_40%)] opacity-[var(--away,0)] lg:hidden" />
      <div className="absolute inset-0 hidden bg-[linear-gradient(to_right,rgb(var(--shade)/.88),rgb(var(--shade)/.78)_36%,transparent_64%)] opacity-[calc((1_-_var(--side,-1))/2)] lg:block" />
      <div className="absolute inset-0 hidden bg-[linear-gradient(to_left,rgb(var(--shade)/.85),rgb(var(--shade)/.68)_36%,transparent_62%)] opacity-[calc((1_+_var(--side,-1))/2)] lg:block" />
    </div>
    <Loading state={state} />
    </>
  );
};
