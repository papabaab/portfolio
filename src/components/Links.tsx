import { ArrowUpRight } from 'lucide-react';
import type { Link } from '../data/work';

export const Links = ({ links, of }: { links: Link[]; of: string }) => (
  <ul className="flex flex-wrap gap-x-6 gap-y-1">
    {links.map((l) => (
      <li key={l.href}>
        <a href={l.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-sky underline decoration-sky/40 underline-offset-[6px] transition-colors duration-200 hover:text-white hover:decoration-white">
          {l.label}<span className="sr-only"> for {of}, opens in a new tab</span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      </li>
    ))}
  </ul>
);
