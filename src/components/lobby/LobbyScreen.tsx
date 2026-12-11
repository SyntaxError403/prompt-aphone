import { useState } from 'react';
import { useSound } from '../../hooks/useSound';
import { startGame, toggleReady } from '../../lib/gameApi';
import type { Room, RoomPlayer, TeamId } from '../../types/game';
import { DoodleBadge, TinCanMascot } from '../art';

export interface LobbyScreenProps {
  room: Room;
  players: RoomPlayer[];
  currentUserId: string | null;
  onRefreshState: () => Promise<void>;
}

const AVATAR_PALETTE = ['#FF6B5B', '#2EC4B6', '#6C8CFF', '#FFD166'] as const;

function pickAvatarColor(seed: string, team: TeamId): string {
  if (team === 'coral') return '#FF6B5B';
  if (team === 'mint') return '#2EC4B6';
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) {
    sum += seed.charCodeAt(i);
  }
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

function PlayerSketchAvatar({
  seed,
  team,
}: {
  seed: string;
  team: TeamId;
}) {
  const fill = pickAvatarColor(seed, team);
  return (
    <svg
      width="40"
      height="40"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="20"
        cy="20"
        r="17"
        fill={fill}
        fillOpacity="0.22"
        stroke="#1F2430"
        strokeWidth="2"
      />
      <path
        d="M 12 14 Q 20 16 28 14 L 27 29 Q 20 32 13 29 Z"
        fill={fill}
        stroke="#1F2430"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <ellipse
        cx="20"
        cy="13.5"
        rx="8"
        ry="3"
        fill="#FFFDF8"
        stroke="#1F2430"
        strokeWidth="1.8"
      />
      <circle cx="17" cy="21" r="1.4" fill="#1F2430" />
      <circle cx="23" cy="21" r="1.4" fill="#1F2430" />
      <path
        d="M 17.5 24.5 Q 20 27 22.5 24.5"
        stroke="#1F2430"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

const MEDIUM_DISPLAY: Record<Room['medium_mode'], string> = {
  roulette: 'Medium Roulette',
  cycle: 'Medium Cycle',
  image: 'Polaroid Images',
  text: 'Sketchbook Text',
  web_snapshot: 'Mini Web Apps',
};

export function LobbyScreen({
  room,
  players,
  currentUserId,
  onRefreshState,
}: LobbyScreenProps) {
  const { playClick, playTwistCard } = useSound();
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const me = players.find((p) => p.user_id === currentUserId) ?? null;
  const isHost = room.host_user_id === currentUserId;
  const isMultiplayer = room.mode === 'classic' || room.mode === 'team_vs';
  const canStart = isHost && (!isMultiplayer || players.length >= 2);

  const handleCopy = async (kind: 'code' | 'link') => {
    playClick();
    const text =
      kind === 'code'
        ? room.code
        : `${window.location.origin}?room=${encodeURIComponent(room.code)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Clipboard blocked in some headless browsers
    }
  };

  const handleToggleReady = async (nextReady: boolean, nextTeam?: TeamId) => {
    if (busy || !me) return;
    playClick();
    setErrorMsg(null);
    setBusy(true);
    try {
      await toggleReady({
        roomId: room.id,
        ready: nextReady,
        team: nextTeam ?? null,
      });
      await onRefreshState();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not update readiness',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStart = async () => {
    if (!canStart || busy) return;
    playClick();
    setErrorMsg(null);
    setBusy(true);
    try {
      await startGame(room.id);
      if (room.twists_enabled) {
        playTwistCard();
      }
      await onRefreshState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start game');
    } finally {
      setBusy(false);
    }
  };

  const coralPlayers = players.filter((p) => p.team === 'coral');
  const mintPlayers = players.filter((p) => p.team === 'mint');
  const unassignedPlayers = players.filter(
    (p) => p.team !== 'coral' && p.team !== 'mint',
  );

  const renderPlayerCard = (player: RoomPlayer) => {
    const isMe = player.user_id === currentUserId;
    return (
      <div
        key={player.id}
        className={`sketch-card-sm flex items-center justify-between gap-3 px-3.5 py-2.5 ${
          isMe ? 'bg-[#FFD166]/20' : 'bg-[#FFFDF8]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <PlayerSketchAvatar seed={player.avatar_seed} team={player.team} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold text-[#1F2430]">
                {player.display_name}
              </span>
              {isMe && (
                <span className="rounded bg-[#1F2430] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  You
                </span>
              )}
            </div>
            <span className="font-hand text-sm text-[#5C6475]">
              {player.is_host ? 'Table Host' : 'Wire Player'}
            </span>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full border-2 border-[#1F2430] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
            player.is_ready
              ? 'bg-[#2EC4B6] text-[#1F2430]'
              : 'bg-[#FAF6EE] text-[#5C6475]'
          }`}
        >
          {player.is_ready ? 'Ready!' : 'Waiting'}
        </span>
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Shareable Room Banner */}
      <section className="sketch-card bg-[#FFFDF8] p-6">
        <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
          <div className="space-y-3 text-center md:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
              <DoodleBadge
                kind={room.mode === 'team_vs' ? 'team' : 'solo'}
                label={
                  room.mode === 'team_vs'
                    ? 'Team Coral vs Team Mint'
                    : 'Classic Passing'
                }
                size="sm"
              />
              <DoodleBadge
                kind="web_snapshot"
                label={MEDIUM_DISPLAY[room.medium_mode]}
                size="sm"
              />
              <span className="rounded-full border-2 border-[#1F2430] bg-[#FAF6EE] px-2.5 py-0.5 text-xs font-bold text-[#1F2430]">
                {room.max_steps} Steps • {room.turn_seconds}s/turn
              </span>
              {room.twists_enabled && (
                <DoodleBadge kind="twist" label="Twists Active" size="sm" />
              )}
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#5C6475]">
                Share Room Code With Friends
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                <span
                  data-testid="lobby-room-code"
                  className="font-mono-code rounded-xl border-2 border-[#1F2430] bg-[#FFD166] px-4 py-2 text-2xl font-bold tracking-[0.2em] text-[#1F2430] shadow-[3px_3px_0_#1F2430] sm:text-3xl"
                >
                  {room.code}
                </span>

                <button
                  type="button"
                  onClick={() => handleCopy('code')}
                  aria-label="Copy room code"
                  className="sketch-button bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold text-[#1F2430]"
                >
                  {copiedType === 'code' ? 'Code Copied!' : 'Copy Code'}
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy('link')}
                  aria-label="Copy invite link"
                  className="sketch-button bg-[#6C8CFF] px-3.5 py-2 text-xs font-bold text-white"
                >
                  {copiedType === 'link' ? 'Link Copied!' : 'Copy Invite Link'}
                </button>
              </div>
            </div>
          </div>

          <div className="shrink-0">
            <TinCanMascot mood="idle" size="sm" />
          </div>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="sketch-card-sm bg-[#FF6B5B]/15 px-4 py-3 text-sm font-semibold text-[#1F2430]"
        >
          {errorMsg}
        </div>
      )}

      {/* Team Picker + Columns (when mode === 'team_vs') OR Classic Roster */}
      {room.mode === 'team_vs' ? (
        <section className="space-y-4">
          {me && (
            <div className="sketch-card-sm flex flex-wrap items-center justify-between gap-3 bg-[#FFFDF8] p-4">
              <span className="text-sm font-bold text-[#1F2430]">
                Pick Your Team Side:
              </span>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleReady(me.is_ready, 'coral')}
                  aria-pressed={me.team === 'coral'}
                  className={`sketch-button px-4 py-2 text-xs font-bold ${
                    me.team === 'coral'
                      ? 'bg-[#FF6B5B] text-white'
                      : 'bg-[#FAF6EE] text-[#1F2430]'
                  }`}
                >
                  Join Team Coral
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleReady(me.is_ready, 'mint')}
                  aria-pressed={me.team === 'mint'}
                  className={`sketch-button px-4 py-2 text-xs font-bold ${
                    me.team === 'mint'
                      ? 'bg-[#2EC4B6] text-[#1F2430]'
                      : 'bg-[#FAF6EE] text-[#1F2430]'
                  }`}
                >
                  Join Team Mint
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="sketch-card bg-[#FFFDF8] p-4 space-y-3 border-[#1F2430]">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#FF6B5B]">
                  Team Coral ({coralPlayers.length})
                </h2>
                <span className="h-3 w-3 rounded-full bg-[#FF6B5B] border border-[#1F2430]" />
              </div>
              <div className="space-y-2.5">
                {coralPlayers.length > 0 ? (
                  coralPlayers.map(renderPlayerCard)
                ) : (
                  <p className="font-hand text-base text-[#5C6475]">
                    No Coral players yet — hop in!
                  </p>
                )}
              </div>
            </div>

            <div className="sketch-card bg-[#FFFDF8] p-4 space-y-3 border-[#1F2430]">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#2EC4B6]">
                  Team Mint ({mintPlayers.length})
                </h2>
                <span className="h-3 w-3 rounded-full bg-[#2EC4B6] border border-[#1F2430]" />
              </div>
              <div className="space-y-2.5">
                {mintPlayers.length > 0 ? (
                  mintPlayers.map(renderPlayerCard)
                ) : (
                  <p className="font-hand text-base text-[#5C6475]">
                    No Mint players yet — hop in!
                  </p>
                )}
              </div>
            </div>
          </div>

          {unassignedPlayers.length > 0 && (
            <div className="sketch-card-sm bg-[#FFFDF8] p-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5C6475]">
                Auto-Balanced on Start
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {unassignedPlayers.map(renderPlayerCard)}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="sketch-card bg-[#FFFDF8] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#1F2430]">
              Players at the Table ({players.length})
            </h2>
            <span className="font-hand text-base text-[#5C6475]">
              {players.filter((p) => p.is_ready).length}/{players.length} Ready
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {players.map(renderPlayerCard)}
          </div>
        </section>
      )}

      {/* Action Bar: Ready + Start Game */}
      <section className="flex flex-col items-center justify-between gap-3 sm:flex-row">
        {me && (
          <button
            type="button"
            disabled={busy}
            onClick={() => handleToggleReady(!me.is_ready)}
            aria-label={me.is_ready ? 'Mark yourself unready' : 'Mark yourself ready'}
            className={`sketch-button w-full px-6 py-3 text-sm font-bold sm:w-auto ${
              me.is_ready
                ? 'bg-[#FAF6EE] text-[#1F2430]'
                : 'bg-[#2EC4B6] text-[#1F2430]'
            }`}
          >
            {me.is_ready ? 'Unready' : 'I’m Ready!'}
          </button>
        )}

        {isHost ? (
          <div className="flex w-full flex-col items-center gap-1.5 sm:w-auto sm:items-end">
            <button
              type="button"
              disabled={!canStart || busy}
              onClick={handleStart}
              aria-label="Start Telephone game"
              className="sketch-button w-full bg-[#FF6B5B] px-8 py-3.5 text-base font-bold text-white sm:w-auto"
            >
              {busy ? 'Starting Wire...' : 'Start Telephone!'}
            </button>
            {isMultiplayer && players.length < 2 && (
              <p className="font-hand text-sm text-[#5C6475]">
                Share the room code — need at least 2 players to start!
              </p>
            )}
          </div>
        ) : (
          <p className="font-hand text-lg text-[#5C6475]">
            Waiting for the host to start the telephone wire...
          </p>
        )}
      </section>
    </div>
  );
}
