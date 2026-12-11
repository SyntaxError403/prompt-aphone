import type { SVGProps } from 'react';

export type MascotMood = 'idle' | 'thinking' | 'celebrating' | 'oops';
export type MascotSize = 'sm' | 'md' | 'lg';

export interface TinCanMascotProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  mood?: MascotMood;
  size?: MascotSize;
  className?: string;
}

const SIZE_MAP: Record<MascotSize, { width: number; height: number }> = {
  sm: { width: 140, height: 84 },
  md: { width: 220, height: 132 },
  lg: { width: 300, height: 180 },
};

export function TinCanMascot({
  mood = 'idle',
  size = 'md',
  className = '',
  ...rest
}: TinCanMascotProps) {
  const dims = SIZE_MAP[size];

  return (
    <svg
      data-testid="tin-can-mascot"
      data-mood={mood}
      width={dims.width}
      height={dims.height}
      viewBox="0 0 260 156"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Prompt Telephone tin-can mascots feeling ${mood}`}
      className={`select-none overflow-visible ${className}`.trim()}
      {...rest}
    >
      {/* Subtle sketchbook shadow under both cans */}
      <ellipse cx="64" cy="134" rx="34" ry="8" fill="#1F2430" opacity="0.1" />
      <ellipse cx="196" cy="134" rx="34" ry="8" fill="#1F2430" opacity="0.1" />

      {/* Connecting looped hand-drawn string */}
      {mood === 'oops' ? (
        <g>
          <path
            d="M 88 104 C 102 126, 118 118, 123 102"
            stroke="#1F2430"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M 137 104 C 145 124, 158 122, 172 104"
            stroke="#1F2430"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Comic spark at broken kink */}
          <path
            d="M 127 89 L 130 98 L 139 94 L 133 102 L 141 109 L 131 108 L 128 116 L 125 107 L 116 108 L 123 101 L 118 93 L 126 97 Z"
            fill="#FFD166"
            stroke="#1F2430"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
      ) : (
        <g>
          {/* Base pencil echo stroke */}
          <path
            d="M 88 102 C 102 132, 118 134, 126 116 C 132 102, 122 96, 129 94 C 136 92, 134 108, 132 117 C 130 132, 152 134, 172 102"
            stroke="#1F2430"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Colored signal pulse traveling along the wire */}
          <path
            d="M 88 102 C 102 132, 118 134, 126 116 C 132 102, 122 96, 129 94 C 136 92, 134 108, 132 117 C 130 132, 152 134, 172 102"
            stroke={mood === 'thinking' ? '#6C8CFF' : '#FFD166'}
            strokeWidth="2.2"
            strokeLinecap="round"
            className="animate-wire-pulse"
          />
        </g>
      )}

      {/* LEFT TIN CAN (Coral) */}
      <g
        transform={
          mood === 'celebrating'
            ? 'translate(0, -4) rotate(-8 64 84)'
            : 'rotate(-5 64 84)'
        }
        className={mood === 'idle' ? 'animate-sketch-float' : undefined}
      >
        {/* Outer tin body */}
        <path
          d="M 34 46 C 33 74, 34 98, 36 116 C 48 124, 80 124, 92 116 C 94 98, 95 74, 94 46 Z"
          fill="#FFFDF8"
          stroke="#1F2430"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Coral paper wrapper label */}
        <path
          d="M 35 62 C 48 67, 80 67, 93 62 L 92 105 C 79 111, 49 111, 36 105 Z"
          fill="#FF6B5B"
          stroke="#1F2430"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Subtle highlight stripe on wrapper */}
        <path
          d="M 41 68 L 41 101"
          stroke="#FFFDF8"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.45"
        />
        {/* Tin ridges */}
        <path
          d="M 36 53 C 49 58, 79 58, 92 53"
          stroke="#5C6475"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M 37 111 C 50 116, 78 116, 91 111"
          stroke="#5C6475"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Open metallic top rim */}
        <ellipse
          cx="64"
          cy="45"
          rx="30"
          ry="9.5"
          fill="#E8E3D9"
          stroke="#1F2430"
          strokeWidth="2.8"
        />
        <ellipse
          cx="64"
          cy="45"
          rx="23"
          ry="6"
          fill="#5C6475"
          stroke="#1F2430"
          strokeWidth="1.8"
        />
        {/* Left can face */}
        {mood === 'oops' ? (
          <g stroke="#1F2430" strokeWidth="2.2" strokeLinecap="round">
            <path d="M 49 77 L 55 83 M 55 77 L 49 83" />
            <path d="M 71 77 L 77 83 M 77 77 L 71 83" />
            <path d="M 55 94 Q 60 90 64 94 T 73 94" fill="none" />
          </g>
        ) : mood === 'thinking' ? (
          <g>
            <circle cx="53" cy="79" r="3" fill="#1F2430" />
            <circle cx="75" cy="79" r="3" fill="#1F2430" />
            <circle cx="54" cy="77.8" r="1" fill="#FFFDF8" />
            <circle cx="76" cy="77.8" r="1" fill="#FFFDF8" />
            <path
              d="M 49 72 Q 53 70 57 72"
              stroke="#1F2430"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M 71 73 Q 75 71 79 72"
              stroke="#1F2430"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle
              cx="67"
              cy="92"
              r="3"
              fill="#FFFDF8"
              stroke="#1F2430"
              strokeWidth="2"
            />
          </g>
        ) : mood === 'celebrating' ? (
          <g>
            <path
              d="M 48 81 Q 53 75 58 81"
              stroke="#1F2430"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M 70 81 Q 75 75 80 81"
              stroke="#1F2430"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M 55 88 Q 64 101 73 88 Z"
              fill="#FFD166"
              stroke="#1F2430"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </g>
        ) : (
          <g>
            <circle cx="53" cy="80" r="3.2" fill="#1F2430" />
            <circle cx="75" cy="80" r="3.2" fill="#1F2430" />
            <circle cx="54" cy="78.8" r="1.1" fill="#FFFDF8" />
            <circle cx="76" cy="78.8" r="1.1" fill="#FFFDF8" />
            <ellipse cx="47" cy="86" rx="3.8" ry="2" fill="#FFD166" opacity="0.7" />
            <ellipse cx="81" cy="86" rx="3.8" ry="2" fill="#FFD166" opacity="0.7" />
            <path
              d="M 56 89 Q 64 97 72 89"
              stroke="#1F2430"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        )}
      </g>

      {/* RIGHT TIN CAN (Mint) */}
      <g
        transform={
          mood === 'celebrating'
            ? 'translate(0, -4) rotate(8 196 84)'
            : 'rotate(5 196 84)'
        }
        className={mood === 'idle' ? 'animate-sketch-float' : undefined}
      >
        <path
          d="M 166 46 C 165 74, 166 98, 168 116 C 180 124, 212 124, 224 116 C 226 98, 227 74, 226 46 Z"
          fill="#FFFDF8"
          stroke="#1F2430"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Mint paper wrapper label */}
        <path
          d="M 167 62 C 180 67, 212 67, 225 62 L 224 105 C 211 111, 181 111, 168 105 Z"
          fill="#2EC4B6"
          stroke="#1F2430"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M 173 68 L 173 101"
          stroke="#FFFDF8"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.45"
        />
        <path
          d="M 168 53 C 181 58, 211 58, 224 53"
          stroke="#5C6475"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M 169 111 C 182 116, 210 116, 223 111"
          stroke="#5C6475"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <ellipse
          cx="196"
          cy="45"
          rx="30"
          ry="9.5"
          fill="#E8E3D9"
          stroke="#1F2430"
          strokeWidth="2.8"
        />
        <ellipse
          cx="196"
          cy="45"
          rx="23"
          ry="6"
          fill="#5C6475"
          stroke="#1F2430"
          strokeWidth="1.8"
        />
        {/* Right can face */}
        {mood === 'oops' ? (
          <g stroke="#1F2430" strokeWidth="2.2" strokeLinecap="round">
            <circle cx="185" cy="80" r="4" fill="#FFFDF8" />
            <circle cx="185" cy="80" r="1.4" fill="#1F2430" />
            <circle cx="207" cy="80" r="4" fill="#FFFDF8" />
            <circle cx="207" cy="80" r="1.4" fill="#1F2430" />
            <path d="M 188 95 Q 196 89 204 95" fill="none" />
          </g>
        ) : mood === 'thinking' ? (
          <g>
            <circle cx="185" cy="79" r="3" fill="#1F2430" />
            <circle cx="207" cy="79" r="3" fill="#1F2430" />
            <circle cx="184" cy="77.8" r="1" fill="#FFFDF8" />
            <circle cx="206" cy="77.8" r="1" fill="#FFFDF8" />
            <path
              d="M 189 92 Q 196 90 203 93"
              stroke="#1F2430"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        ) : mood === 'celebrating' ? (
          <g>
            <path
              d="M 180 81 Q 185 75 190 81"
              stroke="#1F2430"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M 202 81 Q 207 75 212 81"
              stroke="#1F2430"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M 187 88 Q 196 101 205 88 Z"
              fill="#FFD166"
              stroke="#1F2430"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </g>
        ) : (
          <g>
            <circle cx="185" cy="80" r="3.2" fill="#1F2430" />
            <circle cx="207" cy="80" r="3.2" fill="#1F2430" />
            <circle cx="186" cy="78.8" r="1.1" fill="#FFFDF8" />
            <circle cx="208" cy="78.8" r="1.1" fill="#FFFDF8" />
            <ellipse cx="179" cy="86" rx="3.8" ry="2" fill="#FF6B5B" opacity="0.55" />
            <ellipse cx="213" cy="86" rx="3.8" ry="2" fill="#FF6B5B" opacity="0.55" />
            <path
              d="M 188 89 Q 196 97 204 89"
              stroke="#1F2430"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        )}
      </g>

      {/* Mood-specific floating doodle accents */}
      {mood === 'idle' && (
        <g stroke="#1F2430" strokeWidth="2" strokeLinecap="round">
          <path d="M 122 25 Q 130 18 138 25" stroke="#6C8CFF" />
          <path d="M 118 32 Q 130 23 142 32" stroke="#6C8CFF" opacity="0.7" />
          <path d="M 22 30 L 25 24 L 28 30 L 34 33 L 28 36 L 25 42 L 22 36 L 16 33 Z" fill="#FFD166" />
        </g>
      )}

      {mood === 'thinking' && (
        <g>
          <circle cx="122" cy="46" r="4" fill="#FFFDF8" stroke="#1F2430" strokeWidth="2" />
          <circle cx="131" cy="34" r="6" fill="#FFD166" stroke="#1F2430" strokeWidth="2" />
          <path
            d="M 142 18 C 142 10, 158 10, 158 18 C 165 19, 165 29, 156 30 L 143 30 C 136 29, 136 20, 142 18 Z"
            fill="#FFFDF8"
            stroke="#1F2430"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="146" cy="23" r="1.4" fill="#6C8CFF" />
          <circle cx="151" cy="23" r="1.4" fill="#FF6B5B" />
          <circle cx="156" cy="23" r="1.4" fill="#2EC4B6" />
        </g>
      )}

      {mood === 'celebrating' && (
        <g>
          <path
            d="M 130 14 L 133 22 L 141 24 L 133 27 L 130 35 L 127 27 L 119 24 L 127 22 Z"
            fill="#FFD166"
            stroke="#1F2430"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M 22 24 L 24 29 L 29 31 L 24 33 L 22 38 L 20 33 L 15 31 L 20 29 Z"
            fill="#6C8CFF"
            stroke="#1F2430"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M 238 22 L 240 27 L 245 29 L 240 31 L 238 36 L 236 31 L 231 29 L 236 27 Z"
            fill="#FF6B5B"
            stroke="#1F2430"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M 105 18 Q 112 28 104 34"
            stroke="#2EC4B6"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M 155 18 Q 148 28 156 34"
            stroke="#FF6B5B"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {mood === 'oops' && (
        <g stroke="#1F2430" strokeWidth="2" strokeLinecap="round">
          <path d="M 122 22 C 126 14, 134 14, 136 22 C 138 28, 128 31, 130 37" stroke="#FF6B5B" strokeWidth="2.5" />
          <circle cx="130" cy="44" r="1.8" fill="#FF6B5B" stroke="none" />
        </g>
      )}
    </svg>
  );
}
