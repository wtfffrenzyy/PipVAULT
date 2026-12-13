import React, { useCallback } from 'react';
import { motion, HTMLMotionProps } from 'motion/react';
import { EASE_SILK } from '../utils/motionVariants';

interface SpotlightCardProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  className?: string;
  spotlight?: boolean;
  interactive?: boolean;
}

/**
 * Monolith Silk surface with zero-re-render pointer-following radial sheen.
 * Updates element-scoped CSS variables directly on pointer move for 60fps polish.
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = React.memo(
  ({
    children,
    className = '',
    spotlight = true,
    interactive = false,
    onPointerMove,
    ...rest
  }) => {
    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (spotlight) {
          const rect = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty('--spotlight-x', `${e.clientX - rect.left}px`);
          e.currentTarget.style.setProperty('--spotlight-y', `${e.clientY - rect.top}px`);
        }
        onPointerMove?.(e);
      },
      [spotlight, onPointerMove]
    );

    return (
      <motion.div
        onPointerMove={handlePointerMove}
        whileHover={interactive ? { y: -2 } : undefined}
        transition={{ duration: 0.18, ease: EASE_SILK }}
        className={`pv-glass-card pv-roundable-card glass-card ${interactive ? 'glass-card-interactive' : ''} ${spotlight ? 'spotlight-card' : ''} ${className}`}
        {...rest}
      >
        {children}
      </motion.div>
    );
  }
);
