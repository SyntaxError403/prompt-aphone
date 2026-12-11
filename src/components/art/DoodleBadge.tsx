import type { ReactElement } from 'react';

export type DoodleBadgeKind =
  | 'image'
  | 'text'
  | 'web_snapshot'
  | 'twist'
  | 'solo'
  | 'team'
  | 'crown';

export type DoodleBadgeSize = 'sm' | 'md' | 'lg';

export interface DoodleBadgeProps {
  kind: DoodleBadgeKind;
  label?: string;
  size?: DoodleBadgeSize;
  className?: string;
}

const ICON_PX: Record<DoodleBadgeSize, number> = {
  sm: 18,
  md: 24,
  lg: 32,
};

const PILL_STYLES: Record<DoodleBadgeKind, string> = {
  image: 'bg-[#FF6B5B]/15 text-[#1F2430] border-[#1F2430]',
  text: 'bg-[#2EC4B6]/15 text-[#1F2430] border-[#1F2430]',
  web_snapshot: 'bg-[#6C8CFF]/15 text-[#1F2430] border-[#1F2430]',
  twist: 'bg-[#FFD166]/35 text-[#1F2430] border-[#1F2430]',
  solo: 'bg-[#6C8CFF]/15 text-[#1F2430] border-[#1F2430]',
  team: 'bg-[#2EC4B6]/15 text-[#1F2430] border-[#1F2430]',
  crown: 'bg-[#FFD166]/45 text-[#1F2430] border-[#1F2430]',
};

