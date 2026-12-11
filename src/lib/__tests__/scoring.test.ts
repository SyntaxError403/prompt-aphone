import { describe, expect, it } from 'vitest';
import {
  VOTE_AWARD_POINTS,
  computeDeterministicSimilarity,
  computeTotalScoreWithVotes,
  countVotesForChains,
  rankTeams,
} from '../scoring';

describe('computeDeterministicSimilarity', () => {
  it('returns 100 for exact matches ignoring case, punctuation, and extra whitespace', () => {
    expect(
      computeDeterministicSimilarity(
        'A disco flamingo piloting a submarine!',
        '  a disco flamingo   piloting a submarine ',
      ),
    ).toBe(100);
  });

  it('returns 0 when either prompt is empty or punctuation-only', () => {
    expect(computeDeterministicSimilarity('', 'disco flamingo')).toBe(0);
    expect(computeDeterministicSimilarity('disco flamingo', '   ')).toBe(0);
    expect(computeDeterministicSimilarity('!!!', 'disco flamingo')).toBe(0);
  });

  it('scores partial semantic/token overlap higher than unrelated prompts', () => {
    const partial = computeDeterministicSimilarity(
      'A sleepy raccoon baking giant cinnamon rolls in a treehouse',
      'A sleepy raccoon making sweet cinnamon pastries in a treehouse',
    );
    const distant = computeDeterministicSimilarity(
      'A sleepy raccoon baking giant cinnamon rolls in a treehouse',
      'Neon cyber samurai surfing lava waves',
    );

    expect(partial).toBeGreaterThan(30);
    expect(partial).toBeLessThan(100);
    expect(partial).toBeGreaterThan(distant);
  });

  it('returns 0 when there is zero token and zero character bigram overlap', () => {
    expect(computeDeterministicSimilarity('ab cd', 'xy zw')).toBe(0);
  });
});

describe('computeTotalScoreWithVotes & countVotesForChains', () => {
  it('counts only votes targeting owned chains and adds 25 points per award', () => {
    const votes = [
      { chain_id: 'c1', category: 'favorite' as const },
      { chain_id: 'c1', category: 'funniest' as const },
      { chain_id: 'c2', category: 'closest' as const },
      { chain_id: 'c3', category: 'favorite' as const },
    ];

    expect(VOTE_AWARD_POINTS).toBe(25);
    expect(countVotesForChains(votes, ['c1', 'c2'])).toBe(3);
    expect(computeTotalScoreWithVotes(80, votes, ['c1', 'c2'])).toBe(80 + 3 * 25);
    expect(computeTotalScoreWithVotes(65, votes, ['c99'])).toBe(65);
  });
});

describe('rankTeams', () => {
  it('ranks Team Coral vs Team Mint by base score plus live vote bonuses', () => {
    const players = [
      { user_id: 'u1', team: 'coral' as const, score: 70 },
      { user_id: 'u2', team: 'coral' as const, score: 60 },
      { user_id: 'u3', team: 'mint' as const, score: 90 },
      { user_id: 'u4', team: 'mint' as const, score: 50 },
    ];
    const chains = [
      { id: 'ch-coral-1', owner_user_id: 'u1', team: 'coral' as const },
      { id: 'ch-coral-2', owner_user_id: 'u2', team: 'coral' as const },
      { id: 'ch-mint-1', owner_user_id: 'u3', team: 'mint' as const },
      { id: 'ch-mint-2', owner_user_id: 'u4', team: 'mint' as const },
    ];
    // Base totals: Coral = 130, Mint = 140.
    // Coral wins 2 vote awards (+50 -> 180) vs Mint 1 vote award (+25 -> 165).
    const votes = [
      { chain_id: 'ch-coral-1', category: 'favorite' as const },
      { chain_id: 'ch-coral-2', category: 'funniest' as const },
      { chain_id: 'ch-mint-1', category: 'closest' as const },
    ];

    const standings = rankTeams(players, chains, votes);
    expect(standings).toHaveLength(2);
    expect(standings[0]).toEqual({
      team: 'coral',
      baseScore: 130,
      voteBonus: 50,
      totalScore: 180,
      playerCount: 2,
    });
    expect(standings[1]).toEqual({
      team: 'mint',
      baseScore: 140,
      voteBonus: 25,
      totalScore: 165,
      playerCount: 2,
    });
  });

  it('orders Mint first when Mint leads in combined score', () => {
    const players = [
      { user_id: 'u1', team: 'coral' as const, score: 40 },
      { user_id: 'u2', team: 'mint' as const, score: 85 },
    ];
    const chains = [
      { id: 'c1', owner_user_id: 'u1', team: 'coral' as const },
      { id: 'c2', owner_user_id: 'u2', team: 'mint' as const },
    ];
    const standings = rankTeams(players, chains, []);
    expect(standings[0].team).toBe('mint');
    expect(standings[0].totalScore).toBe(85);
    expect(standings[1].team).toBe('coral');
    expect(standings[1].totalScore).toBe(40);
  });
});
