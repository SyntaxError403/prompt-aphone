import { useState } from 'react';
import type {
  ArtifactMedium,
  ArtifactStatus,
  TwistCard,
} from '../../types/game';
import { ImageArtifactCard } from './ImageArtifactCard';
import { TextArtifactCard } from './TextArtifactCard';
import { WebSnapshotFrame } from './WebSnapshotFrame';

export interface ArtifactDisplayProps {
  medium: ArtifactMedium;
  status: ArtifactStatus;
  artifactUrl?: string | null;
  artifactText?: string | null;
  artifactHtml?: string | null;
  twistApplied?: TwistCard | null;
  /** Controlled override for blind_peek static curtain; omit for internal state. */
  isStaticCleared?: boolean;
  /** Enables the Tin-Can Static curtain when twistApplied.id === 'blind_peek' (default true). */
  enableBlindPeek?: boolean;
  /** Fired when the user clicks "Peek / Clear Static" to uncover a blind_peek artifact. */
  onClearStatic?: () => void;
  /** Fired when the user clicks "Retry Signal" on a failed artifact. */
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}

const MEDIUM_LABEL: Record<ArtifactMedium, string> = {
  image: 'Polaroid Visual',
  text: 'Sketchbook Note',
  web_snapshot: 'Mini-Web Snapshot',
};

export function ArtifactDisplay({
  medium,
  status,
  artifactUrl = null,
  artifactText = null,
  artifactHtml = null,
  twistApplied = null,
  isStaticCleared,
  enableBlindPeek = true,
  onClearStatic,
  onRetry,
  isRetrying = false,
  className = '',
}: ArtifactDisplayProps) {
  const [localCleared, setLocalCleared] = useState(false);

  const staticCleared =
    typeof isStaticCleared === 'boolean' ? isStaticCleared : localCleared;

  const isBlindPeekActive =
    status === 'ready' &&
    enableBlindPeek &&
    twistApplied?.id === 'blind_peek' &&
    !staticCleared;

  const handleClearStatic = () => {
    if (typeof isStaticCleared !== 'boolean') {
      setLocalCleared(true);
    }
    onClearStatic?.();
  };

  if (status === 'pending' || status === 'generating') {
    return (
      <div
        className={`sketch-card flex aspect-[4/3] w-full flex-col items-center justify-center gap-4 bg-[#FFFDF8] p-6 text-center animate-pop-in ${className}`}
        data-testid="artifact-loading"
        role="status"
        aria-live="polite"
      >
        {/* Hand-drawn oscillating wire SVG */}
        <svg
          width="110"
          height="42"
          viewBox="0 0 110 42"
          fill="none"
          aria-hidden="true"
          className="text-[#6C8CFF]"
        >
          <path
            d="M4 21 C16 6, 26 36, 38 21 C50 6, 60 36, 72 21 C84 6, 94 36, 106 21"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            className="animate-wire-pulse"
          />
          <circle cx="6" cy="21" r="4" fill="#FF6B5B" stroke="#1F2430" strokeWidth="1.8" />
          <circle cx="104" cy="21" r="4" fill="#2EC4B6" stroke="#1F2430" strokeWidth="1.8" />
        </svg>

        <div className="space-y-1.5">
          <span className="inline-block rounded-full border border-[#1F2430] bg-[#FFD166]/45 px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-[#1F2430]">
            {MEDIUM_LABEL[medium]}
          </span>
          <p className="font-hand text-xl text-[#1F2430]">
            {status === 'generating'
              ? 'Tuning the tin-can wire with Gemini...'
              : 'Signal queued on the telephone wire...'}
          </p>
          <p className="text-xs text-[#5C6475]">
            Holding the line — your artifact will pop in shortly.
          </p>
        </div>
      </div>
    );
  }

  if (status === 'failed') {
    return (
      <div
        className={`sketch-card flex min-h-[220px] w-full flex-col items-center justify-center gap-4 bg-[#FFFDF8] p-6 text-center animate-pop-in ${className}`}
        data-testid="artifact-failed"
        role="alert"
      >
        <svg
          width="68"
          height="44"
          viewBox="0 0 68 44"
          fill="none"
          aria-hidden="true"
          className="text-[#FF6B5B]"
        >
          <path
            d="M4 24 C14 14, 22 30, 29 21"
            stroke="#1F2430"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M39 21 C46 12, 54 28, 64 18"
            stroke="#1F2430"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M32 10l3 6-4 5 5 6-2 7"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div className="space-y-1">
          <h3 className="text-lg font-bold text-[#1F2430]">
            Signal Lost on the Wire
          </h3>
          <p className="font-hand text-lg text-[#5C6475]">
            Gemini hit static while crafting this {MEDIUM_LABEL[medium].toLowerCase()}.
          </p>
        </div>

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={isRetrying}
            className="sketch-button bg-[#FF6B5B] px-5 py-2.5 text-sm font-bold text-white"
          >
            {isRetrying ? 'Retrying Signal...' : 'Retry Signal'}
          </button>
        )}
      </div>
    );
  }

  const renderMediumCard = () => {
    switch (medium) {
      case 'image':
        return (
          <ImageArtifactCard
            artifactUrl={artifactUrl}
            twistApplied={twistApplied}
          />
        );
      case 'web_snapshot':
        return (
          <WebSnapshotFrame
            artifactHtml={artifactHtml}
            twistApplied={twistApplied}
          />
        );
      case 'text':
      default:
        return (
          <TextArtifactCard
            artifactText={artifactText}
            twistApplied={twistApplied}
          />
        );
    }
  };

  if (!isBlindPeekActive) {
    return <div className={className}>{renderMediumCard()}</div>;
  }

  return (
    <div className={`relative ${className}`} data-testid="blind-peek-wrapper">
      {/* Blurred underlying artifact with tiny center peephole */}
      <div
        className="pointer-events-none select-none transition-all duration-300"
        style={{
          filter: 'blur(9px) contrast(0.9)',
          opacity: 0.55,
        }}
        aria-hidden="true"
      >
        {renderMediumCard()}
      </div>

      {/* Sketchbook static curtain overlay */}
      <div
        className="sketch-card absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#FAF6EE]/85 p-5 text-center backdrop-blur-[2px]"
        data-testid="blind-peek-curtain"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-45deg, rgba(31, 36, 48, 0.05) 0px, rgba(31, 36, 48, 0.05) 8px, transparent 8px, transparent 16px)',
        }}
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1F2430] bg-[#FFD166] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#1F2430]">
          Tin-Can Static Twist
        </span>

        {/* Peephole glimpse circle */}
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-[#1F2430] bg-[#FFFDF8]/70 shadow-inner"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            className="text-[#1F2430]"
          >
            <path
              d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6S2 12 2 12z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="2.5" fill="currentColor" />
          </svg>
        </div>

        <p className="max-w-xs font-hand text-lg leading-snug text-[#1F2430]">
          Guess from the blurry peephole for{' '}
          <strong className="font-bold text-[#FF6B5B]">+15 bonus pts</strong>, or
          wipe the static clean!
        </p>

        <button
          type="button"
          onClick={handleClearStatic}
          className="sketch-button bg-[#2EC4B6] px-4 py-2 text-sm font-bold text-[#1F2430]"
        >
          Peek / Clear Static
        </button>
      </div>
    </div>
  );
}

export default ArtifactDisplay;
