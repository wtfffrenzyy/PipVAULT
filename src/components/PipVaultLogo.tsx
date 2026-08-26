import React from 'react';

export interface PipVaultLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
  animate?: boolean;
}

export const PipVaultLogo: React.FC<PipVaultLogoProps> = ({
  size = 'md',
  showWordmark = true,
  subtitle = 'PRO TRADING VAULT',
  className = '',
  animate = false,
}) => {
  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16',
    '2xl': 'w-20 h-20',
  };

  const titleSizes = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-xl',
    xl: 'text-3xl',
    '2xl': 'text-4xl',
  };

  const subtitleSizes = {
    sm: 'text-[8.5px] tracking-[0.2em]',
    md: 'text-[9.5px] tracking-[0.25em]',
    lg: 'text-xs tracking-[0.3em]',
    xl: 'text-sm tracking-[0.35em]',
    '2xl': 'text-base tracking-[0.4em]',
  };

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      {/* Clean Geometric Logo Mark - Secure Pip Vault with Ascending Node */}
      <div className={`relative ${iconSizes[size]} shrink-0 flex items-center justify-center`}>
        <svg
          viewBox="0 0 100 100"
          className={`w-full h-full relative z-10 ${animate ? 'hover:scale-105 transition-transform duration-300' : ''}`}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* Primary Vault Emerald-Cyan Gradient */}
            <linearGradient id="pvGradEmerald" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="50%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>

            {/* Glowing Accent Gradient */}
            <linearGradient id="pvGradIndigo" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="50%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>

            {/* Shield Radial Glow */}
            <radialGradient id="pvShieldGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Background Rounded Vault Shield */}
          <rect
            x="8"
            y="8"
            width="84"
            height="84"
            rx="22"
            fill="#0b0f19"
            className="dark:fill-[#080c14]"
            stroke="url(#pvGradEmerald)"
            strokeWidth="2.5"
          />

          {/* Subtle Precision Grid Radial */}
          <circle cx="50" cy="50" r="34" fill="url(#pvShieldGlow)" />

          {/* Vault Outer Wheel Ring */}
          <circle
            cx="50"
            cy="50"
            r="26"
            stroke="#6366f1"
            strokeWidth="2"
            strokeDasharray="4 3"
            opacity="0.6"
          />

          {/* Vault Locking Bolt Nodes */}
          <circle cx="50" cy="24" r="3" fill="#10b981" />
          <circle cx="50" cy="76" r="3" fill="#6366f1" />
          <circle cx="24" cy="50" r="3" fill="#06b6d4" />
          <circle cx="76" cy="50" r="3" fill="#10b981" />

          {/* Center Stylized "P" & Ascending Candlestick Pip Vector */}
          <path
            d="M38 72V28H54C62 28 67 33 67 40C67 47 62 52 54 52H46V72H38Z"
            fill="url(#pvGradEmerald)"
          />
          {/* Inner P Counter / Vault Core */}
          <path
            d="M46 36V44H53C56 44 58.5 42.5 58.5 40C58.5 37.5 56 36 53 36H46Z"
            fill="#080c14"
          />

          {/* Ascending Pip Spark */}
          <circle cx="68" cy="30" r="3.5" fill="#38bdf8" />
          <circle cx="68" cy="30" r="1.5" fill="#ffffff" />
        </svg>
      </div>

      {/* Modern Wordmark */}
      {showWordmark && (
        <div className="flex flex-col text-left justify-center">
          <div className="flex items-center leading-none">
            <span
              className={`font-black ${titleSizes[size]} tracking-tight text-slate-900 dark:text-white transition-colors`}
            >
              Pip
            </span>
            <span
              className={`font-black ${titleSizes[size]} tracking-wider bg-gradient-to-r from-emerald-500 via-teal-400 to-indigo-500 bg-clip-text text-transparent transition-colors`}
            >
              VAULT
            </span>
          </div>

          {subtitle && (
            <span
              className={`font-bold ${subtitleSizes[size]} text-emerald-600 dark:text-emerald-400 uppercase mt-1 leading-none transition-colors`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export const SurgexLogo = PipVaultLogo;
export const FrenzyLogo = PipVaultLogo;
