import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchRoomState,
  getMyAssignment,
  scoreChain,
} from '../lib/gameApi';
import { supabase } from '../lib/supabase';
import type {
  Chain,
  ChainStep,
  ChainVote,
  PendingAssignment,
  Room,
  RoomPlayer,
} from '../types/game';

export interface UseRoomRealtimeResult {
  room: Room | null;
  players: RoomPlayer[];
  chains: Chain[];
  steps: ChainStep[];
  votes: ChainVote[];
  assignment: PendingAssignment | null;
  loading: boolean;
  scoringInProgress: boolean;
  error: string | null;
  clearError: () => void;
  refreshRoomState: () => Promise<void>;
  refreshAssignment: () => Promise<void>;
  triggerScoring: () => Promise<void>;
}

export function useRoomRealtime(roomId: string | null): UseRoomRealtimeResult {
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [chains, setChains] = useState<Chain[]>([]);
  const [steps, setSteps] = useState<ChainStep[]>([]);
  const [votes, setVotes] = useState<ChainVote[]>([]);
  const [assignment, setAssignment] = useState<PendingAssignment | null>(null);
  const [loading, setLoading] = useState(false);
  const [scoringInProgress, setScoringInProgress] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const scoringInFlightRef = useRef(false);
  const autoScoredRoomRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const refreshAssignment = useCallback(async () => {
    if (!roomId) {
      if (mountedRef.current) setAssignment(null);
      return;
    }
    try {
      const next = await getMyAssignment(roomId);
      if (mountedRef.current) {
        setAssignment(next);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const msg =
        err instanceof Error ? err.message : 'Unable to refresh assignment';
      setError(msg);
    }
  }, [roomId]);

  const refreshRoomState = useCallback(async () => {
    if (!roomId) {
      if (mountedRef.current) {
        setRoom(null);
        setPlayers([]);
        setChains([]);
        setSteps([]);
        setVotes([]);
        setAssignment(null);
        setLoading(false);
      }
      return;
    }

    try {
      const snapshot = await fetchRoomState(roomId);
      if (!mountedRef.current) return;
      setRoom(snapshot.room);
      setPlayers(snapshot.players);
      setChains(snapshot.chains);
      setSteps(snapshot.steps);
      setVotes(snapshot.votes);

      if (snapshot.room.status === 'playing') {
        const nextAssignment = await getMyAssignment(roomId);
        if (mountedRef.current) {
          setAssignment(nextAssignment);
        }
      } else {
        setAssignment(null);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const msg =
        err instanceof Error ? err.message : 'Failed to load room state';
      setError(msg);
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [roomId]);

  // Initial load + reset on roomId change
  useEffect(() => {
    autoScoredRoomRef.current = null;
    scoringInFlightRef.current = false;
    setError(null);

    if (!roomId) {
      setRoom(null);
      setPlayers([]);
      setChains([]);
      setSteps([]);
      setVotes([]);
      setAssignment(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    void refreshRoomState();
  }, [roomId, refreshRoomState]);

  // Realtime postgres_changes + broadcast 'artifact_ready' on room:${roomId}
  useEffect(() => {
    if (!roomId) return;

    const channel = supabase
      .channel(`room:${roomId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rooms',
          filter: `id=eq.${roomId}`,
        },
        () => {
          void refreshRoomState();
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'room_players',
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void refreshRoomState();
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chains',
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void refreshRoomState();
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chain_steps',
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void refreshRoomState();
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chain_votes',
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void refreshRoomState();
        },
      )
      .on('broadcast', { event: 'artifact_ready' }, () => {
        void refreshAssignment();
        void refreshRoomState();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomId, refreshAssignment, refreshRoomState]);

  // Refresh assignment whenever current_step or status enters 'playing'
  const roomStatus = room?.status;
  const currentStep = room?.current_step;
  useEffect(() => {
    if (!roomId || roomStatus !== 'playing') return;
    void refreshAssignment();
  }, [roomId, roomStatus, currentStep, refreshAssignment]);

  // Light 1.5s fallback poll while playing & waiting on pending/generating artifact or other players
  const prevStatus = assignment?.previous_step?.artifact_status ?? null;
  const assignmentChainId = assignment?.chain_id ?? null;
  const hasSubmittedCurrent =
    roomStatus === 'playing' &&
    assignmentChainId !== null &&
    typeof currentStep === 'number' &&
    steps.some(
      (s) => s.chain_id === assignmentChainId && s.step_index === currentStep,
    );

  const shouldPollPlaying =
    Boolean(roomId) &&
    roomStatus === 'playing' &&
    (assignment === null ||
      prevStatus === 'pending' ||
      prevStatus === 'generating' ||
      hasSubmittedCurrent);

  useEffect(() => {
    if (!shouldPollPlaying || !roomId) return;

    const timer = window.setInterval(() => {
      void refreshRoomState();
    }, 1500);

    return () => {
      window.clearInterval(timer);
    };
  }, [shouldPollPlaying, roomId, refreshRoomState]);

  const triggerScoring = useCallback(async () => {
    if (!roomId || scoringInFlightRef.current) return;
    scoringInFlightRef.current = true;
    if (mountedRef.current) setScoringInProgress(true);
    try {
      await scoreChain(roomId);
      await refreshRoomState();
    } catch (err) {
      if (mountedRef.current) {
        const msg =
          err instanceof Error ? err.message : 'Failed to score chains';
        setError(msg);
      }
    } finally {
      scoringInFlightRef.current = false;
      if (mountedRef.current) setScoringInProgress(false);
    }
  }, [roomId, refreshRoomState]);

  // Automatically score chains idempotently when entering 'reveal' if any lack fidelity_score
  const hasUnscoredChains =
    chains.length > 0 && chains.some((c) => c.fidelity_score === null);

  useEffect(() => {
    if (
      !roomId ||
      (roomStatus !== 'reveal' && roomStatus !== 'finished') ||
      !hasUnscoredChains ||
      autoScoredRoomRef.current === roomId
    ) {
      return;
    }
    autoScoredRoomRef.current = roomId;
    void triggerScoring();
  }, [roomId, roomStatus, hasUnscoredChains, triggerScoring]);

  return {
    room,
    players,
    chains,
    steps,
    votes,
    assignment,
    loading,
    scoringInProgress,
    error,
    clearError,
    refreshRoomState,
    refreshAssignment,
    triggerScoring,
  };
}
