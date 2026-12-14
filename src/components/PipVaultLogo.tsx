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
  className = '',
}) => {
  const titleSizes = {
    sm: 'text-base font-bold tracking-tight',
    md: 'text-[18px] font-bold tracking-tight',
    lg: 'text-xl font-bold tracking-tight',
    xl: 'text-2xl font-bold tracking-tight',
    '2xl': 'text-3xl font-bold tracking-tight',
  };

  if (!showWordmark) {
    return (
      <div className={`pv-brand-wordmark font-display font-bold tracking-tight text-[#0b1310] dark:text-white select-none text-base ${className}`}>
        PV<span className="text-[var(--acc)]">.</span>
      </div>
    );
  }

  return (
    <div className={`flex items-center select-none ${className}`}>
      <span className={`pv-brand-wordmark font-display text-[#0b1310] dark:text-white ${titleSizes[size]}`}>
        PipVault<span className="text-[var(--acc)]">.</span>
      </span>
    </div>
  );
};

export const SurgexLogo = PipVaultLogo;
export const FrenzyLogo = PipVaultLogo;