function renderIconPaths(kind: DoodleBadgeKind): ReactElement {
  switch (kind) {
    case 'image':
      return (
        <g>
          {/* Sketchy polaroid frame */}
          <path
            d="M 4 5 Q 16 3.5 28 5 Q 29 16 28 27 Q 16 28.5 4 27 Q 3 16 4 5 Z"
            fill="#FFFDF8"
            stroke="#1F2430"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect
            x="6.5"
            y="7.5"
            width="19"
            height="13.5"
            rx="2"
            fill="#FFD166"
            fillOpacity="0.45"
            stroke="#1F2430"
            strokeWidth="1.6"
          />
          {/* Sun & rolling sketch hills */}
          <circle cx="11.5" cy="12" r="2.2" fill="#FF6B5B" stroke="#1F2430" strokeWidth="1.4" />
          <path
            d="M 7 19.5 Q 12 14 16.5 18 Q 20 15.5 25 19.5"
            fill="#2EC4B6"
            stroke="#1F2430"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'text':
      return (
        <g>
          {/* Notepaper sheet */}
          <path
            d="M 5 5 Q 14 4 23 5 L 25 26 Q 15 28 5 26 Z"
            fill="#FFFDF8"
            stroke="#1F2430"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Scribbled text lines */}
          <path
            d="M 9 11 Q 14 10 19 11 M 9 15.5 Q 15 16.5 20 15.5 M 9 20 Q 13 19.5 16 20"
            stroke="#5C6475"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Hand-drawn pencil across corner */}
          <path
            d="M 19 21 L 27 8 L 29.5 10 L 21.5 23 L 18 24 Z"
            fill="#2EC4B6"
            stroke="#1F2430"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'web_snapshot':
      return (
        <g>
          {/* Mini browser card */}
          <path
            d="M 3.5 6 Q 16 4.5 28.5 6 Q 29.5 16 28.5 26 Q 16 27.5 3.5 26 Q 2.5 16 3.5 6 Z"
            fill="#FFFDF8"
            stroke="#1F2430"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M 4 11 L 28 11" stroke="#1F2430" strokeWidth="1.8" />
          <circle cx="7.5" cy="8.2" r="1.1" fill="#FF6B5B" />
          <circle cx="11" cy="8.2" r="1.1" fill="#FFD166" />
          <circle cx="14.5" cy="8.2" r="1.1" fill="#2EC4B6" />
          {/* Interactive lightning/spark inside */}
          <path
            d="M 17 13.5 L 12.5 19 H 16.5 L 15 24 L 20.5 18 H 16.5 Z"
            fill="#6C8CFF"
            stroke="#1F2430"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'twist':
      return (
        <g>
          {/* Tilted modifier card */}
          <path
            d="M 7 5 L 25 4 Q 27 16 25 27 L 7 28 Q 5 16 7 5 Z"
            fill="#FFD166"
            stroke="#1F2430"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Playful lightning/starburst */}
          <path
            d="M 16 9 L 17.8 13.8 L 22.5 15 L 18.2 17.6 L 19 22.5 L 15.6 19.2 L 11.2 21.5 L 13 17 L 9.5 14 L 14.2 13.5 Z"
            fill="#FF6B5B"
            stroke="#1F2430"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'solo':
      return (
        <g>
          {/* Cute single tin can / person */}
          <path
            d="M 9 11 Q 16 12.5 23 11 L 22 25 Q 16 27.5 10 25 Z"
            fill="#6C8CFF"
            stroke="#1F2430"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <ellipse
            cx="16"
            cy="10"
            rx="7"
            ry="2.6"
            fill="#FFFDF8"
            stroke="#1F2430"
            strokeWidth="2"
          />
          <circle cx="13.5" cy="17" r="1.2" fill="#1F2430" />
          <circle cx="18.5" cy="17" r="1.2" fill="#1F2430" />
          <path
            d="M 13.5 20.5 Q 16 22.8 18.5 20.5"
            stroke="#1F2430"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </g>
      );
    case 'team':
      return (
        <g>
          {/* Two little team cans side by side */}
          <path
            d="M 4 12 L 14 12 L 13.5 25 Q 9 27 4.5 25 Z"
            fill="#FF6B5B"
            stroke="#1F2430"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <ellipse cx="9" cy="11.5" rx="5" ry="2" fill="#FFFDF8" stroke="#1F2430" strokeWidth="1.8" />
          <path
            d="M 18 12 L 28 12 L 27.5 25 Q 23 27 18.5 25 Z"
            fill="#2EC4B6"
            stroke="#1F2430"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <ellipse cx="23" cy="11.5" rx="5" ry="2" fill="#FFFDF8" stroke="#1F2430" strokeWidth="1.8" />
          {/* Little connecting arch */}
          <path
            d="M 11 8 Q 16 3 21 8"
            stroke="#1F2430"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      );
    case 'crown':
      return (
        <g>
          <path
            d="M 4.5 23 L 6 10 L 12 16 L 16 7 L 20 16 L 26 10 L 27.5 23 Q 16 25.5 4.5 23 Z"
            fill="#FFD166"
            stroke="#1F2430"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="6" cy="9.5" r="1.6" fill="#FF6B5B" stroke="#1F2430" strokeWidth="1.2" />
          <circle cx="16" cy="6.5" r="1.8" fill="#6C8CFF" stroke="#1F2430" strokeWidth="1.2" />
          <circle cx="26" cy="9.5" r="1.6" fill="#2EC4B6" stroke="#1F2430" strokeWidth="1.2" />
        </g>
      );
  }
}

export function DoodleBadge({
  kind,
  label,
  size = 'md',
  className = '',
}: DoodleBadgeProps) {
  const px = ICON_PX[size];

  const svg = (
    <svg
      width={px}
      height={px}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={Boolean(label)}
      aria-label={label ? undefined : kind}
      role={label ? undefined : 'img'}
      className="shrink-0 overflow-visible"
    >
      {renderIconPaths(kind)}
    </svg>
  );

  if (!label) {
    return (
      <span
        data-testid={`doodle-badge-${kind}`}
        className={`inline-flex items-center justify-center ${className}`.trim()}
      >
        {svg}
      </span>
    );
  }

  return (
    <span
      data-testid={`doodle-badge-${kind}`}
      className={`inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5 text-xs font-semibold shadow-[2px_2px_0_#1F2430] ${PILL_STYLES[kind]} ${className}`.trim()}
    >
      {svg}
      <span>{label}</span>
    </span>
  );
}
