/**
 * Draws every frame while the section is on screen and no dialog covers it.
 * With reduced motion it draws only when something changes: size, theme and, with follow, the scroll.
 */
export function live(section: HTMLElement, still: boolean, resize: () => void, draw: (dt: number) => void, follow = false) {
  let raf = 0;
  let visible = false;
  let before = 0;
  const loop = (now: number) => {
    raf = visible ? requestAnimationFrame(loop) : 0;
    if (!document.querySelector('dialog[open]')) draw(Math.min(0.05, (now - before) / 1000 || 0.016));
    before = now;
  };
  const again = () => { if (still && visible) draw(0.016); };
  const once = () => { resize(); again(); };
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (still) again(); else if (visible && !raf) { before = 0; raf = requestAnimationFrame(loop); }
  });
  const size = new ResizeObserver(once);
  const theme = new MutationObserver(again);
  resize();
  io.observe(section);
  size.observe(section);
  theme.observe(document.documentElement, { attributeFilter: ['class'] });
  addEventListener('resize', once);
  if (still && follow) addEventListener('scroll', again, { passive: true });

  return () => {
    visible = false;
    cancelAnimationFrame(raf);
    io.disconnect();
    size.disconnect();
    theme.disconnect();
    removeEventListener('resize', once);
    removeEventListener('scroll', again);
  };
}
