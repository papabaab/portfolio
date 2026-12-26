import { useRef } from 'react';
import { useInView, useMotionTemplate, useReducedMotion, useScroll, useTransform } from 'framer-motion';

/** Text that glides in from its side of the page as it is scrolled into view. */
export const useSlide = (side: -1 | 1) => {
  const ref = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const active = useInView(ref, { amount: 0.2, once: true });
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'start 0.65'] });
  const slide = useTransform(scrollYProgress, [0, 1], [side * -90, 0]);
  const transform = useMotionTemplate`translateX(calc(${slide}px * var(--swing)))`;
  return { ref, active, style: still ? undefined : { transform, opacity: scrollYProgress } };
};
