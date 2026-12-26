import { jobs } from './experience';
import { Tool, tools } from './tools';
import { moreWork, projects } from './work';

/** One key of the keyboard: a logo, or a word where the skill has no logo. wide: in key widths. */
export interface Key { name: string; tool?: Tool; word?: string; wide?: number }
const key = (tool: Tool, wide = 1, name: string = tools[tool].name): Key => ({ tool, wide, name });

/** Four blocks of the keyboard, ROWS rows each. across: key widths per row. */
export const ROWS = 4;
export const skills: { title: string; across: number; keys: Key[] }[] = [
  {
    title: 'What I do best', across: 4,
    keys: [
      key('flutter', 2), key('angular', 2),
      key('typescript', 2), key('dart'), { name: 'BLoC', word: 'BLoC' },
      key('android', 1, 'Native Android'), key('kotlin'), key('java'), key('ionic'),
      key('xcode'), key('sqlite'), key('appstore', 1, 'Publishing to the App Store'), key('play', 1, 'Publishing to Google Play'),
    ],
  },
  {
    title: 'What I use often', across: 3,
    keys: [
      key('react', 2), key('javascript'),
      key('html'), key('scss', 1, 'CSS and SCSS'), key('tailwind'),
      key('three'), key('gsap'), key('git'),
      key('firebase'), key('figma'), key('postman'),
    ],
  },
  {
    title: 'What I’m sharpening', across: 3,
    keys: [
      key('spring', 2), key('laravel'),
      key('nest'), key('node'), key('express'),
      key('graphql'), key('postgres'), key('mysql'),
      key('mongo'), key('docker'), key('actions'),
    ],
  },
  {
    title: 'How I work with AI', across: 3,
    keys: [
      { name: 'Coding agents', word: 'agents', wide: 2 }, { name: 'Skills', word: 'skills' },
      { name: 'Connectors', word: 'connectors', wide: 2 }, { name: 'Plugins', word: 'plugins' },
      key('mcp', 2), { name: 'Prompt engineering', word: 'prompt' },
      key('gemini', 2, 'Gemini API'), { name: 'Context engineering', word: '{ }' },
    ],
  },
];

/** Work that has no card of its own on the page. The course project is public on GitHub. */
const elsewhere: { name: string; tools: Tool[] }[] = [
  { name: 'Lycée de Dakar (course project)', tools: ['express', 'graphql', 'html', 'mongo', 'nest', 'node', 'scss', 'tailwind'] },
  { name: 'this website', tools: ['html', 'react', 'tailwind', 'three'] },
];

/** Tools behind the apps that their own cards do not list. */
const kairos = ['BLoC', 'Xcode', 'JavaScript', 'Git'];

/** Where a tool was used, from the projects first and then the jobs. */
export const usedIn = ({ tool, name }: Key) => {
  if (tool === 'postman') return 'Used in almost all my projects, including KAIROS, iveez and RV-ACD';
  if (kairos.includes(name)) return `Used in KAIROS Mobile, KAIROS Admin Tablet, KAIROS Go${name === 'BLoC' ? ', RV-ACD Mobile' : ''}`;
  if (!tool) return '';
  const store = { appstore: 'App Store', play: 'Google Play' }[tool as string];
  if (store) return `Published there: ${[...projects, ...moreWork].filter((p) => p.links?.some((l) => l.label === store)).map((p) => p.name).join(', ')}`;
  const found = [...[...projects, ...moreWork].filter(({ details: d }) => d && (d.also?.includes(tool) || d.layers.some((l) => l.tools.includes(tool)))), ...elsewhere.filter((e) => e.tools.includes(tool))].map((p) => p.name);
  if (found.length) return `Used in ${found.join(', ')}`;
  const at = jobs.filter((j) => j.tools.includes(tool)).map((j) => j.company);
  return at.length ? `Used at ${at.join(', ')}` : '';
};
