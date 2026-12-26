import { useRef } from 'react';
import { useInView } from 'framer-motion';
import { courses } from '../data/education';
import { Decode } from './Decode';

/** One book per course (scene/finale.ts), level with its text on a wide screen. */
export const Education = () => {
  const title = useRef<HTMLHeadingElement>(null);
  const titled = useInView(title, { amount: 0.5, once: true });
  const stack = useRef<HTMLDivElement>(null);
  const pull = (i?: number) => { stack.current!.dataset.out = i === undefined ? '' : String(i); };
  return (
    <section id="education" aria-labelledby="education-title" className="relative mx-auto max-w-[1360px] px-5 pt-36 md:px-10 lg:pt-44">
      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div ref={stack} data-books="" className="order-2 self-end pt-44 lg:order-1 lg:pt-0">
          {courses.map((c) => <div key={c.name} data-book="" className="mx-auto h-[3.4rem] max-w-[24rem] lg:h-28 lg:max-w-none" />)}
        </div>
        <div className="contents lg:order-2 lg:block">
          <h2 ref={title} id="education-title" data-quiet="" className="order-1 w-fit text-[clamp(3rem,8vw,7.5rem)] font-bold leading-[0.95] tracking-[-0.03em] text-ink lg:mb-14 lg:text-[clamp(3rem,7vw,6.5rem)]"><Decode active={titled}>Education</Decode></h2>
          <ol data-quiet="" className="order-3 space-y-7 lg:space-y-0">
            {courses.map((c, i) => (
              <li key={c.name} onPointerEnter={() => pull(i)} onPointerLeave={() => pull()} className="flex items-center gap-5 lg:h-28">
                <span className="grid h-16 w-16 flex-none place-items-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg shadow-black/20"><img src={`/assets/${c.logo}`} alt="" width={52} height={52} loading="lazy" className="max-h-full w-auto max-w-full object-contain" /></span>
                <p className="text-mist">
                  <strong className="block text-pretty text-xl font-bold leading-tight text-ink xl:text-2xl xl:leading-tight">{c.name}</strong>
                  <span className="mt-1 block text-lg">{c.school}<span aria-hidden="true"> · </span><span className="whitespace-nowrap">{c.when}</span></span>
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};
