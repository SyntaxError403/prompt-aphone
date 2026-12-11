import { useCallback, useSyncExternalStore } from 'react';
import { soundEngine } from '../lib/soundEngine';

export interface UseSoundResult {
  muted: boolean;
  volume: number;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (vol: number) => void;
  playClick: () => void;
  playPencilSubmit: () => void;
  playDialWaiting: () => void;
  playArtifactReady: () => void;
  playTickWarning: () => void;
  playTwistCard: () => void;
  playRevealStep: () => void;
  playFanfare: () => void;
  playVoteStar: () => void;
}

export function useSound(): UseSoundResult {
  const state = useSyncExternalStore(
    soundEngine.subscribe,
    soundEngine.getSnapshot,
    soundEngine.getSnapshot,
  );

  const toggleMute = useCallback(() => {
    soundEngine.toggleMute();
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    soundEngine.setMuted(muted);
  }, []);

  const setVolume = useCallback((vol: number) => {
    soundEngine.setVolume(vol);
  }, []);

  return {
    muted: state.muted,
    volume: state.volume,
    toggleMute,
    setMuted,
    setVolume,
    playClick: soundEngine.playClick,
    playPencilSubmit: soundEngine.playPencilSubmit,
    playDialWaiting: soundEngine.playDialWaiting,
    playArtifactReady: soundEngine.playArtifactReady,
    playTickWarning: soundEngine.playTickWarning,
    playTwistCard: soundEngine.playTwistCard,
    playRevealStep: soundEngine.playRevealStep,
    playFanfare: soundEngine.playFanfare,
    playVoteStar: soundEngine.playVoteStar,
  };
}
