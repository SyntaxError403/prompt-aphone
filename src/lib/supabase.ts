import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Chain,
  ChainStep,
  ChainVote,
  Room,
  RoomPlayer,
} from '../types/game';

type RowRecord<T> = { [K in keyof T]: T[K] };

export type Database = {
  public: {
    Tables: {
      rooms: {
        Row: RowRecord<Room>;
        Insert: RowRecord<Partial<Room> & Pick<Room, 'code' | 'host_user_id' | 'mode'>>;
        Update: RowRecord<Partial<Room>>;
        Relationships: [];
      };
      room_players: {
        Row: RowRecord<RoomPlayer>;
        Insert: RowRecord<
          Partial<RoomPlayer> &
            Pick<RoomPlayer, 'room_id' | 'user_id' | 'display_name' | 'avatar_seed'>
        >;
        Update: RowRecord<Partial<RoomPlayer>>;
        Relationships: [];
      };
      chains: {
        Row: RowRecord<Chain>;
        Insert: RowRecord<
          Partial<Chain> & Pick<Chain, 'room_id' | 'owner_user_id' | 'target_steps'>
        >;
        Update: RowRecord<Partial<Chain>>;
        Relationships: [];
      };
      chain_steps: {
        Row: RowRecord<ChainStep>;
        Insert: RowRecord<
          Partial<ChainStep> &
            Pick<ChainStep, 'chain_id' | 'room_id' | 'step_index' | 'step_kind' | 'medium'> & {
              prompt_text: string;
            }
        >;
        Update: RowRecord<Partial<ChainStep>>;
        Relationships: [];
      };
      chain_votes: {
        Row: RowRecord<ChainVote>;
        Insert: RowRecord<
          Partial<ChainVote> &
            Pick<ChainVote, 'room_id' | 'chain_id' | 'voter_user_id' | 'category'>
        >;
        Update: RowRecord<Partial<ChainVote>>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_room_member: {
        Args: { p_room_id: string; p_user_id: string };
        Returns: boolean;
      };
      create_room: {
        Args: {
          p_display_name: string;
          p_mode?: string;
          p_medium_mode?: string;
          p_max_steps?: number;
          p_turn_seconds?: number;
          p_twists_enabled?: boolean;
          p_team?: string;
        };
        Returns: RowRecord<Room>;
      };
      join_room: {
        Args: {
          p_code: string;
          p_display_name: string;
          p_team?: string;
        };
        Returns: RowRecord<Room>;
      };
      toggle_ready: {
        Args: {
          p_room_id: string;
          p_ready: boolean;
          p_team?: string | null;
        };
        Returns: RowRecord<RoomPlayer>;
      };
      start_game: {
        Args: { p_room_id: string };
        Returns: RowRecord<Room>;
      };
      get_my_assignment: {
        Args: { p_room_id: string };
        Returns: unknown;
      };
      submit_step: {
        Args: {
          p_room_id: string;
          p_chain_id: string;
          p_step_index: number;
          p_prompt_text: string;
          p_used_peek?: boolean;
        };
        Returns: RowRecord<ChainStep>;
      };
      force_advance_step: {
        Args: { p_room_id: string };
        Returns: RowRecord<Room>;
      };
      cast_vote: {
        Args: {
          p_room_id: string;
          p_chain_id: string;
          p_category: string;
        };
        Returns: RowRecord<ChainVote>;
      };
      advance_to_reveal: {
        Args: { p_room_id: string };
        Returns: RowRecord<Room>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

const rawUrl = import.meta.env.VITE_SUPABASE_URL;
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
  throw new Error(
    'Missing VITE_SUPABASE_URL environment variable. Add VITE_SUPABASE_URL to your .env.local file.',
  );
}

if (!rawAnonKey || typeof rawAnonKey !== 'string' || !rawAnonKey.trim()) {
  throw new Error(
    'Missing VITE_SUPABASE_ANON_KEY environment variable. Add VITE_SUPABASE_ANON_KEY to your .env.local file.',
  );
}

export const SUPABASE_URL = rawUrl.trim().replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = rawAnonKey.trim();

export const supabase: SupabaseClient<Database> = createClient<Database>(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);

let inflightSessionPromise: Promise<Session> | null = null;

/**
 * Reuses an existing valid Supabase session or signs in anonymously so every
 * player has a real `auth.uid()` JWT with zero login friction.
 */
export async function ensureAnonymousSession(): Promise<Session> {
  const { data: existing, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw new Error(`Unable to inspect auth session: ${sessionErr.message}`);
  }

  const currentSession = existing.session;
  if (currentSession?.access_token && currentSession.user) {
    const expiresAtMs = (currentSession.expires_at ?? 0) * 1000;
    const isNearExpiry = expiresAtMs > 0 && expiresAtMs - Date.now() < 30_000;

    if (!isNearExpiry) {
      return currentSession;
    }

    const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
    if (!refreshErr && refreshed.session?.access_token) {
      return refreshed.session;
    }
  }

  if (!inflightSessionPromise) {
    inflightSessionPromise = (async () => {
      try {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error) {
          throw new Error(`Anonymous sign-in failed: ${error.message}`);
        }
        if (!data.session?.access_token || !data.session.user) {
          throw new Error('Anonymous sign-in did not return an active session.');
        }
        return data.session;
      } finally {
        inflightSessionPromise = null;
      }
    })();
  }

  return inflightSessionPromise;
}
