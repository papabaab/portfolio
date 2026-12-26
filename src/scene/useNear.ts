import { useRef, type RefObject } from 'react';
import { useInView } from 'framer-motion';

/**
 * True once the visitor gets close to something heavy. A computer then keeps it.
 * Phones and tablets give it up again further away: Safari on an iPhone closes a page that keeps all its 3D scenes.
 */
export function useNear(ref: RefObject<Element>) {
  const close = useInView(ref, { margin: '75% 0px' });
  const around = useInView(ref, { margin: '150% 0px' }); // further out, so a small scroll back and forth does not rebuild it
  const kept = useRef(false);
  kept.current = close || (kept.current && (around || !matchMedia('(pointer: coarse)').matches));
  return kept.current;
}
