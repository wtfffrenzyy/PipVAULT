import React, { useEffect, useRef, useState } from 'react';
import {
  PIPVAULT_COMMUNITY_LINKS,
  CommunityPlatform,
  CommunityPlatformIcon,
} from '../constants/communityLinks';

export interface PipVaultCommunityCardProps {
  variant: 'modal' | 'inline';
  isOpen?: boolean;
  onClose?: () => void;
  onRemindLater?: () => void;
  onDontShowAgain?: () => void;
  dragOffsetY?: number;
  isDragging?: boolean;
  onGrabPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onGrabPointerMove?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onGrabPointerUp?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onGrabPointerCancel?: (e: React.PointerEvent<HTMLDivElement>) => void;
  titleId?: string;
  descId?: string;
}

interface RippleInstance {
  id: number;
  rowId: string;
  x: number;
  y: number;
}

const PLATFORM_ROW_CLASS: Record<CommunityPlatform, string> = {
  telegram: 'pv-comm-tgc',
  discord: 'pv-comm-dsc',
  instagram: 'pv-comm-igc',
};

const PLATFORM_ICON_CLASS: Record<CommunityPlatform, string> = {
  telegram: 'pv-comm-tg',
  discord: 'pv-comm-dc',
  instagram: 'pv-comm-ig',
};

const PLATFORM_ACCENT_COLOR: Record<CommunityPlatform, string> = {
  telegram: '#5cc8f0',
  discord: '#8d93ff',
  instagram: '#ff8aa3',
};

const STORY_BAR_INDICES = [0, 1, 2, 3] as const;

