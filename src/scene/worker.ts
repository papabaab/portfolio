import bold from '@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2?url';
import medium from '@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2?url';
import { createScene, type Page, type Running } from './createScene';

/** From the page: first this, then parts of Page as they change, and pictures of the recording. */
export interface Start { canvas: OffscreenCanvas; page: Page; still: boolean }
/** To the page */
export type Said = { ready: true } | { failed: string } | { sides: [number, number] } | { film: boolean };

// The main scene, away from the page: however busy it is, the page keeps answering.
const say = (m: Said) => postMessage(m);
let page: Page;
let scene: Running | undefined;

const start = async ({ canvas, page: first, still }: Start) => {
  page = first;
  if (!new OffscreenCanvas(1, 1).getContext('webgl2', { failIfMajorPerformanceCaveat: true })) throw new Error('No graphics card');
  // The names printed on the chips are drawn once, so their font has to be there first
  const fonts = (self as unknown as { fonts: FontFaceSet }).fonts;
  await Promise.all([[medium, '600'], [bold, '700']].map(async ([url, weight]) => fonts.add(await new FontFace('Chakra Petch', `url(${url})`, { weight }).load())));
  scene = await createScene(canvas, page, { sides: (...s) => say({ sides: s }), film: (film) => say({ film }) }, still);
  say({ ready: true });
};

onmessage = ({ data }: MessageEvent<Start | Partial<Page> | ImageBitmap>) => {
  if (data instanceof ImageBitmap) scene?.film(data);
  else if ('canvas' in data) start(data).catch((e) => say({ failed: String(e) }));
  else { Object.assign(page, data); scene?.wake(); }
};
