import type {
  Chain,
  ChainStep,
  ChainVote,
  GameMode,
  MediumSelectionMode,
  PendingAssignment,
  Room,
  RoomPlayer,
  TeamId,
  VoteCategory,
} from '../types/game';
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  ensureAnonymousSession,
  supabase,
} from './supabase';

export class GameApiError extends Error {
  readonly retryable: boolean;
  readonly status?: number;

  constructor(
    message: string,
    options?: { retryable?: boolean; status?: number },
  ) {
    super(message);
    this.name = 'GameApiError';
    this.retryable = Boolean(options?.retryable);
    this.status = options?.status;
  }
}

export interface CreateRoomParams {
  displayName: string;
  mode?: GameMode;
  mediumMode?: MediumSelectionMode;
  maxSteps?: number;
  turnSeconds?: number;
  twistsEnabled?: boolean;
  team?: TeamId;
}

export interface JoinRoomParams {
  code: string;
  displayName: string;
  team?: TeamId;
}

export interface ToggleReadyParams {
  roomId: string;
  ready: boolean;
  team?: TeamId | null;
}

export interface SubmitStepParams {
  roomId: string;
  chainId: string;
  stepIndex: number;
  promptText: string;
  usedPeek?: boolean;
}

export interface CastVoteParams {
  roomId: string;
  chainId: string;
  category: VoteCategory;
}

export interface GenerateArtifactParams {
  roomId: string;
  chainId: string;
  stepIndex?: number;
  action?: 'generate_for_step' | 'solo_ai_hop' | 'solo_decode_seed';
}

export interface GenerateArtifactResponse {
  ok: boolean;
  idempotent?: boolean;
  step?: ChainStep;
  aiStep?: ChainStep;
}

export interface ScoreChainResponse {
  ok: boolean;
  chains: Array<{
    chainId: string;
    fidelityScore: number;
    summary: string;
  }>;
}

export interface RoomStateSnapshot {
  room: Room;
  players: RoomPlayer[];
  chains: Chain[];
  steps: ChainStep[];
  votes: ChainVote[];
}

function toGameApiError(error: { message?: string }, fallback: string): GameApiError {
  return new GameApiError(error.message || fallback, { retryable: false });
}

export async function createRoom(params: CreateRoomParams): Promise<Room> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('create_room', {
    p_display_name: params.displayName,
    p_mode: params.mode ?? 'classic',
    p_medium_mode: params.mediumMode ?? 'roulette',
    p_max_steps: params.maxSteps ?? 5,
    p_turn_seconds: params.turnSeconds ?? 60,
    p_twists_enabled: params.twistsEnabled ?? true,
    p_team: params.team ?? 'none',
  });

  if (error || !data) {
    throw toGameApiError(error ?? {}, 'Failed to create room');
  }
  return data;
}

export async function joinRoom(params: JoinRoomParams): Promise<Room> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('join_room', {
    p_code: params.code.trim().toUpperCase(),
    p_display_name: params.displayName,
    p_team: params.team ?? 'none',
  });

  if (error || !data) {
    throw toGameApiError(error ?? {}, 'Failed to join room');
  }
  return data;
}

export async function toggleReady(params: ToggleReadyParams): Promise<RoomPlayer> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('toggle_ready', {
    p_room_id: params.roomId,
    p_ready: params.ready,
    p_team: params.team ?? null,
  });

  if (error || !data) {
    throw toGameApiError(error ?? {}, 'Failed to update readiness');
  }
  return data;
}

export async function startGame(roomId: string): Promise<Room> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('start_game', {
    p_room_id: roomId,
  });

  if (error || !data) {
    throw toGameApiError(error ?? {}, 'Failed to start game');
  }
  return data;
}

export async function getMyAssignment(roomId: string): Promise<PendingAssignment | null> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('get_my_assignment', {
    p_room_id: roomId,
  });

  if (error) {
    throw toGameApiError(error, 'Failed to load current turn assignment');
  }
  if (!data) {
    return null;
  }
  return data as PendingAssignment;
}

