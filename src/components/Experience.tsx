import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { Job, jobs } from '../data/experience';
import { Backdrop } from './Backdrop';
import { Decode } from './Decode';
import { ToolList } from './ToolList';
import { useSlide } from './useSlide';

/** The company names are marked on the metal in the page's own font, so it has to be there first. */
const cable = () => Promise.all([import('../scene/cable'), document.fonts.load('900 100px "Doto Variable"')]).then(([m]) => m.createCable);

/** The empty box is where the scene puts this job's repeater. */
const JobRow = ({ job, side, now }: { job: Job; side: -1 | 1; now: boolean }) => {
  const text = useSlide(side);
  return (
    <li className="grid items-center [--swing:.35] lg:grid-cols-12 lg:gap-x-10 lg:[--swing:.4] xl:[--swing:1]">
      <div data-node={job.company} data-year={job.from} className={`h-60 md:h-[22rem] ${now ? 'lg:h-[30rem]' : 'lg:h-[23rem]'} lg:col-span-6 ${side > 0 ? 'lg:order-2' : ''}`} />
      <motion.div ref={text.ref} style={text.style} className="veil mr-6 lg:col-span-6 lg:mr-0">
        <h3 className={`text-pretty font-bold leading-tight tracking-[-0.015em] text-ink ${now ? 'text-[clamp(1.75rem,3vw,2.75rem)]' : 'text-[clamp(1.5rem,2.4vw,2.125rem)]'}`}>
          <span className={`mb-2 flex flex-wrap items-center gap-x-[.3em] gap-y-3 font-dots font-black leading-[0.95] tracking-[-0.045em] text-sky ${now ? 'text-[clamp(3rem,6.4vw,6rem)]' : 'text-[clamp(2.25rem,4.2vw,4rem)]'}`}><Decode active={text.active}>{job.company}</Decode>
            {job.logo && <img src={`/assets/companies/${job.logo}`} alt="" width={100} height={100} loading="lazy" className="h-[.72em] w-auto rounded-[.16em] bg-white shadow-lg shadow-black/20" />}
          </span>
          {job.role}
        </h3>
        <p className="mt-3 text-lg font-medium text-mist/80">{job.when}</p>
        <p className="mt-4 max-w-[60ch] text-lg leading-relaxed text-mist">{job.text}</p>
        <div className="mt-6"><ToolList used={job.tools} /></div>
      </motion.div>
    </li>
  );
};

export const Experience = () => {
  const title = useRef<HTMLHeadingElement>(null);
  const active = useInView(title, { amount: 0.5, once: true });
  return (
    <section id="experience" aria-labelledby="experience-title" className="work deep">
      <Backdrop load={cable} />
      <div className="relative mx-auto max-w-[1360px] px-5 pb-32 pt-24 md:px-10 lg:pt-32">
        <h2 ref={title} id="experience-title" className="relative z-10 text-[clamp(3rem,8vw,7.5rem)] font-bold leading-[0.95] tracking-[-0.03em] text-ink"><Decode active={active}>Experience</Decode></h2>
        <ol className="mt-10 space-y-20 lg:space-y-24">
          {jobs.map((j, i) => <JobRow key={j.company} job={j} side={i % 2 ? -1 : 1} now={!i} />)}
        </ol>
      </div>
    </section>
  );
};
