import { useState } from 'react';
import type { TwistCard } from '../../types/game';

export interface ImageArtifactCardProps {
  artifactUrl: string | null;
  twistApplied?: TwistCard | null;
  alt?: string;
  className?: string;
}

function ImageFrameInner({
  artifactUrl,
  alt,
}: {
  artifactUrl: string;
  alt: string;
}) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[10px] border-2 border-[#1F2430] bg-[#FAF6EE]">
      {status === 'loading' && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FAF6EE] p-4 text-center"
          aria-hidden="true"
        >
          <div className="h-8 w-8 rounded-full border-2 border-dashed border-[#6C8CFF] animate-spin" />
          <span className="font-hand text-base text-[#5C6475]">
            Developing Polaroid sketch...
          </span>
        </div>
      )}

      {status === 'error' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FFFDF8] p-4 text-center">
          <svg
            width="36"
            height="36"
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
            className="text-[#FF6B5B]"
          >
            <rect
              x="4"
              y="6"
              width="28"
              height="24"
              rx="4"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeDasharray="4 3"
            />
            <path
              d="M11 23l5-6 4 4 3-3 3 5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <p className="font-hand text-base text-[#1F2430]">
            Image smudge — snapshot failed to load.
          </p>
        </div>
      ) : (
        <img
          src={artifactUrl}
          alt={alt}
          loading="eager"
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            status === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}

export function ImageArtifactCard({
  artifactUrl,
  twistApplied,
  alt = 'Gemini Nano Banana 3 generated visual',
  className = '',
}: ImageArtifactCardProps) {
  return (
    <figure
      className={`sketch-card relative bg-[#FFFDF8] p-3 pb-4 sm:p-4 sm:pb-5 animate-pop-in ${className}`}
      data-testid="image-artifact-card"
    >
      {/* Top corner masking tape doodles */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 left-6 h-4 w-12 -rotate-6 rounded-sm border border-[#1F2430]/30 bg-[#FFD166]/70"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 right-6 h-4 w-12 rotate-6 rounded-sm border border-[#1F2430]/30 bg-[#2EC4B6]/55"
      />

      {artifactUrl ? (
        <ImageFrameInner key={artifactUrl} artifactUrl={artifactUrl} alt={alt} />
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center rounded-[10px] border-2 border-dashed border-[#1F2430]/40 bg-[#FAF6EE] p-4 text-center">
          <span className="font-hand text-lg text-[#5C6475]">
            No image attached to this wire step.
          </span>
        </div>
      )}

      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 font-hand text-base text-[#5C6475]">
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className="text-[#FF6B5B]"
          >
            <rect
              x="2.5"
              y="3.5"
              width="15"
              height="13"
              rx="2.5"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <circle cx="7.5" cy="8" r="1.5" fill="currentColor" />
            <path
              d="M5 14l4-4 3 3 2-2 2.5 3"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Polaroid Visual
        </span>

        {twistApplied && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#1F2430] bg-[#FFD166]/45 px-2.5 py-0.5 text-xs font-semibold text-[#1F2430]">
            Twist: {twistApplied.label}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

export default ImageArtifactCard;
