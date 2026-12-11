-- Prompt Telephone: Initial Schema, RLS, RPCs, Storage & Realtime

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Core Tables
CREATE TABLE public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  host_user_id uuid NOT NULL,
  mode text NOT NULL CHECK (mode IN ('solo_chain', 'solo_decode', 'classic', 'team_vs')),
  status text NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'playing', 'reveal', 'finished')),
  medium_mode text NOT NULL DEFAULT 'roulette' CHECK (medium_mode IN ('roulette', 'cycle', 'image', 'text', 'web_snapshot')),
  max_steps int NOT NULL DEFAULT 5 CHECK (max_steps >= 2 AND max_steps <= 12),
  turn_seconds int NOT NULL DEFAULT 60 CHECK (turn_seconds >= 15 AND turn_seconds <= 300),
  twists_enabled boolean NOT NULL DEFAULT true,
  active_twist jsonb,
  current_step int NOT NULL DEFAULT 0,
  step_deadline timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.room_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  display_name text NOT NULL,
  avatar_seed text NOT NULL,
  team text NOT NULL DEFAULT 'none' CHECK (team IN ('none', 'coral', 'mint')),
  is_host boolean NOT NULL DEFAULT false,
  is_ready boolean NOT NULL DEFAULT false,
  score int NOT NULL DEFAULT 0,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, user_id)
);

CREATE TABLE public.chains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  owner_user_id uuid NOT NULL,
  team text NOT NULL DEFAULT 'none' CHECK (team IN ('none', 'coral', 'mint')),
  target_steps int NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  fidelity_score int,
  ai_summary text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.chain_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id uuid NOT NULL REFERENCES public.chains(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  step_index int NOT NULL,
  author_user_id uuid,
  is_ai_step boolean NOT NULL DEFAULT false,
  step_kind text NOT NULL CHECK (step_kind IN ('seed', 'guess')),
  prompt_text text NOT NULL,
  medium text NOT NULL CHECK (medium IN ('image', 'text', 'web_snapshot')),
  twist_applied jsonb,
  used_peek boolean NOT NULL DEFAULT false,
  artifact_status text NOT NULL DEFAULT 'pending' CHECK (artifact_status IN ('pending', 'generating', 'ready', 'failed')),
  artifact_url text,
  artifact_text text,
  artifact_html text,
  artifact_updated_at timestamptz NOT NULL DEFAULT now(),
  similarity_score int,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chain_id, step_index)
);

CREATE TABLE public.chain_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  chain_id uuid NOT NULL REFERENCES public.chains(id) ON DELETE CASCADE,
  voter_user_id uuid NOT NULL,
  category text NOT NULL CHECK (category IN ('favorite', 'funniest', 'closest')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, voter_user_id, category)
);

CREATE INDEX idx_rooms_code ON public.rooms (code);
CREATE INDEX idx_room_players_room ON public.room_players (room_id, joined_at, id);
CREATE INDEX idx_chains_room ON public.chains (room_id, created_at);
CREATE INDEX idx_chain_steps_room_step ON public.chain_steps (room_id, step_index);
CREATE INDEX idx_chain_steps_chain_step ON public.chain_steps (chain_id, step_index);
CREATE INDEX idx_chain_votes_room ON public.chain_votes (room_id);

-- 2. Non-Recursive Membership Helper
CREATE OR REPLACE FUNCTION public.is_room_member(p_room_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.room_players rp
    WHERE rp.room_id = p_room_id
      AND rp.user_id = p_user_id
  );
$$;

-- 3. Strict RLS (SELECT only for clients; zero direct client INSERT/UPDATE/DELETE)
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chain_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chain_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY rooms_select_member
  ON public.rooms
  FOR SELECT
  TO authenticated
  USING (public.is_room_member(id, auth.uid()));

CREATE POLICY room_players_select_member
  ON public.room_players
  FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id, auth.uid()));

CREATE POLICY chains_select_member
  ON public.chains
  FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id, auth.uid()));

CREATE POLICY chain_votes_select_member
  ON public.chain_votes
  FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id, auth.uid()));

CREATE POLICY chain_steps_select_blind_safe
  ON public.chain_steps
  FOR SELECT
  TO authenticated
  USING (
    author_user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.rooms r
      WHERE r.id = chain_steps.room_id
        AND r.status IN ('reveal', 'finished')
        AND public.is_room_member(r.id, auth.uid())
    )
  );

