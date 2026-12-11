import type { ReactNode } from 'react';

export type PencilFrameAccent = 'coral' | 'mint' | 'periwinkle' | 'sunshine';

export interface PencilFrameProps {
  children: ReactNode;
  caption?: string;
  accent?: PencilFrameAccent;
  className?: string;
}

const TAPE_COLORS: Record<PencilFrameAccent, string> = {
  coral: '#FF6B5B',
  mint: '#2EC4B6',
  periwinkle: '#6C8CFF',
  sunshine: '#FFD166',
};

export function PencilFrame({
  children,
  caption,
  accent = 'sunshine',
  className = '',
}: PencilFrameProps) {
  const tapeColor = TAPE_COLORS[accent];

  return (
    <div
      data-testid="pencil-frame"
      className={`relative bg-[#FFFDF8] p-4 sm:p-5 shadow-[4px_4px_0_#1F2430] ${className}`.trim()}
      style={{
        borderRadius: '16px 20px 18px 22px / 20px 16px 22px 18px',
      }}
    >
      {/* Hand-drawn double-stroke SVG border */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 260"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        {/* Outer bold ink stroke */}
        <path
          d="M 10 8 Q 200 4 391 9 Q 396 130 391 251 Q 200 256 9 252 Q 4 130 10 8 Z"
          fill="none"
          stroke="#1F2430"
          strokeWidth="2.4"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {/* Inner secondary pencil echo */}
        <path
          d="M 15 13 Q 205 10 386 14 Q 390 132 386 247 Q 198 250 14 247 Q 10 128 15 13 Z"
          fill="none"
          stroke="#5C6475"
          strokeWidth="1.2"
          strokeDasharray="6 4"
          opacity="0.55"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* Top-left masking-tape doodle */}
      <svg
        aria-hidden="true"
        width="56"
        height="24"
        viewBox="0 0 56 24"
        fill="none"
        className="pointer-events-none absolute -top-2.5 -left-2 -rotate-12"
      >
        <path
          d="M 4 5 L 12 3 L 48 4 L 52 9 L 49 14 L 53 19 L 44 21 L 8 20 L 3 15 L 6 10 Z"
          fill={tapeColor}
          fillOpacity="0.82"
          stroke="#1F2430"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M 12 10 L 42 10"
          stroke="#FFFDF8"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.55"
        />
      </svg>

      {/* Bottom-right masking-tape doodle */}
      <svg
        aria-hidden="true"
        width="54"
        height="22"
        viewBox="0 0 54 22"
        fill="none"
        className="pointer-events-none absolute -bottom-2.5 -right-2 -rotate-6"
      >
        <path
          d="M 4 4 L 46 3 L 50 8 L 47 13 L 51 18 L 9 19 L 4 14 L 7 9 Z"
          fill="#FFD166"
          fillOpacity="0.85"
          stroke="#1F2430"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M 12 12 L 38 11"
          stroke="#FFFDF8"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.55"
        />
      </svg>

      <div className="relative z-10">{children}</div>

      {caption ? (
        <div className="relative z-10 mt-3 flex justify-center">
          <span className="inline-block rounded-full border-2 border-[#1F2430] bg-[#FAF6EE] px-3 py-0.5 font-hand text-sm text-[#1F2430] shadow-[2px_2px_0_#1F2430]">
            {caption}
          </span>
        </div>
      ) : null}
    </div>
  );
}
