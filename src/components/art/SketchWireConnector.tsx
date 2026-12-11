import type { SVGProps } from 'react';

export type SketchWireVariant = 'vertical' | 'horizontal';
export type SketchWireAccent = 'coral' | 'mint' | 'periwinkle';

export interface SketchWireConnectorProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  variant?: SketchWireVariant;
  accent?: SketchWireAccent;
  animated?: boolean;
  className?: string;
}

const ACCENT_COLORS: Record<SketchWireAccent, string> = {
  coral: '#FF6B5B',
  mint: '#2EC4B6',
  periwinkle: '#6C8CFF',
};

export function SketchWireConnector({
  variant = 'vertical',
  accent = 'periwinkle',
  animated = true,
  className = '',
  ...rest
}: SketchWireConnectorProps) {
  const accentHex = ACCENT_COLORS[accent];

  if (variant === 'horizontal') {
    return (
      <svg
        data-testid="sketch-wire"
        data-variant="horizontal"
        width="88"
        height="36"
        viewBox="0 0 88 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 overflow-visible ${className}`.trim()}
        {...rest}
      >
        {/* Double pencil echo */}
        <path
          d="M 4 19 C 18 11, 28 27, 42 18 C 52 11, 56 26, 68 18 L 78 18"
          stroke="#5C6475"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.35"
          transform="translate(0, 1.8)"
        />
        {/* Main ink wire */}
        <path
          d="M 4 18 C 18 9, 28 26, 42 18 C 51 12, 57 25, 68 18 L 79 18"
          stroke="#1F2430"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Animated signal pulse */}
        <path
          d="M 4 18 C 18 9, 28 26, 42 18 C 51 12, 57 25, 68 18 L 79 18"
          stroke={accentHex}
          strokeWidth="2"
          strokeLinecap="round"
          className={animated ? 'animate-wire-pulse' : undefined}
        />
        {/* Accent connector bead */}
        <circle
          cx="42"
          cy="18"
          r="3.2"
          fill={accentHex}
          stroke="#1F2430"
          strokeWidth="1.8"
        />
        {/* Hand-drawn arrowhead */}
        <path
          d="M 72 11 Q 78 15 82 18 Q 77 21 71 25"
          stroke="#1F2430"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      data-testid="sketch-wire"
      data-variant="vertical"
      width="44"
      height="64"
      viewBox="0 0 44 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 overflow-visible ${className}`.trim()}
      {...rest}
    >
      {/* Faint pencil echo */}
      <path
        d="M 23 4 C 13 15, 31 24, 21 34 C 14 41, 29 46, 22 55"
        stroke="#5C6475"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.35"
        transform="translate(1.5, 0.5)"
      />
      {/* Main coiled wire */}
      <path
        d="M 22 4 C 12 14, 32 23, 21 33 C 14 40, 29 45, 22 56"
        stroke="#1F2430"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Animated signal pulse */}
      <path
        d="M 22 4 C 12 14, 32 23, 21 33 C 14 40, 29 45, 22 56"
        stroke={accentHex}
        strokeWidth="2"
        strokeLinecap="round"
        className={animated ? 'animate-wire-pulse' : undefined}
      />
      {/* Little coil highlight bead */}
      <circle
        cx="21"
        cy="33"
        r="3.2"
        fill={accentHex}
        stroke="#1F2430"
        strokeWidth="1.8"
      />
      {/* Hand-drawn downward arrowhead */}
      <path
        d="M 14 49 Q 19 54 22 59 Q 25 54 30 49"
        stroke="#1F2430"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
