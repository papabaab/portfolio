import { Tool, tools } from '../data/tools';

export const Logo = ({ tool }: { tool: Tool }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill={tools[tool].colour}><path d={tools[tool].path} /></svg>
);

export const ToolList = ({ used }: { used: Tool[] }) => (
  <ul className="flex flex-wrap gap-3">
    {used.map((t) => (
      <li key={t} className="flex items-center gap-3 rounded-2xl border border-sky/25 bg-sky/10 p-2 pr-4 font-semibold text-ink">
        <span className="logo"><Logo tool={t} /></span>{tools[t].name}
      </li>
    ))}
  </ul>
);
