import { useEffect, useMemo, useRef, useState } from 'react';
import { useSound } from '../../hooks/useSound';
import { castVote } from '../../lib/gameApi';
import { computeTotalScoreWithVotes, rankTeams } from '../../lib/scoring';
import type {
  Chain,
  ChainStep,
  ChainVote,
  Room,
  RoomPlayer,
  VoteCategory,
} from '../../types/game';
import {
  DoodleBadge,
  PaperConfetti,
  SketchWireConnector,
  TinCanMascot,
} from '../art';
import { ArtifactDisplay } from '../artifacts';

export interface RevealGalleryScreenProps {
  room: Room;
  players: RoomPlayer[];
  chains: Chain[];
  steps: ChainStep[];
  votes: ChainVote[];
  currentUserId: string | null;
  scoringInProgress: boolean;
  onTriggerScoring: () => Promise<void>;
  onRefreshState: () => Promise<void>;
  onLeaveRoom: () => void;
}

const VOTE_BUTTONS: Array<{
  category: VoteCategory;
  label: string;
  accent: string;
}> = [
  { category: 'favorite', label: 'Best Wire (+25)', accent: 'bg-[#FFD166]' },
  { category: 'funniest', label: 'Funniest Drift (+25)', accent: 'bg-[#FF6B5B] text-white' },
  { category: 'closest', label: 'Closest Match (+25)', accent: 'bg-[#2EC4B6]' },
];

