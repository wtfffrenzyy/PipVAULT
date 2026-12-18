import { useId } from 'react';

interface FestiveBrandWordmarkProps {
  dotClassName?: string;
  showSantaHat?: boolean;
}

/**
 * Landing-scoped PipVault. wordmark with an optional festive Santa cap
 * perched cleanly on the top-left of the "P" without shifting baseline alignment.
 */
export function FestiveBrandWordmark({
  dotClassName = 'text-[#059669] dark:text-[#10B981]',
  showSantaHat = true,
}: FestiveBrandWordmarkProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `pvSantaCapRed-${uid}`;

  return (
    <span className="inline-flex items-baseline leading-none">
      <span className="relative inline-block">
        {showSantaHat && (
          <svg
            aria-hidden="true"
            viewBox="0 0 64 64"
            className="pointer-events-none select-none absolute -top-[0.44em] -left-[0.30em] w-[0.94em] h-[0.94em] rotate-[-18deg] drop-shadow-[0_3px_8px_rgba(0,0,0,0.48)]"
            fill="none"
          >
            {/* Classic crimson felt cone tilted left */}
            <path
              d="M16 42 C18 22, 32 10, 48 16 C44 26, 46 34, 50 42 Z"
              fill={`url(#${gradId})`}
            />
            {/* Curled tail drooping off the side */}
            <path
              d="M19 19 C11 20, 7 27, 11 33 C14 29, 17 27, 22 27 Z"
              fill="#B91C1C"
            />
            {/* Fluffy white fur brim */}
            <rect x="13" y="38" width="40" height="11" rx="5.5" fill="#F8FAFC" />
            <rect x="15" y="39" width="36" height="4" rx="2" fill="#FFFFFF" opacity="0.9" />
            {/* Fluffy pom-pom */}
            <circle cx="10" cy="33" r="5.5" fill="#F8FAFC" />
            <circle cx="9.2" cy="31.5" r="2.4" fill="#FFFFFF" opacity="0.95" />
            <defs>
              <linearGradient
                id={gradId}
                x1="18"
                y1="12"
                x2="48"
                y2="42"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#EF4444" />
                <stop offset="65%" stopColor="#DC2626" />
                <stop offset="100%" stopColor="#991B1B" />
              </linearGradient>
            </defs>
          </svg>
        )}
        <span>P</span>
      </span>
      <span>ipVault</span>
      <span className={dotClassName}>.</span>
    </span>
  );
}
