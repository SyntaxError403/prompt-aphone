import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TinCanMascot } from './components/art';
import { HomeScreen } from './components/home/HomeScreen';
import { StudioHeader } from './components/layout/StudioHeader';
import { LobbyScreen } from './components/lobby/LobbyScreen';
import { TurnPlayScreen } from './components/play/TurnPlayScreen';
import { RevealGalleryScreen } from './components/reveal/RevealGalleryScreen';
import { usePlayerSession } from './hooks/usePlayerSession';
import { useRoomRealtime } from './hooks/useRoomRealtime';
import { joinRoom } from './lib/gameApi';
import type { Room } from './types/game';

function readUrlRoomParam(): string {
  try {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? code.trim().toUpperCase().slice(0, 8) : '';
  } catch {
    return '';
  }
}

export function App() {
  const {
    userId,
    displayName,
    setDisplayName,
    activeRoomCode,
    setActiveRoomCode,
    authReady,
    authError,
    retryAuth,
  } = usePlayerSession();

  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [recoveringRoom, setRecoveringRoom] = useState(false);
  const recoveredCodeRef = useRef<string | null>(null);

  const initialJoinCode = useMemo(() => readUrlRoomParam(), []);

  const {
    room,
    players,
    chains,
    steps,
    votes,
    assignment,
    loading: roomLoading,
    scoringInProgress,
    error: roomError,
    clearError: clearRoomError,
    refreshRoomState,
    refreshAssignment,
    triggerScoring,
  } = useRoomRealtime(activeRoomId);

  // Automatic pt_active_room_code recovery on reload
  useEffect(() => {
    if (!authReady || !activeRoomCode || activeRoomId) return;
    if (recoveredCodeRef.current === activeRoomCode) return;

    recoveredCodeRef.current = activeRoomCode;
    let cancelled = false;
    setRecoveringRoom(true);

    (async () => {
      try {
        const rejoined = await joinRoom({
          code: activeRoomCode,
          displayName: displayName.trim() || 'Sketcher',
        });
        if (!cancelled) {
          setActiveRoomId(rejoined.id);
        }
      } catch {
        if (!cancelled) {
          setActiveRoomCode(null);
          setActiveRoomId(null);
        }
      } finally {
        if (!cancelled) {
          setRecoveringRoom(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    activeRoomCode,
    activeRoomId,
    displayName,
    setActiveRoomCode,
  ]);

  const handleRoomEntered = useCallback(
    (enteredRoom: Room) => {
      recoveredCodeRef.current = enteredRoom.code;
      setActiveRoomCode(enteredRoom.code);
      setActiveRoomId(enteredRoom.id);
    },
    [setActiveRoomCode],
  );

  const handleLeaveRoom = useCallback(() => {
    recoveredCodeRef.current = null;
    setActiveRoomCode(null);
    setActiveRoomId(null);
    clearRoomError();
  }, [setActiveRoomCode, clearRoomError]);

  const renderBody = () => {
    if (authError) {
      return (
        <div className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-12">
          <div className="sketch-card w-full space-y-4 bg-[#FFFDF8] p-8 text-center">
            <div className="flex justify-center">
              <TinCanMascot mood="oops" size="md" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#1F2430]">
              Could Not Tune the Wire
            </h1>
            <p className="text-sm text-[#5C6475]">{authError}</p>
            <button
              type="button"
              onClick={() => void retryAuth()}
              className="sketch-button bg-[#FF6B5B] px-6 py-2.5 text-sm font-bold text-white"
            >
              Reconnect Wire
            </button>
          </div>
        </div>
      );
    }

    if (!authReady || recoveringRoom || (activeRoomId && roomLoading && !room)) {
      return (
        <div className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-12">
          <div className="sketch-card w-full space-y-4 bg-[#FFFDF8] p-8 text-center">
            <div className="flex justify-center">
              <TinCanMascot mood="thinking" size="md" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#1F2430]">
              {recoveringRoom
                ? 'Rejoining your active room...'
                : 'Warming up the tin-can studio...'}
            </h1>
            <p className="font-hand text-xl text-[#5C6475]">
              Connecting to Supabase &amp; Gemini Nano Banana 3
            </p>
          </div>
        </div>
      );
    }

    if (!activeRoomId || !room) {
      return (
        <HomeScreen
          displayName={displayName}
          onChangeDisplayName={setDisplayName}
          authReady={authReady}
          initialJoinCode={initialJoinCode}
          onRoomEntered={handleRoomEntered}
        />
      );
    }

    if (room.status === 'lobby') {
      return (
        <LobbyScreen
          room={room}
          players={players}
          currentUserId={userId}
          onRefreshState={refreshRoomState}
        />
      );
    }

    if (room.status === 'playing') {
      return (
        <TurnPlayScreen
          room={room}
          players={players}
          steps={steps}
          assignment={assignment}
          currentUserId={userId}
          onRefreshState={refreshRoomState}
          onRefreshAssignment={refreshAssignment}
        />
      );
    }

    return (
      <RevealGalleryScreen
        room={room}
        players={players}
        chains={chains}
        steps={steps}
        votes={votes}
        currentUserId={userId}
        scoringInProgress={scoringInProgress}
        onTriggerScoring={triggerScoring}
        onRefreshState={refreshRoomState}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  };

  return (
    <div className="flex min-h-screen flex-col">
      <StudioHeader
        displayName={displayName}
        room={room}
        onLeaveRoom={handleLeaveRoom}
      />

      {roomError && activeRoomId && (
        <div className="mx-auto mt-4 w-full max-w-4xl px-4 sm:px-6">
          <div
            role="alert"
            className="sketch-card-sm flex items-center justify-between gap-3 bg-[#FF6B5B]/15 px-4 py-2.5 text-sm font-semibold text-[#1F2430]"
          >
            <span>{roomError}</span>
            <button
              type="button"
              onClick={clearRoomError}
              className="rounded border border-[#1F2430] bg-[#FFFDF8] px-2.5 py-0.5 text-xs font-bold"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex flex-1 flex-col">{renderBody()}</main>
    </div>
  );
}

export default App;
