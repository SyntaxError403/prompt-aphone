import { beforeEach, describe, expect, it } from 'vitest';
import { SoundEngine, soundEngine } from '../soundEngine';

describe('SoundEngine', () => {
  beforeEach(() => {
    window.localStorage.clear();
    soundEngine.syncFromStorage();
  });

  it('persists mute and volume state in localStorage and clamps volume to [0, 1]', () => {
    const engine = new SoundEngine();
    expect(engine.isMuted()).toBe(false);
    expect(engine.getVolume()).toBeCloseTo(0.65, 2);

    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    expect(window.localStorage.getItem('pt_sound_muted')).toBe('true');

    expect(engine.toggleMute()).toBe(false);
    expect(window.localStorage.getItem('pt_sound_muted')).toBe('false');

    engine.setVolume(1.5);
    expect(engine.getVolume()).toBe(1);
    expect(window.localStorage.getItem('pt_sound_volume')).toBe('1');

    engine.setVolume(-0.4);
    expect(engine.getVolume()).toBe(0);
    expect(window.localStorage.getItem('pt_sound_volume')).toBe('0');

    window.localStorage.setItem('pt_sound_muted', 'true');
    window.localStorage.setItem('pt_sound_volume', '0.42');
    engine.syncFromStorage();
    expect(engine.isMuted()).toBe(true);
    expect(engine.getVolume()).toBeCloseTo(0.42, 2);
  });

  it('safely no-ops when AudioContext is absent in jsdom and records getLastPlayedEvent for all play* triggers', () => {
    const engine = new SoundEngine();

    const triggers: Array<[() => void, string]> = [
      [engine.playClick, 'click'],
      [engine.playPencilSubmit, 'pencil_submit'],
      [engine.playDialWaiting, 'dial_waiting'],
      [engine.playArtifactReady, 'artifact_ready'],
      [engine.playTickWarning, 'tick_warning'],
      [engine.playTwistCard, 'twist_card'],
      [engine.playRevealStep, 'reveal_step'],
      [engine.playFanfare, 'fanfare'],
      [engine.playVoteStar, 'vote_star'],
    ];

    for (const [trigger, expectedEvent] of triggers) {
      expect(() => trigger()).not.toThrow();
      expect(engine.getLastPlayedEvent()).toBe(expectedEvent);
    }
  });

  it('does not update getLastPlayedEvent when muted', () => {
    soundEngine.setMuted(false);
    soundEngine.playClick();
    expect(soundEngine.getLastPlayedEvent()).toBe('click');

    soundEngine.setMuted(true);
    soundEngine.playFanfare();
    expect(soundEngine.getLastPlayedEvent()).toBe('click');
  });
});
