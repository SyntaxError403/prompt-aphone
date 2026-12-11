import type { ArtifactMedium, MediumSelectionMode, TwistCard } from '../types/game';

export const WILDCARD_WORDS = [
  'pickle',
  'disco',
  'submarine',
  'kazoo',
  'accordion',
  'flamingo',
] as const;

export const TWIST_DECK: readonly TwistCard[] = [
  {
    id: 'no_adjectives',
    label: 'No Adjectives!',
    description: 'Describe scenes using vivid nouns and action verbs only — skip the adjectives.',
    appliesTo: 'prompt',
  },
  {
    id: 'eight_words',
    label: '8-Word Wire',
    description: 'Tiny wire! Your prompt or guess must be 8 words or fewer.',
    appliesTo: 'prompt',
  },
  {
    id: 'nineties_infomercial',
    label: '90s Infomercial',
    description: 'Gemini infuses the output with hyped late-night 90s TV infomercial flair.',
    appliesTo: 'generation',
  },
  {
    id: 'tiny_haiku',
    label: 'Tiny Haiku',
    description: 'Text generations compress into a snappy 5-7-5 haiku.',
    appliesTo: 'generation',
  },
  {
    id: 'plot_twist_word',
    label: 'Wildcard Word',
    description: 'Sneaks a surprise wildcard prop into the transmission.',
    appliesTo: 'generation',
  },
  {
    id: 'blind_peek',
    label: 'Tin-Can Static',
    description: 'Output starts under sketchbook static! Guess through the peek for +15 bonus points.',
    appliesTo: 'guess',
  },
] as const;

const MEDIUM_CYCLE: readonly ArtifactMedium[] = ['image', 'text', 'web_snapshot'];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function pickTwistForStep(
  stepIndex: number,
  twistsEnabled: boolean,
  seedInput?: string | number,
): TwistCard | null {
  if (!twistsEnabled) return null;

  const seedStr = seedInput !== undefined ? `${seedInput}:${stepIndex}` : `${stepIndex}:${Math.random()}`;
  const hash = hashString(seedStr);
  const template = TWIST_DECK[hash % TWIST_DECK.length];

  if (template.id === 'plot_twist_word') {
    const word = WILDCARD_WORDS[(hash >>> 4) % WILDCARD_WORDS.length];
    return {
      ...template,
      wildcardWord: word,
      description: `Sneaks the wildcard "${word}" into the transmission!`,
    };
  }

  return { ...template };
}

export interface PromptValidationResult {
  valid: boolean;
  reason?: string;
}

export function validatePromptForTwist(
  prompt: string,
  twist: TwistCard | null,
): PromptValidationResult {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Write a prompt before sending it down the wire.' };
  }
  if (trimmed.length > 240) {
    return { valid: false, reason: 'Prompt must be 240 characters or fewer.' };
  }
  if (twist?.id === 'eight_words') {
    const words = countWords(trimmed);
    if (words > 8) {
      return {
        valid: false,
        reason: `8-Word Wire twist active: keep it to 8 words or fewer (currently ${words}).`,
      };
    }
  }
  return { valid: true };
}

export function resolveMediumForStep(
  mode: MediumSelectionMode,
  stepIndex: number,
  seed?: string | number,
): ArtifactMedium {
  if (mode === 'image' || mode === 'text' || mode === 'web_snapshot') {
    return mode;
  }
  if (mode === 'cycle') {
    const normalizedIndex = ((stepIndex % MEDIUM_CYCLE.length) + MEDIUM_CYCLE.length) % MEDIUM_CYCLE.length;
    return MEDIUM_CYCLE[normalizedIndex];
  }
  // 'roulette'
  const seedStr = seed !== undefined ? `${seed}:${stepIndex}` : `${stepIndex}:${Math.random()}`;
  const idx = hashString(seedStr) % MEDIUM_CYCLE.length;
  return MEDIUM_CYCLE[idx];
}
