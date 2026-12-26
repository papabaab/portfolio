import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const links = [
  ['Story', '#story'],
  ['Work', '#work'],
  ['Experience', '#experience'],
  ['Skills', '#skills'],
  ['About', '#about'],
  ['Contact', '#contact'],
];

/** Sunlight or moonlight over the whole page. index.html sets it before the first paint. */
const ThemeButton = () => {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const Icon = dark ? Sun : Moon;
  const change = () => {
    document.documentElement.classList.toggle('dark', !dark);
    try { localStorage.theme = dark ? 'light' : 'dark'; } catch { /* private window: the choice lasts for this visit */ }
    setDark(!dark);
  };
  return (
    <button type="button" onClick={change} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} className="grid h-12 w-12 place-items-center rounded-full text-ink transition-colors duration-200 hover:bg-ink/10 active:scale-95">
      <Icon size={20} aria-hidden="true" />
    </button>
  );
};

export const SiteHeader = () => (
  <header className="absolute inset-x-0 top-0 z-20">
    <div className="mx-auto flex max-w-[1360px] items-center justify-between px-5 py-5 md:px-10 md:py-7">
      <a href="#home" aria-label="Papa Amadou Diallo, home">
        <img src="/assets/je-noir-blanc.png" alt="" width={48} height={48} className="h-12 w-12 rounded-full" />
      </a>
      <div className="flex items-center gap-7 rounded-full bg-[rgb(var(--shade)/.72)] p-1.5 ring-1 ring-ink/10 backdrop-blur-md md:pl-7">
        <nav aria-label="Main" className="hidden gap-7 md:flex">
          {links.map(([label, href]) => (
            <a key={href} href={href} className="py-2 font-semibold text-ink underline-offset-8 hover:underline">
              {label}
            </a>
          ))}
        </nav>
        <ThemeButton />
      </div>
    </div>
  </header>
);
