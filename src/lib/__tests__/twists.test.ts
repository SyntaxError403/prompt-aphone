import { describe, expect, it } from 'vitest';
import {
  TWIST_DECK,
  WILDCARD_WORDS,
  countWords,
  pickTwistForStep,
  resolveMediumForStep,
  validatePromptForTwist,
} from '../twists';

describe('countWords', () => {
  it('returns 0 for empty or whitespace-only strings', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \t\n  ')).toBe(0);
  });

  it('counts whitespace-separated words accurately', () => {
    expect(countWords('flamingo')).toBe(1);
    expect(countWords('  tiny   raccoon\tplaying\nkazoo  ')).toBe(4);
  });
});

describe('validatePromptForTwist', () => {
  const eightWordsTwist = TWIST_DECK.find((t) => t.id === 'eight_words')!;
  const noAdjectivesTwist = TWIST_DECK.find((t) => t.id === 'no_adjectives')!;

  it('rejects empty and whitespace-only prompts', () => {
    expect(validatePromptForTwist('', null).valid).toBe(false);
    expect(validatePromptForTwist('   \n ', eightWordsTwist).valid).toBe(false);
  });

  it('rejects prompts exceeding 240 characters and allows up to 240 characters', () => {
    const exact240 = 'a'.repeat(240);
    const over240 = 'a'.repeat(241);
    expect(validatePromptForTwist(exact240, null)).toEqual({ valid: true });
    const tooLong = validatePromptForTwist(over240, null);
    expect(tooLong.valid).toBe(false);
    expect(tooLong.reason).toContain('240');
  });

  it('enforces eight_words twist limit of <= 8 words', () => {
    const okEight = 'One two three four five six seven eight';
    const nineWords = 'One two three four five six seven eight nine';

    expect(validatePromptForTwist(okEight, eightWordsTwist)).toEqual({ valid: true });

    const rejected = validatePromptForTwist(nineWords, eightWordsTwist);
    expect(rejected.valid).toBe(false);
    expect(rejected.reason).toContain('8 words');
  });

  it('allows more than 8 words when twist is not eight_words', () => {
    const tenWords = 'Raccoon drives submarine past octopus playing accordion near neon pier';
    expect(validatePromptForTwist(tenWords, null)).toEqual({ valid: true });
    expect(validatePromptForTwist(tenWords, noAdjectivesTwist)).toEqual({ valid: true });
  });
});

describe('pickTwistForStep', () => {
  it('returns null when twists are disabled', () => {
    expect(pickTwistForStep(0, false, 'room-seed')).toBeNull();
    expect(pickTwistForStep(2, false, 'room-seed')).toBeNull();
  });

  it('deterministically picks a valid twist card for a given seed and step', () => {
    const first = pickTwistForStep(1, true, 'room-abc');
    const second = pickTwistForStep(1, true, 'room-abc');
    expect(first).not.toBeNull();
    expect(first).toEqual(second);

    const validIds = new Set(TWIST_DECK.map((t) => t.id));
    expect(validIds.has(first!.id)).toBe(true);
  });

  it('attaches a wildcardWord from WILDCARD_WORDS when plot_twist_word is selected', () => {
    let foundPlotTwist = false;
    for (let step = 0; step < 60; step += 1) {
      const twist = pickTwistForStep(step, true, 'wildcard-search');
      if (twist?.id === 'plot_twist_word') {
        foundPlotTwist = true;
        expect(twist.wildcardWord).toBeDefined();
        expect(WILDCARD_WORDS).toContain(twist.wildcardWord);
        expect(twist.description).toContain(twist.wildcardWord!);
        break;
      }
    }
    expect(foundPlotTwist).toBe(true);
  });
});

describe('resolveMediumForStep', () => {
  it('returns locked medium verbatim across all step indices', () => {
    for (const medium of ['image', 'text', 'web_snapshot'] as const) {
      expect(resolveMediumForStep(medium, 0, 'seed')).toBe(medium);
      expect(resolveMediumForStep(medium, 1, 'seed')).toBe(medium);
      expect(resolveMediumForStep(medium, 2, 'seed')).toBe(medium);
    }
  });

  it('cycles deterministically through image -> text -> web_snapshot', () => {
    expect(resolveMediumForStep('cycle', 0)).toBe('image');
    expect(resolveMediumForStep('cycle', 1)).toBe('text');
    expect(resolveMediumForStep('cycle', 2)).toBe('web_snapshot');
    expect(resolveMediumForStep('cycle', 3)).toBe('image');
    expect(resolveMediumForStep('cycle', 4)).toBe('text');
    expect(resolveMediumForStep('cycle', 5)).toBe('web_snapshot');
  });

  it('resolves roulette deterministically for a seed and produces valid mediums', () => {
    const valid = new Set(['image', 'text', 'web_snapshot']);
    const seen = new Set<string>();
    for (let step = 0; step < 20; step += 1) {
      const a = resolveMediumForStep('roulette', step, 'room-42');
      const b = resolveMediumForStep('roulette', step, 'room-42');
      expect(a).toBe(b);
      expect(valid.has(a)).toBe(true);
      seen.add(a);
    }
    expect(seen.size).toBe(3);
  });
});
