import type { Chain, ChainVote, RoomPlayer, TeamId } from '../types/game';

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'with',
  'by',
  'from',
  'is',
  'are',
  'was',
  'were',
  'be',
  'as',
  'it',
  'its',
  'this',
  'that',
]);

function normalizeTokens(input: string): string[] {
  const raw = input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (raw.length === 0) return [];
  const meaningful = raw.filter((word) => !STOP_WORDS.has(word));
  return meaningful.length > 0 ? meaningful : raw;
}

function charBigrams(input: string): Set<string> {
  const clean = input.toLowerCase().replace(/[^a-z0-9]/g, '');
  const bigrams = new Set<string>();
  if (clean.length < 2) {
    if (clean.length === 1) bigrams.add(clean);
    return bigrams;
  }
  for (let i = 0; i < clean.length - 1; i += 1) {
    bigrams.add(clean.slice(i, i + 2));
  }
  return bigrams;
}

export function computeDeterministicSimilarity(
  seedPrompt: string,
  guessPrompt: string,
): number {
  const cleanSeed = seedPrompt.trim().toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ');
  const cleanGuess = guessPrompt.trim().toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ');

  if (!cleanSeed || !cleanGuess) return 0;
  if (cleanSeed === cleanGuess) return 100;

  const seedTokens = new Set(normalizeTokens(seedPrompt));
  const guessTokens = new Set(normalizeTokens(guessPrompt));

  let tokenIntersection = 0;
  for (const token of seedTokens) {
    if (guessTokens.has(token)) tokenIntersection += 1;
  }
  const tokenUnion = new Set([...seedTokens, ...guessTokens]).size;
  const tokenJaccard = tokenUnion > 0 ? tokenIntersection / tokenUnion : 0;

  const seedBigrams = charBigrams(seedPrompt);
  const guessBigrams = charBigrams(guessPrompt);
  let bigramIntersection = 0;
  for (const bg of seedBigrams) {
    if (guessBigrams.has(bg)) bigramIntersection += 1;
  }
  const bigramDice =
    seedBigrams.size + guessBigrams.size > 0
      ? (2 * bigramIntersection) / (seedBigrams.size + guessBigrams.size)
      : 0;

  const blended = tokenJaccard * 0.72 + bigramDice * 0.28;
  return Math.max(0, Math.min(100, Math.round(blended * 100)));
}

export const VOTE_AWARD_POINTS = 25;

export function countVotesForChains(
  votes: Pick<ChainVote, 'chain_id'>[],
  chainIds: string[],
): number {
  const idSet = new Set(chainIds);
  let total = 0;
  for (const vote of votes) {
    if (idSet.has(vote.chain_id)) total += 1;
  }
  return total;
}

export function computeTotalScoreWithVotes(
  baseScore: number,
  votes: Pick<ChainVote, 'chain_id' | 'category'>[],
  ownedChainIds: string[],
): number {
  const awardsWon = countVotesForChains(votes, ownedChainIds);
  return baseScore + awardsWon * VOTE_AWARD_POINTS;
}

export interface TeamStanding {
  team: Exclude<TeamId, 'none'>;
  totalScore: number;
  baseScore: number;
  voteBonus: number;
  playerCount: number;
}

export function rankTeams(
  players: Pick<RoomPlayer, 'user_id' | 'team' | 'score'>[],
  chains: Pick<Chain, 'id' | 'owner_user_id' | 'team'>[],
  votes: Pick<ChainVote, 'chain_id' | 'category'>[],
): TeamStanding[] {
  const teams: Array<Exclude<TeamId, 'none'>> = ['coral', 'mint'];

  const standings: TeamStanding[] = teams.map((team) => {
    const teamPlayers = players.filter((p) => p.team === team);
    const baseScore = teamPlayers.reduce((sum, p) => sum + (p.score ?? 0), 0);

    const teamPlayerIds = new Set(teamPlayers.map((p) => p.user_id));
    const teamChainIds = chains
      .filter((c) => c.team === team || teamPlayerIds.has(c.owner_user_id))
      .map((c) => c.id);

    const awardsWon = countVotesForChains(votes, teamChainIds);
    const voteBonus = awardsWon * VOTE_AWARD_POINTS;

    return {
      team,
      baseScore,
      voteBonus,
      totalScore: baseScore + voteBonus,
      playerCount: teamPlayers.length,
    };
  });

  return standings.sort((a, b) => b.totalScore - a.totalScore);
}
