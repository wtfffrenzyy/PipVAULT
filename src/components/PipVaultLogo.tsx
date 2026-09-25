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
    sm: 'text-base font-semibold tracking-tight',
    md: 'text-lg font-bold tracking-tight',
    lg: 'text-xl font-bold tracking-tight',
    xl: 'text-2xl font-bold tracking-tight',
    '2xl': 'text-3xl font-bold tracking-tight',
  };

  if (!showWordmark) {
    return (
      <div className={`font-bold tracking-tight text-white select-none text-base ${className}`}>
        PV
      </div>
    );
  }

  return (
    <div className={`flex items-center select-none ${className}`}>
      <span className={`text-white ${titleSizes[size]}`}>
        PipVault
      </span>
    </div>
  );
};

export const SurgexLogo = PipVaultLogo;
export const FrenzyLogo = PipVaultLogo;

