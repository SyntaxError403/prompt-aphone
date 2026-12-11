import { useState } from 'react';
import { useSound } from '../../hooks/useSound';
import type { Room } from '../../types/game';
import { TinCanMascot } from '../art';

export interface StudioHeaderProps {
  displayName: string;
  room: Room | null;
  onLeaveRoom: () => void;
}

export function StudioHeader({
  displayName,
  room,
  onLeaveRoom,
}: StudioHeaderProps) {
  const { muted, volume, toggleMute, setVolume, playClick } = useSound();
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    if (!room) return;
    playClick();
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleLeave = () => {
    playClick();
    onLeaveRoom();
  };

  const handleMuteToggle = () => {
    const nextMuted = !muted;
    toggleMute();
    if (!nextMuted) {
      playClick();
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#1F2430] bg-[#FAF6EE]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Brand + Mini TinCanMascot */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="shrink-0 -my-2">
            <TinCanMascot
              mood="idle"
              size="sm"
              className="!h-11 !w-[74px] sm:!h-12 sm:!w-[82px]"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold tracking-tight text-[#1F2430] sm:text-xl truncate">
                Prompt Telephone
              </span>
              <span className="hidden rounded-full border border-[#1F2430] bg-[#FFD166] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1F2430] sm:inline-block">
                Studio
              </span>
            </div>
            <p className="hidden font-hand text-sm text-[#5C6475] sm:block">
              Sketchbook signal relay powered by Gemini
            </p>
          </div>
        </div>

        {/* Right Controls: Room Code, Player Tag, Sound, Leave */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {room && (
            <button
              type="button"
              onClick={handleCopyCode}
              aria-label={`Copy room code ${room.code}`}
              className="sketch-button flex items-center gap-1.5 bg-[#FFD166] px-2.5 py-1.5 text-xs font-bold text-[#1F2430]"
            >
              <span className="text-[11px] uppercase tracking-wide text-[#5C6475]">
                Room
              </span>
              <span className="font-mono-code text-sm font-bold tracking-wider">
                {room.code}
              </span>
              <span className="rounded bg-[#FFFDF8] px-1.5 py-0.5 text-[10px] font-semibold">
                {copied ? 'Copied!' : 'Copy'}
              </span>
            </button>
          )}

          <div
            className="hidden items-center gap-1.5 rounded-full border-2 border-[#1F2430] bg-[#FFFDF8] px-3 py-1 text-xs font-semibold text-[#1F2430] shadow-[2px_2px_0_#1F2430] md:inline-flex"
            title="Your player nickname"
          >
            <span className="h-2 w-2 rounded-full bg-[#2EC4B6]" aria-hidden="true" />
            <span className="max-w-[120px] truncate">
              {displayName.trim() || 'Sketcher'}
            </span>
          </div>

          {/* Sound Controls */}
          <div className="flex items-center gap-1.5 rounded-full border-2 border-[#1F2430] bg-[#FFFDF8] px-2 py-1 shadow-[2px_2px_0_#1F2430]">
            <button
              type="button"
              onClick={handleMuteToggle}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              aria-pressed={muted}
              className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-bold text-[#1F2430] hover:bg-[#FAF6EE]"
            >
              {muted ? (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M11 5L6 9H3v6h3l5 4V5z"
                    fill="#FF6B5B"
                    stroke="#1F2430"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M16 9l5 6m0-6l-5 6"
                    stroke="#1F2430"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M11 5L6 9H3v6h3l5 4V5z"
                    fill="#2EC4B6"
                    stroke="#1F2430"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M15.5 8.5a5 5 0 010 7m2.8-9.8a9 9 0 010 12.6"
                    stroke="#1F2430"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <span className="hidden sm:inline">
                {muted ? 'Muted' : 'Sound'}
              </span>
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const next = Number.parseFloat(e.target.value);
                if (muted && next > 0) {
                  toggleMute();
                }
                setVolume(next);
              }}
              aria-label="Sound volume"
              className="hidden w-16 accent-[#FF6B5B] sm:block cursor-pointer"
            />
          </div>

          {room && (
            <button
              type="button"
              onClick={handleLeave}
              aria-label="Leave room and return home"
              className="sketch-button bg-[#FFFDF8] px-3 py-1.5 text-xs font-bold text-[#1F2430] hover:bg-[#FF6B5B]/15"
            >
              Leave Room
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