export function RevealGalleryScreen({
  room,
  players,
  chains,
  steps,
  votes,
  currentUserId,
  scoringInProgress,
  onTriggerScoring,
  onRefreshState,
  onLeaveRoom,
}: RevealGalleryScreenProps) {
  const { playClick, playFanfare, playRevealStep, playVoteStar } = useSound();
  const [selectedChainId, setSelectedChainId] = useState<string | null>(
    chains[0]?.id ?? null,
  );
  const [votingCategory, setVotingCategory] = useState<VoteCategory | null>(
    null,
  );
  const [voteError, setVoteError] = useState<string | null>(null);
  const fanfarePlayedForRoomRef = useRef<string | null>(null);

  useEffect(() => {
    if (fanfarePlayedForRoomRef.current !== room.id) {
      fanfarePlayedForRoomRef.current = room.id;
      playFanfare();
    }
  }, [room.id, playFanfare]);

  useEffect(() => {
    if (!selectedChainId || !chains.some((c) => c.id === selectedChainId)) {
      setSelectedChainId(chains[0]?.id ?? null);
    }
  }, [chains, selectedChainId]);

  const playerMap = useMemo(() => {
    const map = new Map<string, RoomPlayer>();
    for (const p of players) {
      map.set(p.user_id, p);
    }
    return map;
  }, [players]);

  const teamStandings = useMemo(() => {
    if (room.mode !== 'team_vs') return [];
    return rankTeams(players, chains, votes);
  }, [room.mode, players, chains, votes]);

  const leaderboard = useMemo(() => {
    return players
      .map((player) => {
        const ownedChainIds = chains
          .filter((c) => c.owner_user_id === player.user_id)
          .map((c) => c.id);
        const totalScore = computeTotalScoreWithVotes(
          player.score,
          votes,
          ownedChainIds,
        );
        return {
          player,
          totalScore,
          voteBonus: totalScore - player.score,
        };
      })
      .sort((a, b) => b.totalScore - a.totalScore);
  }, [players, chains, votes]);

  const selectedChain =
    chains.find((c) => c.id === selectedChainId) ?? chains[0] ?? null;

  const selectedChainSteps = useMemo(() => {
    if (!selectedChain) return [];
    return steps
      .filter((s) => s.chain_id === selectedChain.id)
      .sort((a, b) => a.step_index - b.step_index);
  }, [selectedChain, steps]);

  const myVotesByCategory = useMemo(() => {
    const map = new Map<VoteCategory, string>();
    for (const v of votes) {
      if (v.voter_user_id === currentUserId) {
        map.set(v.category, v.chain_id);
      }
    }
    return map;
  }, [votes, currentUserId]);

  const handleCastVote = async (category: VoteCategory) => {
    if (!selectedChain || votingCategory) return;
    playVoteStar();
    setVoteError(null);
    setVotingCategory(category);
    try {
      await castVote({
        roomId: room.id,
        chainId: selectedChain.id,
        category,
      });
      await onRefreshState();
    } catch (err) {
      setVoteError(
        err instanceof Error ? err.message : 'Could not record vote',
      );
    } finally {
      setVotingCategory(null);
    }
  };

  const hasUnscoredChains = chains.some((c) => c.fidelity_score === null);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Celebratory Hero */}
      <section className="sketch-card relative overflow-hidden bg-[#FFFDF8] p-6 text-center sm:p-8">
        <PaperConfetti active />

        <div className="relative z-10 flex flex-col items-center gap-4">
          <TinCanMascot mood="celebrating" size="md" />
          <div className="space-y-1.5">
            <DoodleBadge kind="crown" label="Wire Unraveled!" size="md" />
            <h1 className="font-display text-3xl font-bold text-[#1F2430] sm:text-4xl">
              Reveal Gallery &amp; Drift Scores
            </h1>
            <p className="font-hand text-xl text-[#5C6475]">
              See how every prompt mutated from the first whisper to the final
              guess!
            </p>
          </div>

          {scoringInProgress ? (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#1F2430] bg-[#FFD166]/60 px-4 py-1.5 text-xs font-bold text-[#1F2430]"
            >
              <span className="h-2.5 w-2.5 animate-ping rounded-full bg-[#FF6B5B]" />
              <span>Gemini is judging wire fidelity &amp; writing summaries...</span>
            </div>
          ) : (
            hasUnscoredChains && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  void onTriggerScoring();
                }}
                className="sketch-button bg-[#FFD166] px-4 py-1.5 text-xs font-bold text-[#1F2430]"
              >
                Compute Drift Scores
              </button>
            )
          )}
        </div>
      </section>

      {/* Team Coral vs Team Mint Scoreboard */}
      {room.mode === 'team_vs' && teamStandings.length > 0 && (
        <section
          aria-label="Team Coral vs Team Mint Scoreboard"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          {teamStandings.map((standing, idx) => {
            const isCoral = standing.team === 'coral';
            const isLeader =
              idx === 0 &&
              teamStandings.length > 1 &&
              standing.totalScore > teamStandings[1].totalScore;
            return (
              <div
                key={standing.team}
                data-testid={`team-standing-${standing.team}`}
                className={`sketch-card flex items-center justify-between gap-4 p-5 ${
                  isCoral ? 'bg-[#FF6B5B]/15' : 'bg-[#2EC4B6]/15'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-xl font-bold text-[#1F2430]">
                      {isCoral ? 'Team Coral' : 'Team Mint'}
                    </h2>
                    {isLeader && (
                      <DoodleBadge kind="crown" label="Leading!" size="sm" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#5C6475]">
                    {standing.playerCount} players • Base {standing.baseScore} +
                    Votes {standing.voteBonus}
                  </p>
                </div>

                <div className="text-right">
                  <span className="font-display text-3xl font-bold text-[#1F2430]">
                    {standing.totalScore}
                  </span>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C6475]">
                    pts
                  </p>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Player Leaderboard */}
      {leaderboard.length > 1 && (
        <section
          aria-label="Player Leaderboard"
          className="sketch-card-sm bg-[#FFFDF8] p-4 sm:p-5"
        >
          <h2 className="mb-3 font-display text-lg font-bold text-[#1F2430]">
            Studio Leaderboard
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
            {leaderboard.map(({ player, totalScore, voteBonus }, idx) => (
              <div
                key={player.id}
                className="flex items-center justify-between rounded-xl border-2 border-[#1F2430] bg-[#FAF6EE] px-3.5 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-display text-sm font-bold text-[#5C6475]">
                    #{idx + 1}
                  </span>
                  <span className="truncate text-sm font-bold text-[#1F2430]">
                    {player.display_name}
                  </span>
                </div>
                <div className="shrink-0 text-right">
                  <span className="font-display text-base font-bold text-[#1F2430]">
                    {totalScore} pts
                  </span>
                  {voteBonus > 0 && (
                    <span className="ml-1 text-[10px] font-bold text-[#FF6B5B]">
                      (+{voteBonus})
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Chain Switcher Tabs */}
      {chains.length > 1 && (
        <div
          role="tablist"
          aria-label="Switch between player chains"
          className="flex flex-wrap gap-2"
        >
          {chains.map((chain, idx) => {
            const owner = playerMap.get(chain.owner_user_id);
            const active = chain.id === selectedChain?.id;
            return (
              <button
                key={chain.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  playRevealStep();
                  setSelectedChainId(chain.id);
                }}
                className={`sketch-button flex items-center gap-2 px-4 py-2 text-xs font-bold ${
                  active
                    ? 'bg-[#FFD166] text-[#1F2430]'
                    : 'bg-[#FFFDF8] text-[#5C6475]'
                }`}
              >
                <span>
                  {owner ? `${owner.display_name}'s Wire` : `Wire #${idx + 1}`}
                </span>
                {chain.fidelity_score !== null && (
                  <span className="rounded-full border border-[#1F2430] bg-[#FFFDF8] px-2 py-0.5 text-[10px] font-bold text-[#1F2430]">
                    {chain.fidelity_score}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Chain Summary + Fidelity Gauge + Voting */}
      {selectedChain && (
        <section className="sketch-card space-y-5 bg-[#FFFDF8] p-5 sm:p-6">
          <div className="flex flex-col gap-4 border-b-2 border-dashed border-[#1F2430]/20 pb-5 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-[#1F2430]">
                  {room.mode === 'solo_decode'
                    ? 'Mystery Decode Wire'
                    : `${playerMap.get(selectedChain.owner_user_id)?.display_name ?? 'Player'}'s Chain`}
                </h2>
                {selectedChain.team !== 'none' && (
                  <span
                    className={`rounded-full border-2 border-[#1F2430] px-2.5 py-0.5 text-xs font-bold uppercase ${
                      selectedChain.team === 'coral'
                        ? 'bg-[#FF6B5B] text-white'
                        : 'bg-[#2EC4B6] text-[#1F2430]'
                    }`}
                  >
                    Team {selectedChain.team}
                  </span>
                )}
              </div>

              {selectedChain.ai_summary && (
                <p className="font-hand text-xl text-[#5C6475]">
                  “{selectedChain.ai_summary}”
                </p>
              )}
            </div>

            {/* Drift Fidelity Gauge */}
            <div
              data-testid="chain-fidelity-gauge"
              className="shrink-0 rounded-2xl border-2 border-[#1F2430] bg-[#FAF6EE] px-4 py-3 text-center shadow-[3px_3px_0_#1F2430] min-w-[160px]"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C6475]">
                Drift Fidelity
              </span>
              <div className="font-display text-3xl font-bold text-[#1F2430]">
                {selectedChain.fidelity_score !== null
                  ? `${selectedChain.fidelity_score}%`
                  : '...'}
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full border border-[#1F2430] bg-[#FFFDF8]">
                <div
                  className="h-full bg-[#2EC4B6] transition-all duration-500"
                  style={{
                    width: `${selectedChain.fidelity_score ?? 0}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Award Voting Buttons */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5C6475]">
                Vote Awards for This Chain
              </span>
              {voteError && (
                <span className="text-xs font-bold text-[#FF6B5B]">
                  {voteError}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5">
              {VOTE_BUTTONS.map(({ category, label, accent }) => {
                const pickedHere =
                  myVotesByCategory.get(category) === selectedChain.id;
                const count = votes.filter(
                  (v) =>
                    v.chain_id === selectedChain.id &&
                    v.category === category,
                ).length;

                return (
                  <button
                    key={category}
                    type="button"
                    disabled={votingCategory !== null}
                    onClick={() => handleCastVote(category)}
                    aria-pressed={pickedHere}
                    aria-label={`Vote ${label} for this chain`}
                    className={`sketch-button flex items-center gap-2 px-3.5 py-2 text-xs font-bold ${
                      pickedHere
                        ? `${accent} ring-2 ring-[#1F2430]`
                        : 'bg-[#FAF6EE] text-[#1F2430]'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="rounded-full border border-[#1F2430] bg-[#FFFDF8] px-2 py-0.5 text-[11px] font-bold text-[#1F2430]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step-by-step Chain Timeline */}
          <div className="space-y-2 pt-2">
            {selectedChainSteps.map((step, idx) => {
              const author = step.author_user_id
                ? playerMap.get(step.author_user_id)?.display_name ?? 'Player'
                : step.is_ai_step
                  ? room.mode === 'solo_decode' && step.step_index === 0
                    ? 'Secret AI Seed'
                    : 'Tin-Can AI Hop'
                  : 'Player';

              const hasRenderableArtifact =
                step.artifact_status === 'ready' ||
                Boolean(
                  step.artifact_url || step.artifact_text || step.artifact_html,
                ) ||
                (step.step_index < room.max_steps - 1 &&
                  step.artifact_status !== 'pending');

              return (
                <div
                  key={step.id}
                  data-testid={`reveal-step-${step.step_index}`}
                  className="flex flex-col items-center"
                >
                  <article className="sketch-card-sm w-full space-y-3 bg-[#FAF6EE] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border-2 border-[#1F2430] bg-[#FFFDF8] px-2.5 py-0.5 text-xs font-bold text-[#1F2430]">
                          {step.step_kind === 'seed'
                            ? 'Step 1 • Original Seed'
                            : `Step ${step.step_index + 1} • Guess`}
                        </span>
                        <span className="text-sm font-bold text-[#1F2430]">
                          by {author}
                        </span>
                        {step.twist_applied && (
                          <DoodleBadge
                            kind="twist"
                            label={step.twist_applied.label}
                            size="sm"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <DoodleBadge kind={step.medium} size="sm" />
                        {step.similarity_score !== null && (
                          <span className="rounded-full border-2 border-[#1F2430] bg-[#2EC4B6]/35 px-2.5 py-0.5 text-xs font-bold text-[#1F2430]">
                            {step.similarity_score}% match
                          </span>
                        )}
                      </div>
                    </div>

                    <blockquote className="rounded-xl border-2 border-[#1F2430] bg-[#FFFDF8] px-4 py-3 font-hand text-xl text-[#1F2430]">
                      “{step.prompt_text ?? '[Prompt unavailable]'}”
                    </blockquote>

                    {hasRenderableArtifact && (
                      <ArtifactDisplay
                        medium={step.medium}
                        status={step.artifact_status}
                        artifactUrl={step.artifact_url}
                        artifactText={step.artifact_text}
                        artifactHtml={step.artifact_html}
                        twistApplied={step.twist_applied}
                        enableBlindPeek={false}
                      />
                    )}
                  </article>

                  {idx < selectedChainSteps.length - 1 && (
                    <div className="my-1">
                      <SketchWireConnector
                        variant="vertical"
                        accent={
                          idx % 3 === 0
                            ? 'coral'
                            : idx % 3 === 1
                              ? 'periwinkle'
                              : 'mint'
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Play Again / Back to Studio */}
      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={() => {
            playClick();
            onLeaveRoom();
          }}
          aria-label="Play again or return to studio home"
          className="sketch-button bg-[#6C8CFF] px-8 py-3.5 text-base font-bold text-white"
        >
          Play Again / Back to Studio
        </button>
      </div>
    </div>
  );
}
