export type SoundEventName =
  | 'click'
  | 'pencil_submit'
  | 'dial_waiting'
  | 'artifact_ready'
  | 'tick_warning'
  | 'twist_card'
  | 'reveal_step'
  | 'fanfare'
  | 'vote_star';

const STORAGE_MUTED_KEY = 'pt_sound_muted';
const STORAGE_VOLUME_KEY = 'pt_sound_volume';
const DEFAULT_VOLUME = 0.65;

type Listener = () => void;

interface AudioContextWindow {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, value));
}

function readStoredMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(STORAGE_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

function readStoredVolume(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_VOLUME;
    const raw = window.localStorage.getItem(STORAGE_VOLUME_KEY);
    if (raw === null) return DEFAULT_VOLUME;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? clampVolume(parsed) : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors (private browsing / restricted environments)
  }
}

function getAudioContextConstructor(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as AudioContextWindow;
  return win.AudioContext || win.webkitAudioContext || null;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private volume: number;
  private lastPlayedEvent: SoundEventName | null = null;
  private listeners = new Set<Listener>();
  private snapshot: { muted: boolean; volume: number };

  constructor() {
    this.muted = readStoredMuted();
    this.volume = readStoredVolume();
    this.snapshot = { muted: this.muted, volume: this.volume };
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): { muted: boolean; volume: number } => {
    return this.snapshot;
  };

  private notify(): void {
    this.snapshot = { muted: this.muted, volume: this.volume };
    for (const listener of this.listeners) {
      listener();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (this.muted === next) return;
    this.muted = next;
    writeStorage(STORAGE_MUTED_KEY, String(next));
    this.notify();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(vol: number): void {
    const next = clampVolume(vol);
    if (this.volume === next) return;
    this.volume = next;
    writeStorage(STORAGE_VOLUME_KEY, String(next));
    this.notify();
  }

  getLastPlayedEvent(): string | null {
    return this.lastPlayedEvent;
  }

  /**
   * Re-reads persisted state (useful in tests after mutating localStorage).
   */
  syncFromStorage(): void {
    this.muted = readStoredMuted();
    this.volume = readStoredVolume();
    this.notify();
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private recordAndPrepare(event: SoundEventName): AudioContext | null {
    if (this.muted) return null;
    this.lastPlayedEvent = event;
    return this.ensureContext();
  }

  private playTone(
    ctx: AudioContext,
    options: {
      type?: OscillatorType;
      freqStart: number;
      freqEnd?: number;
      delay?: number;
      duration: number;
      gain?: number;
    },
  ): void {
    const start = ctx.currentTime + (options.delay ?? 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = options.type ?? 'sine';
    osc.frequency.setValueAtTime(options.freqStart, start);
    if (options.freqEnd && options.freqEnd !== options.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, options.freqEnd),
        start + options.duration,
      );
    }

    const peak = Math.max(0.0001, (options.gain ?? 0.22) * this.volume);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(peak, start + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + options.duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + options.duration + 0.02);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    options: {
      delay?: number;
      duration: number;
      filterFreq?: number;
      q?: number;
      gain?: number;
    },
  ): void {
    const start = ctx.currentTime + (options.delay ?? 0);
    const frameCount = Math.max(1, Math.floor(ctx.sampleRate * options.duration));
    const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frameCount);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(options.filterFreq ?? 1800, start);
    filter.Q.setValueAtTime(options.q ?? 2.2, start);

    const amp = ctx.createGain();
    const peak = Math.max(0.0001, (options.gain ?? 0.18) * this.volume);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(peak, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + options.duration);

    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);

    source.start(start);
    source.stop(start + options.duration + 0.02);
  }

  playClick = (): void => {
    const ctx = this.recordAndPrepare('click');
    if (!ctx) return;
    this.playTone(ctx, {
      type: 'triangle',
      freqStart: 540,
      freqEnd: 240,
      duration: 0.055,
      gain: 0.18,
    });
  };

  playPencilSubmit = (): void => {
    const ctx = this.recordAndPrepare('pencil_submit');
    if (!ctx) return;
    this.playNoiseBurst(ctx, {
      duration: 0.11,
      filterFreq: 2400,
      q: 1.8,
      gain: 0.16,
    });
    this.playTone(ctx, {
      type: 'triangle',
      freqStart: 440,
      freqEnd: 587.33,
      delay: 0.05,
      duration: 0.12,
      gain: 0.16,
    });
    this.playTone(ctx, {
      type: 'sine',
      freqStart: 659.25,
      delay: 0.12,
      duration: 0.16,
      gain: 0.14,
    });
  };

  playDialWaiting = (): void => {
    const ctx = this.recordAndPrepare('dial_waiting');
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'sine',
        freqStart: freq,
        delay: idx * 0.085,
        duration: 0.14,
        gain: 0.14,
      });
    });
  };

  playArtifactReady = (): void => {
    const ctx = this.recordAndPrepare('artifact_ready');
    if (!ctx) return;
    this.playTone(ctx, {
      type: 'sine',
      freqStart: 587.33,
      delay: 0,
      duration: 0.24,
      gain: 0.18,
    });
    this.playTone(ctx, {
      type: 'triangle',
      freqStart: 880,
      delay: 0.08,
      duration: 0.32,
      gain: 0.16,
    });
    this.playTone(ctx, {
      type: 'sine',
      freqStart: 1174.66,
      delay: 0.14,
      duration: 0.36,
      gain: 0.12,
    });
  };

  playTickWarning = (): void => {
    const ctx = this.recordAndPrepare('tick_warning');
    if (!ctx) return;
    this.playTone(ctx, {
      type: 'square',
      freqStart: 920,
      freqEnd: 680,
      duration: 0.04,
      gain: 0.09,
    });
  };

  playTwistCard = (): void => {
    const ctx = this.recordAndPrepare('twist_card');
    if (!ctx) return;
    this.playNoiseBurst(ctx, {
      duration: 0.07,
      filterFreq: 1400,
      q: 1.4,
      gain: 0.12,
    });
    this.playTone(ctx, {
      type: 'triangle',
      freqStart: 392,
      freqEnd: 784,
      delay: 0.02,
      duration: 0.2,
      gain: 0.16,
    });
    this.playTone(ctx, {
      type: 'sine',
      freqStart: 1046.5,
      delay: 0.14,
      duration: 0.2,
      gain: 0.12,
    });
  };

  playRevealStep = (): void => {
    const ctx = this.recordAndPrepare('reveal_step');
    if (!ctx) return;
    this.playNoiseBurst(ctx, {
      duration: 0.06,
      filterFreq: 1900,
      q: 1.5,
      gain: 0.09,
    });
    this.playTone(ctx, {
      type: 'sine',
      freqStart: 493.88,
      freqEnd: 587.33,
      delay: 0.02,
      duration: 0.16,
      gain: 0.15,
    });
  };

  playFanfare = (): void => {
    const ctx = this.recordAndPrepare('fanfare');
    if (!ctx) return;
    const arpeggio = [
      { freq: 523.25, delay: 0, duration: 0.18, gain: 0.18 },
      { freq: 659.25, delay: 0.09, duration: 0.18, gain: 0.18 },
      { freq: 783.99, delay: 0.18, duration: 0.22, gain: 0.18 },
      { freq: 1046.5, delay: 0.28, duration: 0.45, gain: 0.22 },
      { freq: 783.99, delay: 0.28, duration: 0.42, gain: 0.12 },
    ];
    for (const note of arpeggio) {
      this.playTone(ctx, {
        type: 'triangle',
        freqStart: note.freq,
        delay: note.delay,
        duration: note.duration,
        gain: note.gain,
      });
    }
  };

  playVoteStar = (): void => {
    const ctx = this.recordAndPrepare('vote_star');
    if (!ctx) return;
    this.playTone(ctx, {
      type: 'sine',
      freqStart: 880,
      delay: 0,
      duration: 0.12,
      gain: 0.16,
    });
    this.playTone(ctx, {
      type: 'sine',
      freqStart: 1318.51,
      delay: 0.07,
      duration: 0.22,
      gain: 0.15,
    });
  };
}

export const soundEngine = new SoundEngine();
