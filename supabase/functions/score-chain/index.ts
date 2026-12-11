import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { handleCorsOptions, jsonResponse } from '../_shared/cors.ts';
import {
  computeDeterministicSimilarity,
  generateJsonWithGemini,
} from '../_shared/gemini.ts';

interface ScoreRequestBody {
  roomId?: string;
}

interface ScoreJson {
  overallFidelity: number;
  stepScores: number[];
  funnySummary: string;
}

interface StepRow {
  id: string;
  chain_id: string;
  step_index: number;
  author_user_id: string | null;
  is_ai_step: boolean;
  step_kind: 'seed' | 'guess';
  prompt_text: string;
  medium: string;
  twist_applied: { id?: string } | null;
  used_peek: boolean;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return handleCorsOptions();
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Server environment misconfigured' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ error: 'Missing Authorization token' }, 401);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return jsonResponse({ error: 'Invalid or expired JWT' }, 401);
    }

    const body = (await req.json()) as ScoreRequestBody;
    const roomId = body.roomId?.trim();
    if (!roomId) {
      return jsonResponse({ error: 'roomId is required' }, 400);
    }

    const { data: member } = await supabaseAdmin
      .from('room_players')
      .select('id')
      .eq('room_id', roomId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!member) {
      return jsonResponse({ error: 'Forbidden: not a room member' }, 403);
    }

    const { data: room, error: roomErr } = await supabaseAdmin
      .from('rooms')
      .select('*')
      .eq('id', roomId)
      .single();

    if (roomErr || !room) {
      return jsonResponse({ error: 'Room not found' }, 404);
    }

    if (room.status !== 'reveal' && room.status !== 'finished') {
      const { data: allChains } = await supabaseAdmin
        .from('chains')
        .select('id, owner_user_id')
        .eq('room_id', roomId);

      const isAuthorizedToClose =
        room.host_user_id === user.id ||
        (allChains ?? []).some((c) => c.owner_user_id === user.id);

      if (!isAuthorizedToClose) {
        return jsonResponse({ error: 'Room is not in reveal phase yet' }, 400);
      }

      const { data: stepCounts } = await supabaseAdmin
        .from('chain_steps')
        .select('chain_id')
        .eq('room_id', roomId);

      const countsByChain = new Map<string, number>();
      for (const row of stepCounts ?? []) {
        countsByChain.set(row.chain_id, (countsByChain.get(row.chain_id) ?? 0) + 1);
      }

      const allComplete =
        (allChains ?? []).length > 0 &&
        (allChains ?? []).every((c) => (countsByChain.get(c.id) ?? 0) >= room.max_steps);

      if (!allComplete) {
        return jsonResponse({ error: 'Chains have not completed all steps yet' }, 400);
      }

      await supabaseAdmin
        .from('rooms')
        .update({ status: 'reveal', step_deadline: null })
        .eq('id', roomId);
    }

    const { data: chains, error: chainsErr } = await supabaseAdmin
      .from('chains')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at');

    if (chainsErr) {
      throw new Error(`Failed to fetch chains: ${chainsErr.message}`);
    }

    const scoredChains: Array<{ chainId: string; fidelityScore: number; summary: string }> = [];

    for (const chain of chains ?? []) {
      if (chain.fidelity_score !== null) {
        scoredChains.push({
          chainId: chain.id,
          fidelityScore: chain.fidelity_score,
          summary: chain.ai_summary ?? '',
        });
        continue;
      }

      const { data: stepsRaw } = await supabaseAdmin
        .from('chain_steps')
        .select('*')
        .eq('chain_id', chain.id)
        .order('step_index');

      const steps = (stepsRaw ?? []) as StepRow[];
      if (steps.length === 0) continue;

      const seedStep = steps[0];
      const guessSteps = steps.slice(1);

      let overallFidelity = 100;
      let stepScores: number[] = [];
      let funnySummary = 'The tin-can wire stayed crystal clear from start to finish!';

      if (guessSteps.length > 0) {
        const aiResult = await generateJsonWithGemini<ScoreJson>(
          'You are the witty judge of Prompt Telephone. Compare the original seed prompt against each subsequent guess in the chain.',
          [
            `Original seed prompt (step 0): "${seedStep.prompt_text}"`,
            ...guessSteps.map(
              (s) => `Step ${s.step_index} (${s.medium}${s.is_ai_step ? ', AI' : ''}): "${s.prompt_text}"`,
            ),
            'Return raw JSON: {"overallFidelity": <0-100 int comparing seed vs final guess>, "stepScores": [<0-100 int for each guess step in order>], "funnySummary": "<1 playful sentence summarizing how the prompt stayed intact or hilariously drifted>"}',
          ].join('\n'),
          0.5,
        );

        const validAi =
          aiResult &&
          typeof aiResult.overallFidelity === 'number' &&
          Number.isFinite(aiResult.overallFidelity) &&
          Array.isArray(aiResult.stepScores) &&
          aiResult.stepScores.length === guessSteps.length &&
          typeof aiResult.funnySummary === 'string' &&
          aiResult.funnySummary.trim().length > 0;

        if (validAi) {
          overallFidelity = Math.max(0, Math.min(100, Math.round(aiResult.overallFidelity)));
          stepScores = aiResult.stepScores.map((n) =>
            Math.max(0, Math.min(100, Math.round(Number(n) || 0))),
          );
          funnySummary = aiResult.funnySummary.trim();
        } else {
          stepScores = guessSteps.map((s) =>
            computeDeterministicSimilarity(seedStep.prompt_text, s.prompt_text),
          );
          const finalScore = stepScores[stepScores.length - 1] ?? 0;
          const avgScore = Math.round(
            stepScores.reduce((acc, n) => acc + n, 0) / stepScores.length,
          );
          overallFidelity = Math.max(
            0,
            Math.min(100, Math.round(finalScore * 0.7 + avgScore * 0.3)),
          );
          funnySummary =
            overallFidelity >= 75
              ? 'Remarkable signal clarity — the wire carried the idea almost intact!'
              : overallFidelity >= 40
              ? 'A few delightful static ripples warped the message along the wire.'
              : 'Total telephone chaos! The final guess took a wild creative detour.';
        }
      }

      // Atomically set fidelity_score only if still NULL to prevent double-awarding points
      const { data: updatedChain } = await supabaseAdmin
        .from('chains')
        .update({
          fidelity_score: overallFidelity,
          ai_summary: funnySummary,
          status: 'completed',
        })
        .eq('id', chain.id)
        .is('fidelity_score', null)
        .select('id')
        .maybeSingle();

      if (updatedChain) {
        for (let i = 0; i < guessSteps.length; i += 1) {
          await supabaseAdmin
            .from('chain_steps')
            .update({ similarity_score: stepScores[i] ?? 0 })
            .eq('id', guessSteps[i].id);
        }

        // Award base fidelity points to chain owner + +15 blind_peek bonus per un-peeked step
        const bonusesByUser = new Map<string, number>();
        bonusesByUser.set(
          chain.owner_user_id,
          (bonusesByUser.get(chain.owner_user_id) ?? 0) + overallFidelity,
        );

        for (const step of guessSteps) {
          if (
            !step.is_ai_step &&
            step.author_user_id &&
            step.twist_applied?.id === 'blind_peek' &&
            step.used_peek === false
          ) {
            bonusesByUser.set(
              step.author_user_id,
              (bonusesByUser.get(step.author_user_id) ?? 0) + 15,
            );
          }
        }

        for (const [playerUserId, delta] of bonusesByUser.entries()) {
          const { data: playerRow } = await supabaseAdmin
            .from('room_players')
            .select('id, score')
            .eq('room_id', roomId)
            .eq('user_id', playerUserId)
            .maybeSingle();

          if (playerRow) {
            await supabaseAdmin
              .from('room_players')
              .update({ score: (playerRow.score ?? 0) + delta })
              .eq('id', playerRow.id);
          }
        }
      }

      scoredChains.push({
        chainId: chain.id,
        fidelityScore: overallFidelity,
        summary: funnySummary,
      });
    }

    return jsonResponse({ ok: true, chains: scoredChains });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected scoring error';
    console.error('score-chain error:', message);
    return jsonResponse({ error: message }, 500);
  }
});