export const PipVaultCommunityCard: React.FC<PipVaultCommunityCardProps> = ({
  variant,
  isOpen = true,
  onClose,
  onRemindLater,
  onDontShowAgain,
  dragOffsetY = 0,
  isDragging = false,
  onGrabPointerDown,
  onGrabPointerMove,
  onGrabPointerUp,
  onGrabPointerCancel,
  titleId,
  descId,
}) => {
  const [inlineEntered, setInlineEntered] = useState(false);
  const [ripples, setRipples] = useState<RippleInstance[]>([]);
  const rippleIdRef = useRef(0);
  const rippleTimersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (variant !== 'inline') return;
    if (!isOpen) {
      setInlineEntered(false);
      return;
    }
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setInlineEntered(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [variant, isOpen]);

  useEffect(() => {
    const timers = rippleTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const handleRowPointerDown = (rowId: string, e: React.PointerEvent<HTMLAnchorElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left);
    const y = Math.round(e.clientY - rect.top);
    const nextId = ++rippleIdRef.current;

    setRipples((prev) => [...prev, { id: nextId, rowId, x, y }]);

    const timerId = window.setTimeout(() => {
      setRipples((prev) => prev.filter((item) => item.id !== nextId));
      rippleTimersRef.current.delete(timerId);
    }, 680);
    rippleTimersRef.current.add(timerId);
  };

  const activeOpen = variant === 'modal' ? isOpen : inlineEntered;

  const cardStyle: React.CSSProperties | undefined =
    variant === 'modal' && (isDragging || dragOffsetY > 0)
      ? ({
          transform: `translate3d(0, ${Math.max(0, dragOffsetY)}px, 0)`,
          transition: isDragging ? 'none' : undefined,
        } as React.CSSProperties)
      : undefined;

  return (
    <div
      className={`pv-comm-card ${
        variant === 'modal' ? 'pv-comm-card--modal pv-popup-surface pv-locked-frost' : 'pv-comm-card--inline'
      }${activeOpen ? ' pv-comm-open' : ''}${isDragging ? ' pv-comm-dragging' : ''}`}
      style={cardStyle}
      onClick={variant === 'modal' ? (e) => e.stopPropagation() : undefined}
    >
      {/* Ambient breathing emerald glows & panning dot grid */}
      <div className="pv-comm-glow" aria-hidden="true" />
      <div className="pv-comm-grid" aria-hidden="true" />

      {/* Mobile bottom-sheet swipe-down grab handle (modal only) */}
      {variant === 'modal' && (
        <div
          className="pv-comm-grab-zone"
          onPointerDown={onGrabPointerDown}
          onPointerMove={onGrabPointerMove}
          onPointerUp={onGrabPointerUp}
          onPointerCancel={onGrabPointerCancel}
          aria-hidden="true"
        >
          <span className="pv-comm-grab" />
        </div>
      )}

      {/* 4 sequential story progress bars */}
      <div className="pv-comm-bars" aria-hidden="true">
        {STORY_BAR_INDICES.map((barIdx) => (
          <div key={barIdx} className="pv-comm-bar">
            <span style={{ '--i': barIdx } as React.CSSProperties} />
          </div>
        ))}
      </div>

      {/* Top brand row + circular close button (modal only) */}
      <div className="pv-comm-head">
        <div className="pv-comm-brand">
          PipVault<span className="pv-comm-dot">.</span>
        </div>
        {variant === 'modal' && onClose && (
          <button
            type="button"
            className="pv-comm-close"
            onClick={onClose}
            aria-label="Close community modal"
            title="Close"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" />
            </svg>
          </button>
        )}
      </div>

      {/* Scrollable inner region for very short viewports */}
      <div className="pv-comm-scroll">
        <div className="pv-comm-body">
          {/* Left column: Equity curve + mint kicker + masked rising headline + lead */}
          <div className="pv-comm-left">
            <svg
              className="pv-comm-curve"
              viewBox="0 0 300 120"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M0 110 C20 108 28 96 48 94 S80 100 98 84 S128 70 148 74 S178 54 198 58 S228 38 248 26 S280 18 300 22"
                pathLength={1}
              />
            </svg>

            <div className="pv-comm-kicker">Community &amp; feedback</div>

            <h1 id={titleId} className="pv-comm-title">
              <span className="pv-comm-line">
                <span style={{ '--d': '0.18s' } as React.CSSProperties}>Help shape</span>
              </span>
              <span className="pv-comm-line">
                <span style={{ '--d': '0.30s' } as React.CSSProperties}>
                  PipVault<span className="pv-comm-dot">.</span>
                </span>
              </span>
            </h1>

            <p id={descId} className="pv-comm-lead">
              We need your support and feedback to keep improving <strong>PipVault</strong> and
              building the features traders actually want. Join our community to share ideas,
              report bugs, and stay updated.
            </p>
          </div>

          {/* Right column: 4 interactive ripple link rows */}
          <div className="pv-comm-links">
            {PIPVAULT_COMMUNITY_LINKS.map((item, idx) => {
              const rowRipples = ripples.filter((r) => r.rowId === item.id);
              const rowClass = PLATFORM_ROW_CLASS[item.platform];
              const icoClass = PLATFORM_ICON_CLASS[item.platform];
              const accentColor = PLATFORM_ACCENT_COLOR[item.platform];

              return (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onPointerDown={(e) => handleRowPointerDown(item.id, e)}
                  className={`pv-comm-row ${rowClass}`}
                  style={
                    {
                      '--i': idx,
                      '--c': accentColor,
                    } as React.CSSProperties
                  }
                >
                  <span
                    className={`pv-comm-ico ${icoClass}`}
                    style={{ '--i': idx } as React.CSSProperties}
                    aria-hidden="true"
                  >
                    <CommunityPlatformIcon platform={item.platform} className="pv-comm-ico-svg" />
                  </span>

                  <span className="pv-comm-row-text">
                    <span className="pv-comm-row-title">{item.label}</span>
                    <span className="pv-comm-row-sub">{item.sublabel}</span>
                  </span>

                  <span className="pv-comm-arrow" aria-hidden="true">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3.5 8H12.5" />
                      <path d="M8.5 4L12.5 8L8.5 12" />
                    </svg>
                  </span>

                  {rowRipples.map((rip) => (
                    <span
                      key={rip.id}
                      className="pv-comm-rip"
                      aria-hidden="true"
                      style={
                        {
                          '--x': `${rip.x}px`,
                          '--y': `${rip.y}px`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </a>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer actions (modal only) */}
      {variant === 'modal' && (
        <div className="pv-comm-foot">
          <button
            type="button"
            className="pv-comm-foot-btn pv-comm-foot-btn--later"
            onClick={onRemindLater}
          >
            Remind me later
          </button>
          <button
            type="button"
            className="pv-comm-foot-btn pv-comm-foot-btn--never"
            onClick={onDontShowAgain}
          >
            Don&apos;t show again
          </button>
        </div>
      )}
    </div>
  );
};
