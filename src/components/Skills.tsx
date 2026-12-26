import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { Key, skills, usedIn } from '../data/skills';
import { Decode } from './Decode';
import { Logo } from './ToolList';

const all = skills.flatMap((s) => s.keys);

/** A keyboard with one key per skill (scene/keyboard.ts). The names below press the keys, and the keys light up the names. */
export const Skills = () => {
  const title = useRef<HTMLHeadingElement>(null);
  const titled = useInView(title, { amount: 0.5, once: true });
  const board = useRef<HTMLDivElement>(null);
  const [pressed, setPressed] = useState<Key | null>(null);

  // The scene tells which key is under the pointer
  useEffect(() => {
    const el = board.current!;
    const hit = (e: Event) => setPressed(all.find((k) => k.name === (e as CustomEvent<string>).detail) ?? null);
    el.addEventListener('key', hit);
    return () => el.removeEventListener('key', hit);
  }, []);

  return (
    <section id="skills" aria-labelledby="skills-title" className="relative mx-auto max-w-[1360px] px-5 pb-32 pt-24 md:px-10 lg:pt-28">
      <h2 ref={title} id="skills-title" className="veil w-fit text-[clamp(3rem,8vw,7.5rem)] font-bold leading-[0.95] tracking-[-0.03em] text-ink"><Decode active={titled}>Skills</Decode></h2>
      <div ref={board} data-keys="" data-pressed={pressed?.name} className="keys" />
      <p aria-live="polite" className="veil mx-auto min-h-[5.5rem] w-fit max-w-full text-center text-lg text-mist">
        {pressed ? (
          <>
            <strong className="block text-2xl font-bold text-ink">{pressed.name}</strong>
            {usedIn(pressed) || skills.find((s) => s.keys.includes(pressed))!.title}
          </>
        ) : <span className="hint">Press a key to learn more.</span>}
      </p>
      <div data-quiet="" className="relative mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 xl:grid-cols-4">
        {skills.map((group) => (
          <div key={group.title}>
            <h3 className="text-2xl font-bold tracking-[-0.01em] text-ink">{group.title}</h3>
            <ul className="mt-5 flex flex-wrap gap-2.5">
              {group.keys.map((k) => (
                <li key={k.name}>
                  <button
                    type="button" aria-pressed={pressed === k}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setPressed(k)} onFocus={() => setPressed(k)} onClick={() => setPressed(k)}
                    className={`flex min-h-11 items-center gap-2.5 rounded-xl border p-1.5 pr-3.5 text-left font-semibold text-ink transition-[background-color,border-color,transform] duration-200 active:scale-[.97] ${pressed === k ? 'border-sky bg-sky/25' : 'border-sky/25 bg-sky/10'}`}
                  >
                    {k.tool ? <span className="logo !h-8 !w-8 !rounded-lg [&_svg]:!w-5"><Logo tool={k.tool} /></span> : <span className="w-1" />}
                    {k.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};
