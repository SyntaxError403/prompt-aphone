export type ArtifactMedium = 'image' | 'text' | 'web_snapshot';
export type MediumSelectionMode = 'roulette' | 'cycle' | ArtifactMedium;
export type GameMode = 'solo_chain' | 'solo_decode' | 'classic' | 'team_vs';
export type TeamId = 'none' | 'coral' | 'mint';
export type RoomStatus = 'lobby' | 'playing' | 'reveal' | 'finished';
export type ArtifactStatus = 'pending' | 'generating' | 'ready' | 'failed';
export type VoteCategory = 'favorite' | 'funniest' | 'closest';

export type TwistId =
  | 'no_adjectives'
  | 'eight_words'
  | 'nineties_infomercial'
  | 'tiny_haiku'
  | 'plot_twist_word'
  | 'blind_peek';

export interface TwistCard {
  id: TwistId;
  label: string;
  description: string;
  wildcardWord?: string;
  appliesTo: 'prompt' | 'generation' | 'guess';
}

export interface Room {
  id: string;
  code: string;
  host_user_id: string;
  mode: GameMode;
  status: RoomStatus;
  medium_mode: MediumSelectionMode;
  max_steps: number;
  turn_seconds: number;
  twists_enabled: boolean;
  active_twist: TwistCard | null;
  current_step: number;
  step_deadline: string | null;
  created_at: string;
}

export interface RoomPlayer {
  id: string;
  room_id: string;
  user_id: string;
  display_name: string;
  avatar_seed: string;
  team: TeamId;
  is_host: boolean;
  is_ready: boolean;
  score: number;
  joined_at: string;
}

export interface Chain {
  id: string;
  room_id: string;
  owner_user_id: string;
  team: TeamId;
  target_steps: number;
  status: 'active' | 'completed';
  fidelity_score: number | null;
  ai_summary: string | null;
  created_at: string;
}

export interface ChainStep {
  id: string;
  chain_id: string;
  room_id: string;
  step_index: number;
  author_user_id: string | null;
  is_ai_step: boolean;
  step_kind: 'seed' | 'guess';
  prompt_text?: string;
  medium: ArtifactMedium;
  twist_applied: TwistCard | null;
  used_peek: boolean;
  artifact_status: ArtifactStatus;
  artifact_url: string | null;
  artifact_text: string | null;
  artifact_html: string | null;
  artifact_updated_at: string;
  similarity_score: number | null;
  submitted_at: string;
}

export interface ChainVote {
  id: string;
  room_id: string;
  chain_id: string;
  voter_user_id: string;
  category: VoteCategory;
  created_at: string;
}

export interface PendingAssignment {
  chain_id: string;
  step_index: number;
  assigned_medium: ArtifactMedium;
  active_twist: TwistCard | null;
  previous_step: {
    step_index: number;
    medium: ArtifactMedium;
    artifact_status: ArtifactStatus;
    artifact_url: string | null;
    artifact_text: string | null;
    artifact_html: string | null;
    twist_applied: TwistCard | null;
  } | null;
}
