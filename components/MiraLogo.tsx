'use client';

import React, { useId } from 'react';

interface MiraLogoProps {
  size?: number;
  className?: string;
  withGlow?: boolean;
}

export default function MiraLogo({
  size = 34,
  className = '',
  withGlow = false,
}: MiraLogoProps) {
  const rawId = useId();
  const maskId = `mira-horizon-cut-${rawId.replace(/:/g, '')}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      {withGlow && (
        <span
          className="absolute inset-0 rounded-full bg-emerald-500/20 blur-md pointer-events-none"
          aria-hidden="true"
        />
      )}
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full select-none"
        aria-label="Logo MiraStudio"
      >
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse">
            <rect x="0" y="0" width="100" height="100" fill="#FFFFFF" />
            <rect x="0" y="42.5" width="100" height="14" fill="#000000" />
          </mask>
        </defs>

        {/* Monogramme "M" Ailes Aéronautiques (Bleu Marine Profond #021C42) */}
        <path
          d="M 10 22 L 30 22 C 36 22 39 26 41.5 31.5 L 50 51 L 58.5 31.5 C 61 26 64 22 70 22 L 90 22 C 89 27.5 86.5 29.5 80.5 30 L 87.5 78 L 74.5 78 L 67.5 41.5 L 50 78 L 32.5 41.5 L 25.5 78 L 12.5 78 L 19.5 30 C 13.5 29.5 11 27.5 10 22 Z"
          fill="#021C42"
          mask={`url(#${maskId})`}
        />

        {/* Ligne d'Horizon Artificiel Cockpit (Vert Émeraude #10B981) */}
        <rect x="6" y="46" width="88" height="7" rx="1" fill="#10B981" />
      </svg>
    </div>
  );
}
