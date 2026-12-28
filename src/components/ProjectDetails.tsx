import { CSSProperties, PointerEvent, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { Details, Layer, Link } from '../data/work';
import { tools } from '../data/tools';
import { Journey } from './Journey';
import { Links } from './Links';
import { Logo, ToolList } from './ToolList';

/** The architecture as floating floors joined by moving light. The list beside it says the same in words. */
const Architecture = ({ layers }: { layers: Layer[] }) => {
  const [on, setOn] = useState<number>();
  const box = useRef<HTMLDivElement>(null);
  const tilt = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    box.current!.style.setProperty('--tx', `${((e.clientX - r.left) / r.width - 0.5) * 34}deg`);
    box.current!.style.setProperty('--ty', `${((e.clientY - r.top) / r.height - 0.5) * -14}deg`);
  };
  const level = () => { box.current!.style.setProperty('--tx', '0deg'); box.current!.style.setProperty('--ty', '0deg'); };
  const over = (i: number) => ({ onPointerEnter: () => setOn(i), onPointerLeave: () => setOn(undefined) });

  return (
    <div className="grid items-center gap-x-10 gap-y-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div ref={box} onPointerMove={tilt} onPointerLeave={level} aria-hidden="true" className="tower" style={{ '--n': layers.length } as CSSProperties}>
        <div className="floors">
          {layers.map((l, i) => (
            <div key={l.name} className={`floor ${on === i ? 'up' : ''} ${on !== undefined && on !== i ? 'dim' : ''}`} style={{ '--i': layers.length - 1 - i, '--wait': `${(layers.length - 1 - i) * 0.13}s` } as CSSProperties} {...over(i)}>
              <span className="roof" />
              <span className="face name"><b>{i + 1}</b>{l.name}</span>
              <span className="face logos">{l.tools.map((t) => <span key={t} className="tile"><Logo tool={t} /></span>)}</span>
              {i > 0 && [0, 1, 2].map((k) => <span key={k} className={`beam-up at-${k}`}><i /></span>)}
            </div>
          ))}
        </div>
      </div>
      <ol className="space-y-1">
        {layers.map((l, i) => (
          <li key={l.name} {...over(i)} className={`grid grid-cols-[2.25rem_1fr] gap-x-3 rounded-2xl p-3 transition-colors duration-200 ${on === i ? 'bg-sky/15' : ''}`}>
            <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full border border-sky/50 font-bold text-sky">{i + 1}</span>
            <div>
              <h4 className="text-xl font-bold leading-9 text-ink">{l.name}</h4>
              <p className="leading-relaxed text-mist">{l.does}</p>
              {!!l.tools.length && <p className="mt-0.5 font-medium text-sky">{l.tools.map((t) => tools[t].name).join(', ')}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
};

export interface Opened { slug?: string; name: string; text: string; links?: Link[]; details: Details }

/** Opens over the page. The browser's own dialog handles Escape, focus and what is behind it. */
export const ProjectDetails = ({ project, onClose }: { project: Opened; onClose: () => void }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const { layers, also = [], role } = project.details;
  const used = [...new Set([...layers.flatMap((l) => l.tools), ...also])];
  useEffect(() => { dialog.current!.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current.close()} aria-labelledby="details-title" className="details">
      <div className="p-5 pb-10 sm:p-8 lg:p-12">
        <button type="button" onClick={() => dialog.current!.close()} aria-label="Close the details" className="sticky top-4 z-10 float-right grid h-12 w-12 place-items-center rounded-full border border-mist/40 bg-night text-ink transition-colors duration-200 hover:border-sky active:scale-95">
          <X size={20} aria-hidden="true" />
        </button>
        <h2 id="details-title" className="text-balance font-dots text-[clamp(2.25rem,5vw,4rem)] font-black leading-[0.95] tracking-[-0.045em] text-sky">{project.name}</h2>
        <p className="mt-4 max-w-[60ch] text-pretty text-lg leading-relaxed text-ink">{role}</p>
        {project.links && <div className="mt-2"><Links links={project.links} of={project.name} /></div>}
        {project.slug ? <Journey><Architecture layers={layers} /></Journey> : (
          <>
            <h3 className="mt-10 text-3xl font-bold tracking-[-0.015em] text-ink">How it’s built</h3>
            <Architecture layers={layers} />
          </>
        )}
        <h3 className="mt-10 text-3xl font-bold tracking-[-0.015em] text-ink">Tools and languages</h3>
        <div className="mt-5"><ToolList used={used} /></div>
      </div>
    </dialog>
  );
};
