import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSound } from '../../hooks/useSound';
import {
  advanceToReveal,
  forceAdvanceStep,
  generateArtifact,
  submitStep,
} from '../../lib/gameApi';
import { countWords, validatePromptForTwist } from '../../lib/twists';
import type {
  ArtifactMedium,
  ChainStep,
  PendingAssignment,
  Room,
  RoomPlayer,
} from '../../types/game';
import { DoodleBadge, TinCanMascot } from '../art';
import { ArtifactDisplay } from '../artifacts';

export interface TurnPlayScreenProps {
  room: Room;
  players: RoomPlayer[];
  steps: ChainStep[];
  assignment: PendingAssignment | null;
  currentUserId: string | null;
  onRefreshState: () => Promise<void>;
  onRefreshAssignment: () => Promise<void>;
}

const WILD_PROMPTS = [
  'A disco flamingo piloting a brass submarine through neon soup',
  'Two raccoons running a tiny midnight espresso stand in a treehouse',
  'An astronaut cat teaching a Victorian octopus how to skateboard',
  'A retro toaster launching miniature hot-air balloons over pancakes',
  'A jazz-playing frog conducting an orchestra of glowing fireflies',
  'A medieval knight nervously parallel parking a giant rubber duck',
  'A cactus wearing sunglasses hosting a late-night cooking show',
  'A clockwork pigeon delivering secret paper airplanes across rooftops',
] as const;

const MEDIUM_LABEL: Record<ArtifactMedium, string> = {
  image: 'Polaroid Visual',
  text: 'Sketchbook Note',
  web_snapshot: 'Mini-Web Snapshot',
};

const COMMON_ADJECTIVES = new Set([
  'big',
  'small',
  'tiny',
  'huge',
  'giant',
  'red',
  'blue',
  'green',
  'yellow',
  'purple',
  'pink',
  'happy',
  'sad',
  'funny',
  'shiny',
  'glowing',
  'fuzzy',
  'sleepy',
  'wild',
  'crazy',
  'old',
  'new',
  'fast',
  'slow',
]);

