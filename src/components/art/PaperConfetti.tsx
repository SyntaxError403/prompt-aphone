export interface PaperConfettiProps {
  active?: boolean;
  className?: string;
}

interface ConfettiPiece {
  id: string;
  left: string;
  delay: string;
  duration: string;
  shape: 'star' | 'squiggle' | 'curl' | 'diamond';
  fill: string;
}

const PIECES: ConfettiPiece[] = [
  { id: 'c1', left: '6%', delay: '0s', duration: '2.8s', shape: 'star', fill: '#FFD166' },
  { id: 'c2', left: '14%', delay: '0.4s', duration: '3.2s', shape: 'squiggle', fill: '#FF6B5B' },
  { id: 'c3', left: '23%', delay: '0.2s', duration: '2.9s', shape: 'curl', fill: '#2EC4B6' },
  { id: 'c4', left: '34%', delay: '0.7s', duration: '3.1s', shape: 'diamond', fill: '#6C8CFF' },
  { id: 'c5', left: '46%', delay: '0.1s', duration: '2.7s', shape: 'star', fill: '#FF6B5B' },
  { id: 'c6', left: '57%', delay: '0.5s', duration: '3.3s', shape: 'curl', fill: '#FFD166' },
  { id: 'c7', left: '68%', delay: '0.3s', duration: '2.9s', shape: 'squiggle', fill: '#6C8CFF' },
  { id: 'c8', left: '78%', delay: '0.6s', duration: '3.0s', shape: 'star', fill: '#2EC4B6' },
  { id: 'c9', left: '88%', delay: '0.15s', duration: '2.8s', shape: 'diamond', fill: '#FFD166' },
  { id: 'c10', left: '94%', delay: '0.8s', duration: '3.2s', shape: 'curl', fill: '#FF6B5B' },
];

function ConfettiGlyph({ shape, fill }: { shape: ConfettiPiece['shape']; fill: string }) {
  switch (shape) {
    case 'star':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M 12 3 L 14.4 9.2 L 21 10 L 16 14.5 L 17.5 21 L 12 17.4 L 6.5 21 L 8 14.5 L 3 10 L 9.6 9.2 Z"
            fill={fill}
            stroke="#1F2430"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'squiggle':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M 5 18 Q 9 12 13 15 T 19 6"
            stroke={fill}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M 5 18 Q 9 12 13 15 T 19 6"
            stroke="#1F2430"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'curl':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M 6 16 C 6 9, 15 9, 15 14 C 15 18, 10 18, 11 13 C 12 8, 18 6, 20 10"
            stroke={fill}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'diamond':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M 12 3 L 20 12 L 12 21 L 4 12 Z"
            fill={fill}
            stroke="#1F2430"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

export function PaperConfetti({ active = true, className = '' }: PaperConfettiProps) {
  if (!active) return null;

  return (
    <div
      data-testid="paper-confetti"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden ${className}`.trim()}
    >
      {PIECES.map((piece) => (
        <div
          key={piece.id}
          className="absolute top-1"
          style={{
            left: piece.left,
            animation: `confetti-drift ${piece.duration} ease-in-out ${piece.delay} infinite`,
          }}
        >
          <ConfettiGlyph shape={piece.shape} fill={piece.fill} />
        </div>
      ))}
    </div>
  );
}