export async function submitStep(params: SubmitStepParams): Promise<ChainStep> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('submit_step', {
    p_room_id: params.roomId,
    p_chain_id: params.chainId,
    p_step_index: params.stepIndex,
    p_prompt_text: params.promptText,
    p_used_peek: params.usedPeek ?? false,
  });

  if (error || !data) {
    throw toGameApiError(error ?? {}, 'Failed to submit step');
  }
  return data;
}

export async function forceAdvanceStep(roomId: string): Promise<Room> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('force_advance_step', {
    p_room_id: roomId,
  });

  if (error || !data) {
    throw toGameApiError(error ?? {}, 'Failed to advance turn');
  }
  return data;
}

export async function castVote(params: CastVoteParams): Promise<ChainVote> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('cast_vote', {
    p_room_id: params.roomId,
    p_chain_id: params.chainId,
    p_category: params.category,
  });

  if (error || !data) {
    throw toGameApiError(error ?? {}, 'Failed to cast vote');
  }
  return data;
}

export async function advanceToReveal(roomId: string): Promise<Room> {
  await ensureAnonymousSession();
  const { data, error } = await supabase.rpc('advance_to_reveal', {
    p_room_id: roomId,
  });

  if (error || !data) {
    throw toGameApiError(error ?? {}, 'Failed to enter reveal phase');
  }
  return data;
}

export async function invokeEdgeFunction<
  TResponse,
  TBody extends object = Record<string, unknown>,
>(functionName: string, body: TBody): Promise<TResponse> {
  const session = await ensureAnonymousSession();

  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/functions/v1/${functionName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    throw new GameApiError(`Network error calling ${functionName}: ${msg}`, {
      retryable: true,
    });
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errPayload =
      parsed && typeof parsed === 'object'
        ? (parsed as { error?: unknown; retryable?: unknown })
        : {};
    const message =
      typeof errPayload.error === 'string' && errPayload.error.trim()
        ? errPayload.error
        : `Edge function ${functionName} failed (${response.status})`;
    const retryable =
      typeof errPayload.retryable === 'boolean'
        ? errPayload.retryable
        : response.status >= 500 || response.status === 429;

    throw new GameApiError(message, {
      retryable,
      status: response.status,
    });
  }

  return parsed as TResponse;
}

export async function generateArtifact(
  params: GenerateArtifactParams,
): Promise<GenerateArtifactResponse> {
  return invokeEdgeFunction<GenerateArtifactResponse, GenerateArtifactParams>(
    'generate-artifact',
    params,
  );
}

export async function scoreChain(roomId: string): Promise<ScoreChainResponse> {
  return invokeEdgeFunction<ScoreChainResponse, { roomId: string }>('score-chain', {
    roomId,
  });
}

/**
 * Loads the current room snapshot when permitted by RLS.
 * During 'playing', `steps` only includes steps authored by the current user;
 * during 'reveal' or 'finished', `steps` unlocks all steps in the room.
 */
export async function fetchRoomState(roomId: string): Promise<RoomStateSnapshot> {
  await ensureAnonymousSession();

  const [roomRes, playersRes, chainsRes, stepsRes, votesRes] = await Promise.all([
    supabase.from('rooms').select('*').eq('id', roomId).single(),
    supabase
      .from('room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true })
      .order('id', { ascending: true }),
    supabase
      .from('chains')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true }),
    supabase
      .from('chain_steps')
      .select('*')
      .eq('room_id', roomId)
      .order('step_index', { ascending: true }),
    supabase
      .from('chain_votes')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true }),
  ]);

  if (roomRes.error || !roomRes.data) {
    throw toGameApiError(roomRes.error ?? {}, 'Room not found or access denied');
  }
  if (playersRes.error) {
    throw toGameApiError(playersRes.error, 'Failed to fetch room players');
  }
  if (chainsRes.error) {
    throw toGameApiError(chainsRes.error, 'Failed to fetch room chains');
  }
  if (stepsRes.error) {
    throw toGameApiError(stepsRes.error, 'Failed to fetch chain steps');
  }
  if (votesRes.error) {
    throw toGameApiError(votesRes.error, 'Failed to fetch votes');
  }

  return {
    room: roomRes.data,
    players: playersRes.data ?? [],
    chains: chainsRes.data ?? [],
    steps: stepsRes.data ?? [],
    votes: votesRes.data ?? [],
  };
}
