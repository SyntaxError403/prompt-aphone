import { useCallback, useEffect, useState } from 'react';
import { ensureAnonymousSession } from '../lib/supabase';

const STORAGE_DISPLAY_NAME_KEY = 'pt_display_name';
const STORAGE_ACTIVE_ROOM_KEY = 'pt_active_room_code';
const DEFAULT_DISPLAY_NAME = 'Sketcher';

function readStorage(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (value === null || value === '') {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage failures in restricted browsing contexts
  }
}

export interface UsePlayerSessionResult {
  userId: string | null;
  displayName: string;
  setDisplayName: (name: string) => void;
  activeRoomCode: string | null;
  setActiveRoomCode: (code: string | null) => void;
  authReady: boolean;
  authError: string | null;
  retryAuth: () => Promise<void>;
}

export function usePlayerSession(): UsePlayerSessionResult {
  const [userId, setUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [displayName, setDisplayNameState] = useState<string>(() => {
    const stored = readStorage(STORAGE_DISPLAY_NAME_KEY);
    return stored && stored.trim() ? stored : DEFAULT_DISPLAY_NAME;
  });

  const [activeRoomCode, setActiveRoomCodeState] = useState<string | null>(() => {
    const stored = readStorage(STORAGE_ACTIVE_ROOM_KEY);
    if (!stored) return null;
    const normalized = stored.trim().toUpperCase();
    return normalized || null;
  });

  const authenticate = useCallback(async () => {
    setAuthError(null);
    try {
      const session = await ensureAnonymousSession();
      setUserId(session.user.id);
      setAuthReady(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not establish an anonymous player session.';
      setAuthError(message);
      setAuthReady(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await ensureAnonymousSession();
        if (!active) return;
        setUserId(session.user.id);
        setAuthReady(true);
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Could not establish an anonymous player session.';
        setAuthError(message);
        setAuthReady(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setDisplayName = useCallback((name: string) => {
    const clamped = name.slice(0, 32);
    setDisplayNameState(clamped);
    writeStorage(STORAGE_DISPLAY_NAME_KEY, clamped.trim() ? clamped : null);
  }, []);

  const setActiveRoomCode = useCallback((code: string | null) => {
    if (!code || !code.trim()) {
      setActiveRoomCodeState(null);
      writeStorage(STORAGE_ACTIVE_ROOM_KEY, null);
      return;
    }
    const normalized = code.trim().toUpperCase();
    setActiveRoomCodeState(normalized);
    writeStorage(STORAGE_ACTIVE_ROOM_KEY, normalized);
  }, []);

  return {
    userId,
    displayName,
    setDisplayName,
    activeRoomCode,
    setActiveRoomCode,
    authReady,
    authError,
    retryAuth: authenticate,
  };
}
