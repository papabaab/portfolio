import { CSSProperties, useEffect, useRef, useState } from 'react';

const sections = [['home', 'Home'], ['story', 'My story'], ['work', 'Selected work'], ['experience', 'Experience'], ['process', 'How I build'], ['skills', 'Skills'], ['about', 'About me'], ['education', 'Education'], ['contact', 'Contact']];

/** One bar per section at the right edge. Moving along the bars turns a wheel with their names; a finger can slide and let go. */
export const SectionBar = () => {
  const nav = useRef<HTMLElement>(null);
  const [now, setNow] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let raf = 0;
    const look = () => { raf = 0; setNow(Math.max(0, sections.filter(([id]) => document.getElementById(id)!.getBoundingClientRect().top <= innerHeight * 0.45).length - 1)); };
    const ask = () => { raf ||= requestAnimationFrame(look); };
    look();
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', ask); removeEventListener('resize', ask); };
  }, []);

  /** Where the wheel stands: 0 for the first name, 1 for the second, and anything between. */
  const turn = (to: number) => nav.current!.style.setProperty('--at', String(to));
  const under = (y: number) => {
    const b = nav.current!.getBoundingClientRect();
    return Math.min(sections.length - 1, Math.max(0, ((y - b.top) / b.height) * sections.length - 0.5));
  };

  return (
    <nav
      ref={nav} aria-label="Sections" className="section-bar" data-open={open || undefined}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse' && e.buttons) return; turn(under(e.clientY)); setOpen(true); }}
      onPointerMove={(e) => turn(under(e.clientY))}
      onPointerDown={(e) => { if (e.pointerType !== 'mouse') e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerUp={(e) => { if (e.pointerType !== 'mouse') { document.getElementById(sections[Math.round(under(e.clientY))][0])?.scrollIntoView(); setOpen(false); } }}
      onPointerLeave={() => setOpen(false)} onPointerCancel={() => setOpen(false)}
      onBlur={() => setOpen(false)}
    >
      {sections.map(([id, name], i) => (
        <a key={id} href={`#${id}`} aria-label={name} aria-current={i === now ? 'true' : undefined} draggable={false} style={{ '--i': i } as CSSProperties} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) { turn(i); setOpen(true); } }}>
          <i aria-hidden="true" /><span>{name}</span>
        </a>
      ))}
    </nav>
  );
};