-- 4. Internal Deterministic Helpers (Medium, Twist, Assignment)
CREATE OR REPLACE FUNCTION public.resolve_medium_for_step(
  p_room_id uuid,
  p_medium_mode text,
  p_step_index int
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_mediums text[] := ARRAY['image', 'text', 'web_snapshot'];
  v_idx int;
BEGIN
  IF p_medium_mode IN ('image', 'text', 'web_snapshot') THEN
    RETURN p_medium_mode;
  END IF;

  IF p_medium_mode = 'cycle' THEN
    v_idx := ((p_step_index % 3) + 3) % 3 + 1;
    RETURN v_mediums[v_idx];
  END IF;

  v_idx := (abs(hashtext(p_room_id::text || ':' || p_step_index::text)) % 3) + 1;
  RETURN v_mediums[v_idx];
END;
$$;

CREATE OR REPLACE FUNCTION public.pick_twist_for_step(
  p_room_id uuid,
  p_twists_enabled boolean,
  p_step_index int
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_hash int;
  v_twist_idx int;
  v_wildcards text[] := ARRAY['pickle', 'disco', 'submarine', 'kazoo', 'accordion', 'flamingo'];
  v_wildcard text;
BEGIN
  IF NOT COALESCE(p_twists_enabled, false) THEN
    RETURN NULL;
  END IF;

  v_hash := abs(hashtext(p_room_id::text || ':twist:' || p_step_index::text));
  IF p_step_index = 0 THEN
    v_twist_idx := v_hash % 5; -- Skip blind_peek on step 0 where no previous artifact exists
  ELSE
    v_twist_idx := v_hash % 6;
  END IF;

  CASE v_twist_idx
    WHEN 0 THEN
      RETURN jsonb_build_object(
        'id', 'no_adjectives',
        'label', 'No Adjectives!',
        'description', 'Describe scenes using vivid nouns and action verbs only — skip the adjectives.',
        'appliesTo', 'prompt'
      );
    WHEN 1 THEN
      RETURN jsonb_build_object(
        'id', 'eight_words',
        'label', '8-Word Wire',
        'description', 'Tiny wire! Your prompt or guess must be 8 words or fewer.',
        'appliesTo', 'prompt'
      );
    WHEN 2 THEN
      RETURN jsonb_build_object(
        'id', 'nineties_infomercial',
        'label', '90s Infomercial',
        'description', 'Gemini infuses the output with hyped late-night 90s TV infomercial flair.',
        'appliesTo', 'generation'
      );
    WHEN 3 THEN
      RETURN jsonb_build_object(
        'id', 'tiny_haiku',
        'label', 'Tiny Haiku',
        'description', 'Text generations compress into a snappy 5-7-5 haiku.',
        'appliesTo', 'generation'
      );
    WHEN 4 THEN
      v_wildcard := v_wildcards[(abs(hashtext(p_room_id::text || ':wild:' || p_step_index::text)) % 6) + 1];
      RETURN jsonb_build_object(
        'id', 'plot_twist_word',
        'label', 'Wildcard Word',
        'description', format('Sneaks the wildcard "%s" into the transmission!', v_wildcard),
        'wildcardWord', v_wildcard,
        'appliesTo', 'generation'
      );
    ELSE
      RETURN jsonb_build_object(
        'id', 'blind_peek',
        'label', 'Tin-Can Static',
        'description', 'Output starts under sketchbook static! Guess through the peek for +15 bonus points.',
        'appliesTo', 'guess'
      );
  END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION public.compute_assigned_chain_id(
  p_room_id uuid,
  p_user_id uuid,
  p_step_index int
)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_room public.rooms;
  v_player_team text;
  v_coral_count int;
  v_mint_count int;
  v_roster uuid[];
  v_player_pos int;
  v_len int;
  v_target_pos int;
  v_target_owner uuid;
  v_chain_id uuid;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_room.mode IN ('solo_chain', 'solo_decode') THEN
    SELECT c.id INTO v_chain_id
    FROM public.chains c
    WHERE c.room_id = p_room_id
      AND c.owner_user_id = p_user_id
    ORDER BY c.created_at, c.id
    LIMIT 1;
    RETURN v_chain_id;
  END IF;

  IF v_room.mode = 'team_vs' THEN
    SELECT count(*) FILTER (WHERE team = 'coral'),
           count(*) FILTER (WHERE team = 'mint')
    INTO v_coral_count, v_mint_count
    FROM public.room_players
    WHERE room_id = p_room_id;

    SELECT team INTO v_player_team
    FROM public.room_players
    WHERE room_id = p_room_id AND user_id = p_user_id;

    IF v_coral_count >= 2 AND v_mint_count >= 2 AND v_player_team IN ('coral', 'mint') THEN
      SELECT array_agg(user_id ORDER BY joined_at, id)
      INTO v_roster
      FROM public.room_players
      WHERE room_id = p_room_id AND team = v_player_team;
    END IF;
  END IF;

  IF v_roster IS NULL THEN
    SELECT array_agg(user_id ORDER BY joined_at, id)
    INTO v_roster
    FROM public.room_players
    WHERE room_id = p_room_id;
  END IF;

  v_len := COALESCE(array_length(v_roster, 1), 0);
  IF v_len = 0 THEN
    RETURN NULL;
  END IF;

  v_player_pos := array_position(v_roster, p_user_id);
  IF v_player_pos IS NULL THEN
    RETURN NULL;
  END IF;

  -- 0-based index: ((playerIdx - stepIndex) % N + N) % N, then +1 for 1-based pg array
  v_target_pos := ((((v_player_pos - 1) - p_step_index) % v_len + v_len) % v_len) + 1;
  v_target_owner := v_roster[v_target_pos];

  SELECT c.id INTO v_chain_id
  FROM public.chains c
  WHERE c.room_id = p_room_id
    AND c.owner_user_id = v_target_owner
  ORDER BY c.created_at, c.id
  LIMIT 1;

  RETURN v_chain_id;
END;
$$;

-- 5. Client-Facing SECURITY DEFINER RPCs
CREATE OR REPLACE FUNCTION public.create_room(
  p_display_name text,
  p_mode text DEFAULT 'classic',
  p_medium_mode text DEFAULT 'roulette',
  p_max_steps int DEFAULT 5,
  p_turn_seconds int DEFAULT 60,
  p_twists_enabled boolean DEFAULT true,
  p_team text DEFAULT 'none'
)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text;
  v_code text;
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_room public.rooms;
  v_max_steps int;
  v_team text;
  v_attempts int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_name := COALESCE(NULLIF(trim(p_display_name), ''), 'Sketcher');
  v_name := left(v_name, 32);

  IF p_mode NOT IN ('solo_chain', 'solo_decode', 'classic', 'team_vs') THEN
    RAISE EXCEPTION 'Invalid mode: %', p_mode;
  END IF;

  IF p_medium_mode NOT IN ('roulette', 'cycle', 'image', 'text', 'web_snapshot') THEN
    RAISE EXCEPTION 'Invalid medium_mode: %', p_medium_mode;
  END IF;

  IF p_mode = 'solo_decode' THEN
    v_max_steps := 3;
  ELSE
    v_max_steps := GREATEST(2, LEAST(12, COALESCE(p_max_steps, 5)));
    IF p_mode = 'solo_chain' AND v_max_steps % 2 = 0 THEN
      v_max_steps := LEAST(11, v_max_steps + 1);
    END IF;
  END IF;

  v_team := CASE
    WHEN p_mode = 'team_vs' AND p_team NOT IN ('coral', 'mint') THEN 'coral'
    WHEN p_team IN ('none', 'coral', 'mint') THEN p_team
    ELSE 'none'
  END;

  LOOP
    v_attempts := v_attempts + 1;
    v_code := '';
    FOR i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, (floor(random() * length(v_chars))::int + 1), 1);
    END LOOP;

    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.rooms WHERE code = v_code);
    IF v_attempts > 20 THEN
      RAISE EXCEPTION 'Could not allocate room code';
    END IF;
  END LOOP;

  INSERT INTO public.rooms (
    code,
    host_user_id,
    mode,
    status,
    medium_mode,
    max_steps,
    turn_seconds,
    twists_enabled
  )
  VALUES (
    v_code,
    v_uid,
    p_mode,
    'lobby',
    p_medium_mode,
    v_max_steps,
    GREATEST(15, LEAST(300, COALESCE(p_turn_seconds, 60))),
    COALESCE(p_twists_enabled, true)
  )
  RETURNING * INTO v_room;

  INSERT INTO public.room_players (
    room_id,
    user_id,
    display_name,
    avatar_seed,
    team,
    is_host,
    is_ready
  )
  VALUES (
    v_room.id,
    v_uid,
    v_name,
    substr(md5(v_uid::text), 1, 8),
    v_team,
    true,
    true
  );

  RETURN v_room;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_room(
  p_code text,
  p_display_name text,
  p_team text DEFAULT 'none'
)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_name text;
  v_team text;
  v_coral_count int;
  v_mint_count int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE code = upper(trim(COALESCE(p_code, '')))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  v_name := left(COALESCE(NULLIF(trim(p_display_name), ''), 'Sketcher'), 32);

  -- Idempotent if caller is already a member of this room
  IF EXISTS (
    SELECT 1 FROM public.room_players
    WHERE room_id = v_room.id AND user_id = v_uid
  ) THEN
    IF v_room.status = 'lobby' AND trim(COALESCE(p_display_name, '')) <> '' THEN
      UPDATE public.room_players
      SET display_name = v_name
      WHERE room_id = v_room.id AND user_id = v_uid;
    END IF;
    RETURN v_room;
  END IF;

  IF v_room.status <> 'lobby' THEN
    RAISE EXCEPTION 'Game has already started';
  END IF;

  IF v_room.mode = 'team_vs' THEN
    IF p_team IN ('coral', 'mint') THEN
      v_team := p_team;
    ELSE
      SELECT count(*) FILTER (WHERE team = 'coral'),
             count(*) FILTER (WHERE team = 'mint')
      INTO v_coral_count, v_mint_count
      FROM public.room_players
      WHERE room_id = v_room.id;

      v_team := CASE WHEN v_coral_count <= v_mint_count THEN 'coral' ELSE 'mint' END;
    END IF;
  ELSE
    v_team := CASE WHEN p_team IN ('none', 'coral', 'mint') THEN p_team ELSE 'none' END;
  END IF;

  INSERT INTO public.room_players (
    room_id,
    user_id,
    display_name,
    avatar_seed,
    team,
    is_host,
    is_ready
  )
  VALUES (
    v_room.id,
    v_uid,
    v_name,
    substr(md5(v_uid::text), 1, 8),
    v_team,
    false,
    false
  )
  ON CONFLICT (room_id, user_id) DO NOTHING;

  RETURN v_room;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_ready(
  p_room_id uuid,
  p_ready boolean,
  p_team text DEFAULT NULL
)
RETURNS public.room_players
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_player public.room_players;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  IF v_room.status <> 'lobby' THEN
    RAISE EXCEPTION 'Cannot change readiness outside lobby';
  END IF;

  UPDATE public.room_players
  SET is_ready = COALESCE(p_ready, is_ready),
      team = CASE
        WHEN p_team IN ('none', 'coral', 'mint') THEN p_team
        ELSE team
      END
  WHERE room_id = p_room_id
    AND user_id = v_uid
  RETURNING * INTO v_player;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player is not in this room';
  END IF;

  RETURN v_player;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_game(p_room_id uuid)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_player_count int;
  v_start_step int;
  v_player record;
  v_coral_count int := 0;
  v_mint_count int := 0;
  v_assigned_team text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  IF v_room.host_user_id <> v_uid THEN
    RAISE EXCEPTION 'Only the host can start the game';
  END IF;

  IF v_room.status <> 'lobby' THEN
    RAISE EXCEPTION 'Game already started';
  END IF;

  SELECT count(*) INTO v_player_count
  FROM public.room_players
  WHERE room_id = p_room_id;

  IF v_room.mode IN ('classic', 'team_vs') AND v_player_count < 2 THEN
    RAISE EXCEPTION 'Multiplayer modes require at least 2 players';
  END IF;

  IF v_room.mode = 'team_vs' THEN
    SELECT count(*) FILTER (WHERE team = 'coral'),
           count(*) FILTER (WHERE team = 'mint')
    INTO v_coral_count, v_mint_count
    FROM public.room_players
    WHERE room_id = p_room_id;

    FOR v_player IN
      SELECT * FROM public.room_players
      WHERE room_id = p_room_id AND team = 'none'
      ORDER BY joined_at, id
    LOOP
      IF v_coral_count <= v_mint_count THEN
        v_assigned_team := 'coral';
        v_coral_count := v_coral_count + 1;
      ELSE
        v_assigned_team := 'mint';
        v_mint_count := v_mint_count + 1;
      END IF;
      UPDATE public.room_players SET team = v_assigned_team WHERE id = v_player.id;
    END LOOP;
  END IF;

  IF v_room.mode IN ('solo_chain', 'solo_decode') THEN
    INSERT INTO public.chains (room_id, owner_user_id, team, target_steps)
    VALUES (p_room_id, v_room.host_user_id, 'none', v_room.max_steps);
  ELSE
    FOR v_player IN
      SELECT * FROM public.room_players
      WHERE room_id = p_room_id
      ORDER BY joined_at, id
    LOOP
      INSERT INTO public.chains (room_id, owner_user_id, team, target_steps)
      VALUES (p_room_id, v_player.user_id, v_player.team, v_room.max_steps);
    END LOOP;
  END IF;

  v_start_step := CASE WHEN v_room.mode = 'solo_decode' THEN 2 ELSE 0 END;

  UPDATE public.rooms
  SET status = 'playing',
      current_step = v_start_step,
      active_twist = public.pick_twist_for_step(p_room_id, v_room.twists_enabled, v_start_step),
      step_deadline = now() + (v_room.turn_seconds * interval '1 second')
  WHERE id = p_room_id
  RETURNING * INTO v_room;

  RETURN v_room;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_assignment(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_chain_id uuid;
  v_prev public.chain_steps;
  v_prev_json jsonb := NULL;
  v_assigned_medium text;
  v_twist jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_room_member(p_room_id, v_uid) THEN
    RAISE EXCEPTION 'Not a member of this room';
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id;
  IF NOT FOUND OR v_room.status <> 'playing' THEN
    RETURN NULL;
  END IF;

  v_chain_id := public.compute_assigned_chain_id(p_room_id, v_uid, v_room.current_step);
  IF v_chain_id IS NULL THEN
    RETURN NULL;
  END IF;

  IF v_room.current_step > 0 THEN
    SELECT * INTO v_prev
    FROM public.chain_steps
    WHERE chain_id = v_chain_id
      AND step_index = v_room.current_step - 1;

    IF FOUND THEN
      -- Explicitly omit prompt_text, author_user_id, similarity_score!
      v_prev_json := jsonb_build_object(
        'step_index', v_prev.step_index,
        'medium', v_prev.medium,
        'artifact_status', v_prev.artifact_status,
        'artifact_url', v_prev.artifact_url,
        'artifact_text', v_prev.artifact_text,
        'artifact_html', v_prev.artifact_html,
        'twist_applied', v_prev.twist_applied
      );
    ELSE
      v_prev_json := jsonb_build_object(
        'step_index', v_room.current_step - 1,
        'medium', public.resolve_medium_for_step(p_room_id, v_room.medium_mode, v_room.current_step - 1),
        'artifact_status', 'pending',
        'artifact_url', NULL,
        'artifact_text', NULL,
        'artifact_html', NULL,
        'twist_applied', NULL
      );
    END IF;
  END IF;

  v_assigned_medium := public.resolve_medium_for_step(p_room_id, v_room.medium_mode, v_room.current_step);
  v_twist := COALESCE(
    v_room.active_twist,
    public.pick_twist_for_step(p_room_id, v_room.twists_enabled, v_room.current_step)
  );

  RETURN jsonb_build_object(
    'chain_id', v_chain_id,
    'step_index', v_room.current_step,
    'assigned_medium', v_assigned_medium,
    'active_twist', v_twist,
    'previous_step', v_prev_json
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_step(
  p_room_id uuid,
  p_chain_id uuid,
  p_step_index int,
  p_prompt_text text,
  p_used_peek boolean DEFAULT false
)
RETURNS public.chain_steps
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_expected_chain_id uuid;
  v_clean_prompt text;
  v_twist jsonb;
  v_word_count int;
  v_medium text;
  v_step public.chain_steps;
  v_total_chains int;
  v_submitted_steps int;
  v_next_step int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  IF NOT public.is_room_member(p_room_id, v_uid) THEN
    RAISE EXCEPTION 'Not a member of this room';
  END IF;

  IF v_room.status <> 'playing' THEN
    RAISE EXCEPTION 'Room is not currently playing';
  END IF;

  IF p_step_index <> v_room.current_step THEN
    RAISE EXCEPTION 'Step mismatch: expected %, got %', v_room.current_step, p_step_index;
  END IF;

  v_expected_chain_id := public.compute_assigned_chain_id(p_room_id, v_uid, v_room.current_step);
  IF v_expected_chain_id IS NULL OR v_expected_chain_id <> p_chain_id THEN
    RAISE EXCEPTION 'Chain assignment mismatch';
  END IF;

  v_clean_prompt := trim(COALESCE(p_prompt_text, ''));
  IF length(v_clean_prompt) < 1 OR length(v_clean_prompt) > 240 THEN
    RAISE EXCEPTION 'Prompt must be between 1 and 240 characters';
  END IF;

  v_twist := COALESCE(
    v_room.active_twist,
    public.pick_twist_for_step(p_room_id, v_room.twists_enabled, p_step_index)
  );

  IF v_twist IS NOT NULL AND v_twist->>'id' = 'eight_words' THEN
    v_word_count := array_length(regexp_split_to_array(v_clean_prompt, '\s+'), 1);
    IF COALESCE(v_word_count, 0) > 8 THEN
      RAISE EXCEPTION '8-Word Wire twist: keep prompt to 8 words or fewer';
    END IF;
  END IF;

  v_medium := public.resolve_medium_for_step(p_room_id, v_room.medium_mode, p_step_index);

  INSERT INTO public.chain_steps (
    chain_id,
    room_id,
    step_index,
    author_user_id,
    is_ai_step,
    step_kind,
    prompt_text,
    medium,
    twist_applied,
    used_peek,
    artifact_status
  )
  VALUES (
    p_chain_id,
    p_room_id,
    p_step_index,
    v_uid,
    false,
    CASE WHEN p_step_index = 0 THEN 'seed' ELSE 'guess' END,
    v_clean_prompt,
    v_medium,
    v_twist,
    COALESCE(p_used_peek, false),
    'pending'
  )
  ON CONFLICT (chain_id, step_index) DO NOTHING;

  SELECT * INTO v_step
  FROM public.chain_steps
  WHERE chain_id = p_chain_id AND step_index = p_step_index;

  IF v_room.mode IN ('classic', 'team_vs') THEN
    SELECT count(*) INTO v_total_chains
    FROM public.chains
    WHERE room_id = p_room_id AND status = 'active';

    SELECT count(*) INTO v_submitted_steps
    FROM public.chain_steps
    WHERE room_id = p_room_id AND step_index = p_step_index;

    IF v_submitted_steps >= v_total_chains THEN
      v_next_step := v_room.current_step + 1;
      IF v_next_step >= v_room.max_steps THEN
        UPDATE public.rooms
        SET status = 'reveal',
            step_deadline = NULL
        WHERE id = p_room_id;
      ELSE
        UPDATE public.rooms
        SET current_step = v_next_step,
            active_twist = public.pick_twist_for_step(p_room_id, v_room.twists_enabled, v_next_step),
            step_deadline = now() + (v_room.turn_seconds * interval '1 second')
        WHERE id = p_room_id;
      END IF;
    END IF;
  ELSE
    -- Solo modes: final step transitions directly to reveal; intermediate steps advance via generate-artifact solo_ai_hop
    IF v_room.current_step + 1 >= v_room.max_steps THEN
      UPDATE public.rooms
      SET status = 'reveal',
          step_deadline = NULL
      WHERE id = p_room_id;
    END IF;
  END IF;

  RETURN v_step;
END;
$$;

CREATE OR REPLACE FUNCTION public.force_advance_step(p_room_id uuid)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_chain record;
  v_next_step int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  IF NOT public.is_room_member(p_room_id, v_uid) THEN
    RAISE EXCEPTION 'Not a member of this room';
  END IF;

  IF v_room.status <> 'playing' THEN
    RETURN v_room;
  END IF;

  IF v_room.host_user_id <> v_uid AND (v_room.step_deadline IS NULL OR now() < v_room.step_deadline) THEN
    RAISE EXCEPTION 'Turn deadline has not expired yet';
  END IF;

  FOR v_chain IN
    SELECT id FROM public.chains
    WHERE room_id = p_room_id AND status = 'active'
  LOOP
    INSERT INTO public.chain_steps (
      chain_id,
      room_id,
      step_index,
      author_user_id,
      is_ai_step,
      step_kind,
      prompt_text,
      medium,
      twist_applied,
      used_peek,
      artifact_status,
      artifact_text
    )
    VALUES (
      v_chain.id,
      p_room_id,
      v_room.current_step,
      NULL,
      true,
      CASE WHEN v_room.current_step = 0 THEN 'seed' ELSE 'guess' END,
      '[Signal lost — static took over]',
      'text',
      v_room.active_twist,
      false,
      'ready',
      'Static crackled across the wire before the message arrived.'
    )
    ON CONFLICT (chain_id, step_index) DO NOTHING;
  END LOOP;

  v_next_step := v_room.current_step + 1;
  IF v_next_step >= v_room.max_steps THEN
    UPDATE public.rooms
    SET status = 'reveal',
        step_deadline = NULL
    WHERE id = p_room_id
    RETURNING * INTO v_room;
  ELSE
    UPDATE public.rooms
    SET current_step = v_next_step,
        active_twist = public.pick_twist_for_step(p_room_id, v_room.twists_enabled, v_next_step),
        step_deadline = now() + (v_room.turn_seconds * interval '1 second')
    WHERE id = p_room_id
    RETURNING * INTO v_room;
  END IF;

  RETURN v_room;
END;
$$;

CREATE OR REPLACE FUNCTION public.cast_vote(
  p_room_id uuid,
  p_chain_id uuid,
  p_category text
)
RETURNS public.chain_votes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_vote public.chain_votes;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_room_member(p_room_id, v_uid) THEN
    RAISE EXCEPTION 'Not a member of this room';
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id;
  IF NOT FOUND OR v_room.status NOT IN ('reveal', 'finished') THEN
    RAISE EXCEPTION 'Voting is only open during reveal';
  END IF;

  IF p_category NOT IN ('favorite', 'funniest', 'closest') THEN
    RAISE EXCEPTION 'Invalid vote category';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.chains WHERE id = p_chain_id AND room_id = p_room_id) THEN
    RAISE EXCEPTION 'Chain does not belong to room';
  END IF;

  INSERT INTO public.chain_votes (room_id, chain_id, voter_user_id, category)
  VALUES (p_room_id, p_chain_id, v_uid, p_category)
  ON CONFLICT (room_id, voter_user_id, category)
  DO UPDATE SET chain_id = EXCLUDED.chain_id, created_at = now()
  RETURNING * INTO v_vote;

  RETURN v_vote;
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_to_reveal(p_room_id uuid)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  IF v_room.host_user_id <> v_uid AND NOT EXISTS (
    SELECT 1 FROM public.chains WHERE room_id = p_room_id AND owner_user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Only host or solo chain owner can advance to reveal';
  END IF;

  IF v_room.status = 'playing' THEN
    UPDATE public.rooms
    SET status = 'reveal',
        step_deadline = NULL
    WHERE id = p_room_id
    RETURNING * INTO v_room;
  END IF;

  RETURN v_room;
END;
$$;

-- Service-role helper used by Edge Function solo_ai_hop / solo_decode_seed
CREATE OR REPLACE FUNCTION public.advance_solo_to_step(p_room_id uuid, p_next_step int)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.rooms;
BEGIN
  SELECT * INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  IF p_next_step >= v_room.max_steps THEN
    UPDATE public.rooms
    SET status = 'reveal',
        step_deadline = NULL
    WHERE id = p_room_id
    RETURNING * INTO v_room;
  ELSE
    UPDATE public.rooms
    SET current_step = p_next_step,
        active_twist = public.pick_twist_for_step(p_room_id, v_room.twists_enabled, p_next_step),
        step_deadline = now() + (v_room.turn_seconds * interval '1 second')
    WHERE id = p_room_id
    RETURNING * INTO v_room;
  END IF;

  RETURN v_room;
END;
$$;

REVOKE ALL ON FUNCTION public.advance_solo_to_step(uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_solo_to_step(uuid, int) TO service_role;

GRANT EXECUTE ON FUNCTION public.is_room_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_room(text, text, text, int, int, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_room(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_ready(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_game(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_assignment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_step(uuid, uuid, int, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.force_advance_step(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cast_vote(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.advance_to_reveal(uuid) TO authenticated;

-- 6. Storage Bucket for Generated Artifacts
INSERT INTO storage.buckets (id, name, public)
VALUES ('artifacts', 'artifacts', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY artifacts_public_read
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'artifacts');

-- 7. Realtime Publication
ALTER PUBLICATION supabase_realtime
  ADD TABLE public.rooms, public.room_players, public.chains, public.chain_steps, public.chain_votes;
