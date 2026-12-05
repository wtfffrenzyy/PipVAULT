import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PipVaultCommunityCard } from './PipVaultCommunityCard';

interface CommunityFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRemindLater: () => void;
  onDontShowAgain: () => void;
}

const SWIPE_DISMISS_THRESHOLD_PX = 90;
const EXIT_TRANSITION_MS = 340;

export const CommunityFeedbackModal: React.FC<CommunityFeedbackModalProps> = ({
  isOpen,
  onClose,
  onRemindLater,
  onDontShowAgain,
}) => {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartYRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const dragOffsetRef = useRef(0);

  // Manage enter / exit mount lifecycle so CSS transitions play cleanly
  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setDragOffsetY(0);
      dragOffsetRef.current = 0;
      setIsDragging(false);

      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });

      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    setIsVisible(false);
    const exitTimer = window.setTimeout(() => {
      setShouldRender(false);
      setDragOffsetY(0);
      dragOffsetRef.current = 0;
      setIsDragging(false);
    }, EXIT_TRANSITION_MS);

    return () => window.clearTimeout(exitTimer);
  }, [isOpen]);

  // Lock body scroll & listen for Escape while open
  useEffect(() => {
    if (!shouldRender) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [shouldRender, onClose]);

  const handleGrabPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    activePointerIdRef.current = e.pointerId;
    dragStartYRef.current = e.clientY;
    dragOffsetRef.current = 0;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }
  }, []);

  const handleGrabPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || dragStartYRef.current === null) return;
    const delta = Math.max(0, e.clientY - dragStartYRef.current);
    dragOffsetRef.current = delta;
    setDragOffsetY(delta);
  }, []);

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      const finalOffset = dragOffsetRef.current;

      activePointerIdRef.current = null;
      dragStartYRef.current = null;
      setIsDragging(false);

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore capture release errors
      }

      if (!cancelled && finalOffset > SWIPE_DISMISS_THRESHOLD_PX) {
        dragOffsetRef.current = 0;
        setDragOffsetY(0);
        onClose();
      } else {
        dragOffsetRef.current = 0;
        setDragOffsetY(0);
      }
    },
    [onClose]
  );

  const handleGrabPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => finishDrag(e, false),
    [finishDrag]
  );

  const handleGrabPointerCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => finishDrag(e, true),
    [finishDrag]
  );

  if (typeof document === 'undefined' || !shouldRender) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pv-community-modal-title"
      aria-describedby="pv-community-modal-desc"
      onClick={onClose}
      className={`pv-comm-backdrop${isVisible ? ' pv-comm-backdrop--open' : ''}`}
    >
      <PipVaultCommunityCard
        variant="modal"
        isOpen={isVisible}
        onClose={onClose}
        onRemindLater={onRemindLater}
        onDontShowAgain={onDontShowAgain}
        dragOffsetY={dragOffsetY}
        isDragging={isDragging}
        onGrabPointerDown={handleGrabPointerDown}
        onGrabPointerMove={handleGrabPointerMove}
        onGrabPointerUp={handleGrabPointerUp}
        onGrabPointerCancel={handleGrabPointerCancel}
        titleId="pv-community-modal-title"
        descId="pv-community-modal-desc"
      />
    </div>,
    document.body
  );
};
