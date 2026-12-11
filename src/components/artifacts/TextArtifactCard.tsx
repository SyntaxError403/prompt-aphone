import type { TwistCard } from '../../types/game';

export interface TextArtifactCardProps {
  artifactText: string | null;
  twistApplied?: TwistCard | null;
  className?: string;
}

export function TextArtifactCard({
  artifactText,
  twistApplied,
  className = '',
}: TextArtifactCardProps) {
  const displayText = artifactText?.trim() ?? '';

  return (
    <article
      className={`sketch-card relative overflow-hidden bg-[#FFFDF8] animate-pop-in ${className}`}
      data-testid="text-artifact-card"
    >
      {/* Index card top header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#1F2430] bg-[#FFD166]/30 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className="text-[#1F2430]"
          >
            <path
              d="M4 5.5h12M4 10h12M4 14.5h8"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <span className="text-xs font-bold uppercase tracking-wider text-[#1F2430]">
            Sketchbook Note
          </span>
        </div>

        {twistApplied && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#1F2430] bg-[#FFFDF8] px-2.5 py-0.5 text-xs font-semibold text-[#1F2430]">
            Twist: {twistApplied.label}
          </span>
        )}
      </div>

      {/* Ruled notebook body with coral margin line */}
      <div
        className="relative px-6 py-6 sm:px-8 sm:py-7"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(108, 140, 255, 0.16) 31px, rgba(108, 140, 255, 0.16) 32px)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-4 w-0.5 bg-[#FF6B5B]/35 sm:left-5"
        />

        {/* Opening quote doodle */}
        <svg
          width="24"
          height="20"
          viewBox="0 0 24 20"
          fill="none"
          aria-hidden="true"
          className="mb-2 text-[#FF6B5B]/75"
        >
          <path
            d="M4 11c0-4 2.5-7 6-8l1 2.2C8.8 6.1 8 7.8 8 10h2.5v6.5H4V11zm10 0c0-4 2.5-7 6-8l1 2.2c-2.2.9-3 2.6-3 4.8h2.5v6.5H14V11z"
            fill="currentColor"
          />
        </svg>

        {displayText ? (
          <p className="relative z-10 whitespace-pre-line font-hand text-xl leading-[32px] text-[#1F2430] sm:text-2xl sm:leading-[32px]">
            {displayText}
          </p>
        ) : (
          <p className="relative z-10 font-hand text-lg italic text-[#5C6475]">
            Empty wire note — no text arrived.
          </p>
        )}

        {/* Closing quote doodle */}
        <div className="mt-2 flex justify-end">
          <svg
            width="24"
            height="20"
            viewBox="0 0 24 20"
            fill="none"
            aria-hidden="true"
            className="rotate-180 text-[#2EC4B6]/80"
          >
            <path
              d="M4 11c0-4 2.5-7 6-8l1 2.2C8.8 6.1 8 7.8 8 10h2.5v6.5H4V11zm10 0c0-4 2.5-7 6-8l1 2.2c-2.2.9-3 2.6-3 4.8h2.5v6.5H14V11z"
              fill="currentColor"
            />
          </svg>
        </div>
      </div>
    </article>
  );
}

export default TextArtifactCard;
