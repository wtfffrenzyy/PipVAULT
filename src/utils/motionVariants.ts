import { Variants, Transition } from 'motion/react';

export const EASE_OBSIDIAN: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const EASE_SILK: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SPRING_SNAPPY: Transition = {
  duration: 0.19,
  ease: EASE_SILK,
};

export const SPRING_SMOOTH: Transition = {
  duration: 0.22,
  ease: EASE_SILK,
};

export const SPRING_GENTLE: Transition = {
  duration: 0.24,
  ease: EASE_SILK,
};

export const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.02,
      delayChildren: 0,
    },
  },
};

export const itemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.2,
      ease: EASE_SILK,
    },
  },
};

export const gridItemVariants: Variants = {
  hidden: { opacity: 0, y: 6, scale: 0.985 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.18,
      ease: EASE_SILK,
    },
  },
};

export const pageTransitionVariants: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.18,
      ease: EASE_SILK,
    },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: {
      duration: 0.13,
      ease: EASE_SILK,
    },
  },
};

export const modalBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.16, ease: EASE_SILK } },
  exit: { opacity: 0, transition: { duration: 0.14, ease: EASE_SILK } },
};

export const modalPanelVariants: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.2, ease: EASE_SILK },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: 6,
    transition: { duration: 0.16, ease: EASE_SILK },
  },
};