export function TurnPlayScreen({
  room,
  players,
  steps,
  assignment,
  currentUserId,
  onRefreshState,
  onRefreshAssignment,
}: TurnPlayScreenProps) {
  const {
    playClick,
    playPencilSubmit,
    playDialWaiting,
    playArtifactReady,
    playTickWarning,
    playTwistCard,
  } = useSound();

  const [promptText, setPromptText] = useState('');
  const [usedPeek, setUsedPeek] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retryingArtifact, setRetryingArtifact] = useState(false);
  const [advancingExpired, setAdvancingExpired] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedKeys, setSubmittedKeys] = useState<Set<string>>(() => new Set());

  const [soloHopState, setSoloHopState] = useState<{
    status: 'idle' | 'working' | 'failed';
    stepIndex?: number;
    chainId?: string;
    message?: string;
  }>({ status: 'idle' });

  const [decodeSeedState, setDecodeSeedState] = useState<
    'idle' | 'seeding' | 'failed'
  >('idle');

  const [nowMs, setNowMs] = useState(() => Date.now());

  const decodeTriggeredForChainRef = useRef<string | null>(null);
  const lastTwistKeyRef = useRef<string | null>(null);
  const lastReadyKeyRef = useRef<string | null>(null);
  const lastTickSecondRef = useRef<number | null>(null);

  const activeTwist = assignment?.active_twist ?? room.active_twist ?? null;
  const isSoloMode = room.mode === 'solo_chain' || room.mode === 'solo_decode';
  const isHost = room.host_user_id === currentUserId;

  const hasSubmittedCurrent = useMemo(() => {
    if (!assignment) return false;
    const key = `${assignment.chain_id}:${room.current_step}`;
    if (submittedKeys.has(key)) return true;
    return steps.some(
      (s) =>
        s.chain_id === assignment.chain_id &&
        s.step_index === room.current_step &&
        s.author_user_id === currentUserId,
    );
  }, [assignment, room.current_step, steps, submittedKeys, currentUserId]);

  // Live countdown clock
  useEffect(() => {
    if (!room.step_deadline) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timer);
  }, [room.step_deadline]);

  const deadlineMs = room.step_deadline ? Date.parse(room.step_deadline) : null;
  const secondsLeft =
    deadlineMs !== null && Number.isFinite(deadlineMs)
      ? Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000))
      : null;
  const isExpired = deadlineMs !== null && nowMs >= deadlineMs;

  // Reset per-step local composer state when step changes
  useEffect(() => {
    setPromptText('');
    setUsedPeek(false);
    setErrorMsg(null);
    lastTickSecondRef.current = null;
  }, [room.current_step, assignment?.chain_id]);

  // Sound: playTickWarning in final 10 seconds
  useEffect(() => {
    if (
      secondsLeft === null ||
      secondsLeft <= 0 ||
      secondsLeft > 10 ||
      hasSubmittedCurrent ||
      soloHopState.status === 'working'
    ) {
      return;
    }
    if (lastTickSecondRef.current !== secondsLeft) {
      lastTickSecondRef.current = secondsLeft;
      playTickWarning();
    }
  }, [
    secondsLeft,
    hasSubmittedCurrent,
    soloHopState.status,
    playTickWarning,
  ]);

  // Sound: playTwistCard when a new twist appears
  useEffect(() => {
    if (!activeTwist) return;
    const key = `${room.current_step}:${activeTwist.id}:${activeTwist.wildcardWord ?? ''}`;
    if (lastTwistKeyRef.current !== key) {
      lastTwistKeyRef.current = key;
      playTwistCard();
    }
  }, [activeTwist, room.current_step, playTwistCard]);

  // Sound: playArtifactReady when previous_step transitions to ready
  const prevStep = assignment?.previous_step ?? null;
  useEffect(() => {
    if (!prevStep || !assignment) return;
    const key = `${assignment.chain_id}:${prevStep.step_index}`;
    if (prevStep.artifact_status === 'ready' && lastReadyKeyRef.current !== key) {
      lastReadyKeyRef.current = key;
      playArtifactReady();
    }
  }, [prevStep, assignment, playArtifactReady]);

  // Auto-seed Solo Decode on arrival if previous_step is pending
  const runSoloDecodeSeed = useCallback(
    async (chainId: string) => {
      setDecodeSeedState('seeding');
      setErrorMsg(null);
      playDialWaiting();
      try {
        await generateArtifact({
          roomId: room.id,
          chainId,
          action: 'solo_decode_seed',
        });
        setDecodeSeedState('idle');
        await onRefreshState();
        await onRefreshAssignment();
      } catch (err) {
        setDecodeSeedState('failed');
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gemini hit static preparing your Mystery Decode.',
        );
      }
    },
    [room.id, playDialWaiting, onRefreshState, onRefreshAssignment],
  );

  useEffect(() => {
    if (
      room.mode !== 'solo_decode' ||
      !assignment ||
      assignment.previous_step?.artifact_status !== 'pending'
    ) {
      return;
    }
    if (decodeTriggeredForChainRef.current === assignment.chain_id) {
      return;
    }
    decodeTriggeredForChainRef.current = assignment.chain_id;
    void runSoloDecodeSeed(assignment.chain_id);
  }, [room.mode, assignment, runSoloDecodeSeed]);

  const handleRetryPreviousArtifact = async () => {
    if (!assignment?.previous_step || retryingArtifact) return;
    playClick();
    setRetryingArtifact(true);
    setErrorMsg(null);
    try {
      if (room.mode === 'solo_decode') {
        await runSoloDecodeSeed(assignment.chain_id);
      } else {
        await generateArtifact({
          roomId: room.id,
          chainId: assignment.chain_id,
          stepIndex: assignment.previous_step.step_index,
          action: 'generate_for_step',
        });
        await onRefreshAssignment();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Retry failed — try again!',
      );
    } finally {
      setRetryingArtifact(false);
    }
  };

  const runSoloAiHop = async (chainId: string, stepIndex: number) => {
    setSoloHopState({ status: 'working', stepIndex, chainId });
    setErrorMsg(null);
    playDialWaiting();
    try {
      await generateArtifact({
        roomId: room.id,
        chainId,
        stepIndex,
        action: 'solo_ai_hop',
      });
      setSoloHopState({ status: 'idle' });
      await onRefreshState();
      await onRefreshAssignment();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gemini hit static during the AI relay hop.';
      setSoloHopState({
        status: 'failed',
        stepIndex,
        chainId,
        message: msg,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment || submitting) return;

    const validation = validatePromptForTwist(promptText, activeTwist);
    if (!validation.valid) {
      setErrorMsg(validation.reason ?? 'Check your prompt before sending.');
      return;
    }

    const trimmed = promptText.trim();
    const targetChainId = assignment.chain_id;
    const targetStepIndex = assignment.step_index;

    playPencilSubmit();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      await submitStep({
        roomId: room.id,
        chainId: targetChainId,
        stepIndex: targetStepIndex,
        promptText: trimmed,
        usedPeek,
      });

      setSubmittedKeys((prev) => {
        const next = new Set(prev);
        next.add(`${targetChainId}:${targetStepIndex}`);
        return next;
      });
      setPromptText('');
      setUsedPeek(false);

      if (room.mode === 'solo_chain') {
        if (targetStepIndex + 1 < room.max_steps) {
          await runSoloAiHop(targetChainId, targetStepIndex);
        } else {
          await onRefreshState();
          // Fallback in case room status needs explicit reveal transition
          if (room.status === 'playing') {
            try {
              await advanceToReveal(room.id);
            } catch {
              // Already transitioned by submit_step
            }
            await onRefreshState();
          }
        }
      } else if (room.mode === 'solo_decode') {
        await onRefreshState();
      } else {
        // Multiplayer: kick off artifact generation in background for next turn if not final step
        if (targetStepIndex < room.max_steps - 1) {
          void generateArtifact({
            roomId: room.id,
            chainId: targetChainId,
            stepIndex: targetStepIndex,
            action: 'generate_for_step',
          }).catch(() => {
            // Next receiver can also click Retry Signal if transient error occurs
          });
        }
        await onRefreshState();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not submit prompt',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleForceAdvance = async () => {
    if (advancingExpired) return;
    playClick();
    setAdvancingExpired(true);
    setErrorMsg(null);
    try {
      await forceAdvanceStep(room.id);
      await onRefreshState();
      await onRefreshAssignment();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not advance expired turn',
      );
    } finally {
      setAdvancingExpired(false);
    }
  };

  const handleInspireMe = () => {
    playClick();
    const pick = WILD_PROMPTS[Math.floor(Math.random() * WILD_PROMPTS.length)];
    if (activeTwist?.id === 'eight_words') {
      const words = pick.split(/\s+/).slice(0, 8).join(' ');
      setPromptText(words);
    } else {
      setPromptText(pick);
    }
  };

  const wordCount = countWords(promptText);
  const validation = validatePromptForTwist(promptText, activeTwist);
  const adjectiveHint =
    activeTwist?.id === 'no_adjectives'
      ? promptText
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => COMMON_ADJECTIVES.has(w.replace(/[^a-z]/g, '')))
      : [];

  // Solo AI hop thinking / error screen
  if (soloHopState.status === 'working') {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <div
          data-testid="solo-ai-working"
          className="sketch-card flex flex-col items-center gap-5 bg-[#FFFDF8] p-8 text-center animate-pop-in"
        >
          <TinCanMascot mood="thinking" size="lg" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-[#1F2430]">
              Sending your prompt down the wire...
            </h2>
            <p className="font-hand text-xl text-[#5C6475]">
              Gemini Nano Banana 3 is generating your artifact and making an AI
              telephone hop!
            </p>
          </div>
          <div className="h-2.5 w-56 overflow-hidden rounded-full border-2 border-[#1F2430] bg-[#FAF6EE]">
            <div className="h-full w-2/3 animate-pulse bg-[#6C8CFF]" />
          </div>
        </div>
      </div>
    );
  }

  if (soloHopState.status === 'failed') {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <div className="sketch-card flex flex-col items-center gap-4 bg-[#FFFDF8] p-8 text-center">
          <TinCanMascot mood="oops" size="md" />
          <h2 className="font-display text-2xl font-bold text-[#1F2430]">
            Wire Static Interrupted the AI Hop
          </h2>
          <p className="text-sm text-[#5C6475]">
            {soloHopState.message || 'Temporary Gemini error — tap to retry!'}
          </p>
          <button
            type="button"
            onClick={() => {
              if (
                soloHopState.chainId &&
                typeof soloHopState.stepIndex === 'number'
              ) {
                void runSoloAiHop(
                  soloHopState.chainId,
                  soloHopState.stepIndex,
                );
              }
            }}
            className="sketch-button bg-[#FF6B5B] px-6 py-2.5 text-sm font-bold text-white"
          >
            Retry AI Hop
          </button>
        </div>
      </div>
    );
  }

  const isSeedTurn = room.current_step === 0;
  const previousArtifactStatus =
    room.mode === 'solo_decode' && decodeSeedState === 'seeding'
      ? 'generating'
      : room.mode === 'solo_decode' && decodeSeedState === 'failed'
        ? 'failed'
        : prevStep?.artifact_status ?? 'pending';

  const canGuessNow = isSeedTurn || previousArtifactStatus === 'ready';

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
      {/* Step Header + Timer */}
      <section className="sketch-card-sm flex flex-wrap items-center justify-between gap-3 bg-[#FFFDF8] px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="step-counter"
            className="rounded-full border-2 border-[#1F2430] bg-[#FFD166] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#1F2430]"
          >
            Step {room.current_step + 1} of {room.max_steps}
          </span>
          <span className="font-display text-base font-bold text-[#1F2430] sm:text-lg">
            {isSeedTurn
              ? 'Write the Opening Prompt'
              : room.mode === 'solo_decode'
                ? 'Mystery Decode Challenge'
                : 'Guess What Sparked This!'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {secondsLeft !== null && (
            <span
              data-testid="turn-countdown"
              className={`font-mono-code rounded-full border-2 border-[#1F2430] px-3 py-1 text-xs font-bold ${
                secondsLeft <= 10
                  ? 'bg-[#FF6B5B] text-white animate-pulse'
                  : 'bg-[#FAF6EE] text-[#1F2430]'
              }`}
            >
              {secondsLeft > 0 ? `${secondsLeft}s left` : "Time's up!"}
            </span>
          )}

          {!isSoloMode && (isExpired || isHost) && (
            <button
              type="button"
              disabled={advancingExpired || (!isExpired && !isHost)}
              onClick={handleForceAdvance}
              aria-label="Nudge wire and advance expired turn"
              className="sketch-button bg-[#FFFDF8] px-3 py-1 text-xs font-bold text-[#1F2430]"
            >
              {advancingExpired ? 'Advancing...' : 'Nudge Wire'}
            </button>
          )}
        </div>
      </section>

      {/* Active Twist Card Banner */}
      {activeTwist && (
        <section
          data-testid="active-twist-banner"
          className="sketch-card-sm flex flex-col gap-2 bg-[#FFD166]/35 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <DoodleBadge kind="twist" size="md" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#1F2430]">
                  Twist Card Active:
                </span>
                <span className="font-display text-base font-bold text-[#1F2430]">
                  {activeTwist.label}
                </span>
              </div>
              <p className="text-xs text-[#1F2430]/85 sm:text-sm">
                {activeTwist.description}
              </p>
            </div>
          </div>

          {activeTwist.wildcardWord && (
            <span className="shrink-0 self-start rounded-full border-2 border-[#1F2430] bg-[#FFFDF8] px-3 py-1 font-hand text-base font-bold text-[#FF6B5B] sm:self-center">
              Wildcard: {activeTwist.wildcardWord}
            </span>
          )}
        </section>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="sketch-card-sm bg-[#FF6B5B]/15 px-4 py-3 text-sm font-semibold text-[#1F2430]"
        >
          {errorMsg}
        </div>
      )}

      {/* Waiting for assignment or Waiting after submit in multiplayer */}
      {!assignment || (!isSoloMode && hasSubmittedCurrent) ? (
        <section
          data-testid="multiplayer-waiting-card"
          className="sketch-card flex flex-col items-center gap-4 bg-[#FFFDF8] p-8 text-center animate-pop-in"
        >
          <TinCanMascot mood="thinking" size="lg" />
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-[#1F2430]">
              {hasSubmittedCurrent
                ? 'Your wire is buzzing!'
                : 'Tuning your next telephone wire...'}
            </h2>
            <p className="font-hand text-xl text-[#5C6475]">
              Waiting for the rest of the table ({players.length} players
              connected).
            </p>
          </div>
          {isExpired && (
            <button
              type="button"
              disabled={advancingExpired}
              onClick={handleForceAdvance}
              className="sketch-button bg-[#FF6B5B] px-5 py-2.5 text-sm font-bold text-white"
            >
              {advancingExpired
                ? 'Advancing Turn...'
                : 'Advance Expired Turn'}
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-5">
          {/* Step > 0: Show previous artifact to decode */}
          {!isSeedTurn && prevStep && (
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#5C6475]">
                  Incoming Transmission from Previous Step
                </span>
                <DoodleBadge
                  kind={prevStep.medium}
                  label={MEDIUM_LABEL[prevStep.medium]}
                  size="sm"
                />
              </div>

              <ArtifactDisplay
                medium={prevStep.medium}
                status={previousArtifactStatus}
                artifactUrl={prevStep.artifact_url}
                artifactText={prevStep.artifact_text}
                artifactHtml={prevStep.artifact_html}
                twistApplied={prevStep.twist_applied}
                isStaticCleared={usedPeek}
                onClearStatic={() => {
                  playClick();
                  setUsedPeek(true);
                }}
                onRetry={handleRetryPreviousArtifact}
                isRetrying={retryingArtifact || decodeSeedState === 'seeding'}
              />
            </section>
          )}

          {/* Prompt / Guess Composer */}
          <form
            onSubmit={handleSubmit}
            className="sketch-card space-y-4 bg-[#FFFDF8] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="prompt-composer-textarea"
                className="font-display text-lg font-bold text-[#1F2430]"
              >
                {isSeedTurn
                  ? 'Describe something fun & vivid:'
                  : 'What do you think the original prompt was?'}
              </label>

              <div className="flex items-center gap-2">
                <DoodleBadge
                  kind={assignment.assigned_medium}
                  label={
                    room.current_step < room.max_steps - 1
                      ? `Next: ${MEDIUM_LABEL[assignment.assigned_medium]}`
                      : 'Final Guess'
                  }
                  size="sm"
                />
                {isSeedTurn && (
                  <button
                    type="button"
                    onClick={handleInspireMe}
                    aria-label="Insert random wild prompt idea"
                    className="sketch-button bg-[#FAF6EE] px-3 py-1 text-xs font-bold text-[#1F2430]"
                  >
                    Random Wild Idea
                  </button>
                )}
              </div>
            </div>

            <textarea
              id="prompt-composer-textarea"
              rows={3}
              maxLength={240}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              disabled={!canGuessNow || submitting}
              placeholder={
                isSeedTurn
                  ? 'e.g. A sleepy raccoon baking giant cinnamon rolls in a treehouse...'
                  : canGuessNow
                    ? 'Write your best guess of what inspired this artifact...'
                    : 'Waiting for the incoming artifact to finish generating...'
              }
              aria-label={
                isSeedTurn ? 'Opening prompt input' : 'Your prompt guess input'
              }
              className="sketch-input w-full resize-none px-4 py-3 text-base text-[#1F2430]"
            />

            {/* Counters & Twist Helper Feedback */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[#5C6475]">
                <span
                  className={
                    activeTwist?.id === 'eight_words' && wordCount > 8
                      ? 'font-bold text-[#FF6B5B]'
                      : 'font-semibold'
                  }
                >
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                  {activeTwist?.id === 'eight_words' ? ' / 8 max' : ''}
                </span>
                <span>{promptText.length} / 240 chars</span>
              </div>

              {adjectiveHint.length > 0 && (
                <span className="font-semibold text-[#FF6B5B]">
                  No-Adjectives twist: consider swapping “{adjectiveHint[0]}”
                  for a vivid noun or verb!
                </span>
              )}
            </div>

            {!validation.valid && promptText.trim().length > 0 && (
              <p className="text-xs font-bold text-[#FF6B5B]">
                {validation.reason}
              </p>
            )}

            <div className="flex flex-col items-stretch justify-between gap-3 pt-1 sm:flex-row sm:items-center">
              <span className="font-hand text-base text-[#5C6475]">
                {isSeedTurn
                  ? 'Gemini will transform your words right after you send!'
                  : prevStep?.twist_applied?.id === 'blind_peek' && !usedPeek
                    ? 'Blind-Peek Bonus active: +15 pts if you guess without clearing static!'
                    : 'Every guess steers the telephone wire.'}
              </span>

              <button
                type="submit"
                disabled={!canGuessNow || submitting || !validation.valid}
                aria-label="Send prompt down the wire"
                className="sketch-button bg-[#FF6B5B] px-6 py-3 text-sm font-bold text-white"
              >
                {submitting ? 'Sending...' : 'Send Down the Wire!'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
