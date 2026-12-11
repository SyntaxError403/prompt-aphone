import { useState } from 'react';
import { useSound } from '../../hooks/useSound';
import { createRoom, joinRoom, startGame } from '../../lib/gameApi';
import type { GameMode, MediumSelectionMode, Room } from '../../types/game';
import { DoodleBadge, SketchWireConnector, TinCanMascot } from '../art';

export interface HomeScreenProps {
  displayName: string;
  onChangeDisplayName: (name: string) => void;
  authReady: boolean;
  initialJoinCode?: string;
  onRoomEntered: (room: Room) => void;
}

const MEDIUM_OPTIONS: Array<{
  value: MediumSelectionMode;
  label: string;
  hint: string;
}> = [
  { value: 'roulette', label: 'Roulette', hint: 'Surprise mix each step' },
  { value: 'cycle', label: 'Cycle', hint: 'Image → Text → Web' },
  { value: 'image', label: 'Image', hint: 'Illustrated polaroids' },
  { value: 'text', label: 'Text', hint: 'Micro-stories & riddles' },
  { value: 'web_snapshot', label: 'Web App', hint: 'Mini HTML/CSS toys' },
];

export function HomeScreen({
  displayName,
  onChangeDisplayName,
  authReady,
  initialJoinCode = '',
  onRoomEntered,
}: HomeScreenProps) {
  const { playClick, playTwistCard } = useSound();

  // Shared game studio settings
  const [mediumMode, setMediumMode] = useState<MediumSelectionMode>('roulette');
  const [twistsEnabled, setTwistsEnabled] = useState(true);
  const [multiplayerMode, setMultiplayerMode] = useState<'classic' | 'team_vs'>('classic');
  const [maxSteps, setMaxSteps] = useState(5);

  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resolvedName = displayName.trim() || 'Sketcher';

  const handleStartSolo = async (mode: 'solo_chain' | 'solo_decode') => {
    if (!authReady || busyAction) return;
    playClick();
    setErrorMsg(null);
    setBusyAction(mode);
    try {
      const created = await createRoom({
        displayName: resolvedName,
        mode,
        mediumMode,
        maxSteps: mode === 'solo_decode' ? 3 : 5,
        turnSeconds: 90,
        twistsEnabled,
      });
      const started = await startGame(created.id);
      if (twistsEnabled) {
        playTwistCard();
      }
      onRoomEntered(started);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not start solo studio',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateMultiplayer = async (mode: GameMode) => {
    if (!authReady || busyAction) return;
    playClick();
    setErrorMsg(null);
    setBusyAction('create_multi');
    try {
      const created = await createRoom({
        displayName: resolvedName,
        mode,
        mediumMode,
        maxSteps,
        turnSeconds: 60,
        twistsEnabled,
        team: mode === 'team_vs' ? 'coral' : 'none',
      });
      onRoomEntered(created);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not create room',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authReady || busyAction) return;
    const cleanCode = joinCode.trim().toUpperCase();
    if (cleanCode.length < 4) {
      setErrorMsg('Enter a 6-character room code to hop onto the wire.');
      return;
    }
    playClick();
    setErrorMsg(null);
    setBusyAction('join_multi');
    try {
      const joined = await joinRoom({
        code: cleanCode,
        displayName: resolvedName,
      });
      onRoomEntered(joined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join room');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
      {/* Hero Section */}
      <section className="sketch-card relative overflow-hidden bg-[#FFFDF8] p-6 sm:p-8">
        <div className="flex flex-col items-center gap-6 md:flex-row md:justify-between">
          <div className="max-w-xl space-y-4 text-center md:text-left">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 md:justify-start">
              <DoodleBadge kind="image" label="Images" size="sm" />
              <DoodleBadge kind="text" label="Micro-Text" size="sm" />
              <DoodleBadge kind="web_snapshot" label="Web Snapshots" size="sm" />
            </div>

            <h1 className="font-display text-4xl font-bold tracking-tight text-[#1F2430] sm:text-5xl">
              Pass a prompt down the tin-can wire.
            </h1>

            {/* Hand-drawn squiggle divider */}
            <svg
              width="210"
              height="14"
              viewBox="0 0 210 14"
              fill="none"
              aria-hidden="true"
              className="mx-auto md:mx-0"
            >
              <path
                d="M 3 8 Q 22 2, 42 8 T 84 8 T 126 8 T 168 8 T 207 7"
                stroke="#FF6B5B"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>

            <p className="text-base leading-relaxed text-[#5C6475] sm:text-lg">
              Write a prompt. Let Gemini Nano Banana 3 turn it into art, text,
              or a mini web app. Watch the message mutate down the wire!
            </p>

            {/* Nickname Input */}
            <div className="pt-1">
              <label
                htmlFor="player-nickname-input"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5C6475]"
              >
                Your Studio Name
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  id="player-nickname-input"
                  type="text"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => onChangeDisplayName(e.target.value)}
                  placeholder="Sketcher"
                  aria-label="Your studio nickname"
                  className="sketch-input w-full px-4 py-2.5 text-base font-semibold text-[#1F2430] sm:max-w-xs"
                />
                <span className="font-hand text-base text-[#5C6475]">
                  {authReady ? 'Wire connected & ready!' : 'Connecting tin cans...'}
                </span>
              </div>
            </div>
          </div>

          <div className="shrink-0">
            <TinCanMascot mood="idle" size="lg" />
          </div>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="sketch-card-sm flex items-center justify-between gap-3 bg-[#FF6B5B]/15 px-4 py-3 text-sm font-semibold text-[#1F2430]"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="rounded-md border border-[#1F2430] bg-[#FFFDF8] px-2 py-0.5 text-xs font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Shared Studio Dial: Medium & Twists */}
      <section
        aria-label="Round settings"
        className="sketch-card-sm bg-[#FFFDF8] p-4 sm:p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5C6475]">
                Medium Mode
              </span>
              <span className="font-hand text-sm text-[#5C6475]">
                (How Gemini transforms each step)
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {MEDIUM_OPTIONS.map((opt) => {
                const selected = mediumMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      playClick();
                      setMediumMode(opt.value);
                    }}
                    aria-pressed={selected}
                    aria-label={`Medium mode: ${opt.label}`}
                    className={`sketch-button px-3 py-1.5 text-xs font-bold ${
                      selected
                        ? 'bg-[#FFD166] text-[#1F2430]'
                        : 'bg-[#FAF6EE] text-[#5C6475] hover:bg-[#FFFDF8]'
                    }`}
                    title={opt.hint}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playTwistCard();
                setTwistsEnabled((prev) => !prev);
              }}
              aria-pressed={twistsEnabled}
              aria-label={twistsEnabled ? 'Disable twist cards' : 'Enable twist cards'}
              className={`sketch-button flex items-center gap-2 px-4 py-2 text-xs font-bold ${
                twistsEnabled
                  ? 'bg-[#FFD166]/70 text-[#1F2430]'
                  : 'bg-[#FAF6EE] text-[#5C6475]'
              }`}
            >
              <DoodleBadge kind="twist" size="sm" />
              <span>
                Twist Cards: {twistsEnabled ? 'ON (Wild Modifiers!)' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Play Cards: Solo + Multiplayer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Solo Quick-Start Card */}
        <section className="sketch-card flex flex-col justify-between gap-5 bg-[#FFFDF8] p-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <DoodleBadge kind="solo" label="Solo Studio" size="md" />
              <span className="font-hand text-base text-[#5C6475]">
                Instant Play — No Lobby Wait
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#1F2430]">
              Play Solo vs. Tin-Can AI
            </h2>
            <p className="text-sm text-[#5C6475]">
              Kick off a full telephone chain with AI relay hops, or jump
              straight into decoding a secret AI transmission.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!authReady || busyAction !== null}
              onClick={() => handleStartSolo('solo_chain')}
              aria-label="Start Solo Relay Chain"
              className="sketch-button flex flex-col items-start gap-1.5 bg-[#6C8CFF] p-4 text-left text-white"
            >
              <span className="text-base font-bold">
                {busyAction === 'solo_chain' ? 'Dialing Wire...' : 'Solo Relay Chain'}
              </span>
              <span className="text-xs text-white/90">
                Write a seed, let AI bounce it across mediums, then guess the
                final drift!
              </span>
            </button>

            <button
              type="button"
              disabled={!authReady || busyAction !== null}
              onClick={() => handleStartSolo('solo_decode')}
              aria-label="Start Mystery Decode"
              className="sketch-button flex flex-col items-start gap-1.5 bg-[#2EC4B6] p-4 text-left text-[#1F2430]"
            >
              <span className="text-base font-bold">
                {busyAction === 'solo_decode' ? 'Tuning Static...' : 'Mystery Decode'}
              </span>
              <span className="text-xs text-[#1F2430]/85">
                Decode a secret 2-hop AI artifact and see how close your guess
                lands!
              </span>
            </button>
          </div>
        </section>

        {/* Multiplayer Card */}
        <section className="sketch-card flex flex-col justify-between gap-5 bg-[#FFFDF8] p-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <DoodleBadge kind="team" label="Multiplayer Party" size="md" />
              <span className="font-hand text-base text-[#5C6475]">
                2+ Players Live
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#1F2430]">
              Host or Join a Table
            </h2>

            {/* Mode & Steps Picker */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setMultiplayerMode('classic');
                }}
                aria-pressed={multiplayerMode === 'classic'}
                className={`sketch-button px-3 py-1.5 text-xs font-bold ${
                  multiplayerMode === 'classic'
                    ? 'bg-[#FF6B5B] text-white'
                    : 'bg-[#FAF6EE] text-[#1F2430]'
                }`}
              >
                Classic Passing
              </button>
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setMultiplayerMode('team_vs');
                }}
                aria-pressed={multiplayerMode === 'team_vs'}
                className={`sketch-button px-3 py-1.5 text-xs font-bold ${
                  multiplayerMode === 'team_vs'
                    ? 'bg-[#2EC4B6] text-[#1F2430]'
                    : 'bg-[#FAF6EE] text-[#1F2430]'
                }`}
              >
                Team Coral vs Team Mint
              </button>

              <label className="ml-auto flex items-center gap-1.5 text-xs font-bold text-[#5C6475]">
                <span>Steps:</span>
                <select
                  aria-label="Number of chain steps"
                  value={maxSteps}
                  onChange={(e) => {
                    playClick();
                    setMaxSteps(Number(e.target.value));
                  }}
                  className="sketch-input px-2 py-1 text-xs font-bold text-[#1F2430]"
                >
                  <option value={3}>3 Steps</option>
                  <option value={4}>4 Steps</option>
                  <option value={5}>5 Steps</option>
                  <option value={6}>6 Steps</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={!authReady || busyAction !== null}
              onClick={() => handleCreateMultiplayer(multiplayerMode)}
              aria-label="Create multiplayer room"
              className="sketch-button w-full bg-[#FF6B5B] px-5 py-3 text-sm font-bold text-white"
            >
              {busyAction === 'create_multi'
                ? 'Setting Up Table...'
                : multiplayerMode === 'team_vs'
                  ? 'Create Team Coral vs Team Mint Room'
                  : 'Create Classic Party Room'}
            </button>
          </div>

          <form
            onSubmit={handleJoinRoom}
            className="border-t-2 border-dashed border-[#1F2430]/20 pt-4"
          >
            <label
              htmlFor="join-room-code-input"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5C6475]"
            >
              Have a Room Code?
            </label>
            <div className="flex gap-2">
              <input
                id="join-room-code-input"
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABCD23"
                aria-label="Enter 6-character room code"
                className="sketch-input font-mono-code w-full px-3.5 py-2 text-sm font-bold uppercase tracking-widest text-[#1F2430]"
              />
              <button
                type="submit"
                disabled={!authReady || busyAction !== null}
                aria-label="Join room"
                className="sketch-button shrink-0 bg-[#FFD166] px-5 py-2 text-sm font-bold text-[#1F2430]"
              >
                {busyAction === 'join_multi' ? 'Joining...' : 'Join'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* How to Play 3-Step Visual Strip */}
      <section
        aria-label="How to play Prompt Telephone"
        className="sketch-card-sm bg-[#FFFDF8] p-5 sm:p-6"
      >
        <h2 className="mb-4 text-center font-display text-lg font-bold text-[#1F2430]">
          How the Wire Works
        </h2>
        <div className="flex flex-col items-center justify-center gap-3 md:flex-row md:gap-4">
          <div className="flex flex-1 items-center gap-3 rounded-xl border-2 border-[#1F2430] bg-[#FAF6EE] p-3.5 w-full">
            <DoodleBadge kind="text" size="lg" />
            <div>
              <p className="text-sm font-bold text-[#1F2430]">1. Prompt</p>
              <p className="text-xs text-[#5C6475]">
                Start a wild idea or react to a twist card.
              </p>
            </div>
          </div>

          <SketchWireConnector
            variant="horizontal"
            accent="coral"
            className="hidden md:block"
          />
          <SketchWireConnector
            variant="vertical"
            accent="coral"
            className="md:hidden !h-10"
          />

          <div className="flex flex-1 items-center gap-3 rounded-xl border-2 border-[#1F2430] bg-[#FAF6EE] p-3.5 w-full">
            <DoodleBadge kind="web_snapshot" size="lg" />
            <div>
              <p className="text-sm font-bold text-[#1F2430]">2. Generate</p>
              <p className="text-xs text-[#5C6475]">
                Gemini crafts an image, story, or mini web app.
              </p>
            </div>
          </div>

          <SketchWireConnector
            variant="horizontal"
            accent="mint"
            className="hidden md:block"
          />
          <SketchWireConnector
            variant="vertical"
            accent="mint"
            className="md:hidden !h-10"
          />

          <div className="flex flex-1 items-center gap-3 rounded-xl border-2 border-[#1F2430] bg-[#FAF6EE] p-3.5 w-full">
            <DoodleBadge kind="crown" size="lg" />
            <div>
              <p className="text-sm font-bold text-[#1F2430]">3. Guess &amp; Reveal</p>
              <p className="text-xs text-[#5C6475]">
                Guess what sparked it, then watch the chain unravel!
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
