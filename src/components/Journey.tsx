import { ReactNode, useId } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { architecture, before, decisions, goals, interview, phases, releases, results, roadmap, screens, steps } from '../data/calpay';
import type { Link } from '../data/work';
import { Links } from './Links';

const box = 'rounded-3xl border border-sky/25 bg-sky/10 p-5';
const sub = 'mt-10 text-2xl font-bold tracking-[-0.01em] text-ink';

const Source = ({ link }: { link: Link }) => <div className="mt-4"><Links links={[link]} of="Calpay" /></div>;

/** From idea to app, in six steps. `children` is the architecture drawing. */
export const Journey = ({ children }: { children: ReactNode }) => {
  const id = useId();
  const step = (n: number, intro: string, body: ReactNode) => (
    <section id={`${id}${n}`} tabIndex={-1} aria-labelledby={`${id}${n}t`} className="mt-20">
      <div className="flex items-end gap-4">
        <span className="count" aria-hidden="true">{n}</span>
        <h3 id={`${id}${n}t`} className="text-[clamp(1.75rem,4vw,3rem)] font-bold leading-none tracking-[-0.02em] text-ink">{steps[n - 1]}</h3>
      </div>
      <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-mist">{intro}</p>
      {body}
    </section>
  );
  const go = (n: number) => {
    const to = document.getElementById(`${id}${n}`)!;
    to.focus({ preventScroll: true });
    to.scrollIntoView();
  };

  return (
    <div className="journey">
      <h3 className="mt-10 text-3xl font-bold tracking-[-0.015em] text-ink">From idea to app</h3>
      <nav aria-label="Building steps" className="mt-5">
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {steps.map((name, i) => (
            <li key={name}>
              <button type="button" onClick={() => go(i + 1)} className="flex h-full min-h-11 w-full flex-col justify-between gap-2 rounded-2xl border border-sky/40 bg-sky/10 p-3 text-left font-semibold leading-tight text-ink transition-colors duration-200 hover:border-sky hover:bg-sky/25 active:scale-[0.98]">
                <span aria-hidden="true" className="font-dots text-3xl font-black leading-none text-sky">{i + 1}</span>{name}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {step(1, 'Before any code, I had an AI agent interview me about my money habits. These five answers shaped the app.', (
        <ol className="mt-8 space-y-10">
          {interview.map(([question, answer, change]) => (
            <li key={question} className="grid gap-3 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-x-10">
              <div className="space-y-3">
                <p className="rise from-left mr-8 w-fit rounded-3xl rounded-bl-md border border-mist/30 px-5 py-3 text-lg leading-snug text-mist">{question}</p>
                <p className="rise from-right ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-[#0f5c98] px-5 py-3 text-lg font-semibold leading-snug text-white">{answer}</p>
              </div>
              <p className="rise border-l-2 border-sky pl-4 leading-relaxed text-ink"><strong className="block text-sky">What it changed</strong>{change}</p>
            </li>
          ))}
        </ol>
      ))}

      {step(2, 'Next, a document that says what the app must do well, how it is cut into parts, and why. Four goals come first, in order: when two of them conflict, the higher one wins.', (
        <>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {goals.map(([name, what], i) => (
              <li key={name} className={`rise ${box}`}>
                <span aria-hidden="true" className="font-dots text-5xl font-black leading-none text-sky">{i + 1}</span>
                <h4 className="mt-3 text-xl font-bold text-ink">{name}</h4>
                <p className="mt-1 leading-relaxed text-mist">{what}</p>
              </li>
            ))}
          </ol>
          <h4 className={sub}>Three decisions that shape everything</h4>
          <dl className="mt-4 grid gap-x-8 gap-y-5 lg:grid-cols-3">
            {decisions.map(([what, why]) => (
              <div key={what} className="rise border-t-2 border-sky pt-3">
                <dt className="text-xl font-bold text-ink">{what}</dt>
                <dd className="mt-1 leading-relaxed text-mist">{why}</dd>
              </div>
            ))}
          </dl>
          <h4 className={sub}>How the parts fit together</h4>
          {children}
          <Source link={architecture} />
        </>
      ))}

      {step(3, 'I approved the look on mockups before building the screens. On the left the drawing, on the right the finished app, both in French. All the amounts are made up.', (
        <ul className="mt-8 grid gap-x-10 gap-y-12 md:grid-cols-2">
          {screens.map(([file, name, change]) => (
            <li key={file} className="rise">
              <div className="pair">
                {[['mockup', 'Mockup'], ['app', 'Finished app']].map(([kind, label]) => (
                  <figure key={kind}>
                    <img src={`/assets/work/calpay/${file}-${kind}.webp`} width={400} height={857} alt={`${name}: ${label.toLowerCase()}`} loading="lazy" />
                    <figcaption className="mt-3 text-center font-medium text-mist">{label}</figcaption>
                  </figure>
                ))}
              </div>
              <h4 className="mt-3 text-xl font-bold text-ink">{name}</h4>
              <p className="mt-1 leading-relaxed text-mist">{change}</p>
            </li>
          ))}
        </ul>
      ))}

      {step(4, `${phases.length} phases and ${phases.flatMap(([, tasks]) => tasks).length} tasks, all done. Each task has its own list of checks. Open a phase to see its tasks.`, (
        <>
          <ol className="road mt-8 space-y-3">
            {phases.map(([name, tasks], i) => (
              <li key={name} className="rise">
                <details name={`${id}phases`} className="group relative">
                  <summary className="flex min-h-12 items-center gap-4 rounded-2xl pr-3 transition-colors duration-200 hover:bg-sky/10">
                    <span aria-hidden="true" className="grid h-12 w-12 flex-none place-items-center rounded-full border-2 border-sky bg-night font-bold text-sky">{i}</span>
                    <span className="text-xl font-bold text-ink">{name}</span>
                    <span className="ml-auto flex-none text-mist">{tasks.length} {tasks.length > 1 ? 'tasks' : 'task'}</span>
                    <ChevronDown size={20} aria-hidden="true" className="chevron flex-none text-sky transition-transform duration-200" />
                  </summary>
                  <ul className="grid gap-x-8 gap-y-2 py-3 pl-16 sm:grid-cols-2">
                    {tasks.map((t) => <li key={t} className="flex gap-2 leading-relaxed text-mist"><Check size={18} aria-hidden="true" className="mt-1 flex-none text-sky" />{t}</li>)}
                  </ul>
                </details>
              </li>
            ))}
          </ol>
          <Source link={roadmap} />
        </>
      ))}

      {step(5, 'An app that counts money has to be right. These are the results I trust it on.', (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {results.map(([figure, what, how], i) => (
            <li key={what} className={`rise ${box} ${i < 2 ? 'lg:col-span-3' : 'lg:col-span-2'} ${i ? '' : 'sm:col-span-2'}`}>
              <p className="font-dots text-[clamp(3rem,7vw,5rem)] font-black leading-none tracking-[-0.06em] text-sky">{figure}</p>
              <p className="mt-2 text-xl font-bold text-ink">{what}</p>
              <p className="mt-1 leading-relaxed text-mist">{how}</p>
            </li>
          ))}
        </ul>
      ))}

      {step(6, 'Calpay is finished for me, and used by me. It is not on Google Play yet.', (
        <>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {releases.map(([name, what]) => (
              <li key={name} className={`rise ${box}`}>
                <h4 className="flex items-center gap-2 text-xl font-bold text-ink"><Check size={22} aria-hidden="true" className="flex-none text-sky" />{name}</h4>
                <p className="mt-1 leading-relaxed text-mist">{what}</p>
              </li>
            ))}
          </ol>
          <h4 className={sub}>Still to do before Google Play</h4>
          <ul className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {before.map((b) => <li key={b} className="flex items-center gap-3 text-lg text-mist"><span aria-hidden="true" className="h-3 w-3 flex-none rounded-full border-2 border-sky" />{b}</li>)}
          </ul>
        </>
      ))}
    </div>
  );
};
