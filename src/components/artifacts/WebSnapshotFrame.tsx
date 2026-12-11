import { useMemo } from 'react';
import { sanitizeSnapshotHtml } from '../../lib/sanitizeSnapshot';
import type { TwistCard } from '../../types/game';

export interface WebSnapshotFrameProps {
  artifactHtml: string | null;
  twistApplied?: TwistCard | null;
  className?: string;
}

export function WebSnapshotFrame({
  artifactHtml,
  twistApplied,
  className = '',
}: WebSnapshotFrameProps) {
  const sanitizedHtml = useMemo(
    () => (artifactHtml?.trim() ? sanitizeSnapshotHtml(artifactHtml) : ''),
    [artifactHtml],
  );

  return (
    <div
      className={`sketch-card overflow-hidden bg-[#FFFDF8] animate-pop-in ${className}`}
      data-testid="web-snapshot-frame"
    >
      {/* Mini browser bezel */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#1F2430] bg-[#FAF6EE] px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-3 w-3 rounded-full border border-[#1F2430] bg-[#FF6B5B]" />
            <span className="h-3 w-3 rounded-full border border-[#1F2430] bg-[#FFD166]" />
            <span className="h-3 w-3 rounded-full border border-[#1F2430] bg-[#2EC4B6]" />
          </div>
          <span className="truncate rounded-full border border-[#1F2430]/35 bg-white px-2.5 py-0.5 font-mono-code text-[11px] text-[#5C6475]">
            tin-can://snapshot
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {twistApplied && (
            <span className="inline-flex items-center rounded-full border border-[#1F2430] bg-[#FFD166]/45 px-2 py-0.5 text-[11px] font-semibold text-[#1F2430]">
              Twist: {twistApplied.label}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border border-[#1F2430] bg-[#6C8CFF]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#1F2430]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[#2EC4B6]"
            />
            Live Mini-Web Snapshot
          </span>
        </div>
      </div>

      {/* Sandboxed 4:3 viewport — strictly allow-scripts only, NEVER allow-same-origin */}
      <div className="aspect-[4/3] w-full bg-white">
        {sanitizedHtml ? (
          <iframe
            sandbox="allow-scripts"
            srcDoc={sanitizedHtml}
            title="Mini Web Snapshot"
            className="block h-full w-full border-0 bg-white"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#FAF6EE] p-4 text-center">
            <span className="font-hand text-lg text-[#5C6475]">
              Empty web snapshot — no HTML arrived on the wire.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default WebSnapshotFrame;
