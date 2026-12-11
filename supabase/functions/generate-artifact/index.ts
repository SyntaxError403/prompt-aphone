import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { handleCorsOptions, jsonResponse } from '../_shared/cors.ts';
import {
  generateImageWithGemini,
  generateJsonWithGemini,
  generateTextWithGemini,
  generateWebSnapshotWithGemini,
  type TwistPayload,
} from '../_shared/gemini.ts';

interface GenerateRequestBody {
  roomId?: string;
  chainId?: string;
  stepIndex?: number;
  action?: 'generate_for_step' | 'solo_ai_hop' | 'solo_decode_seed';
}

interface ChainStepRow {
  id: string;
  chain_id: string;
  room_id: string;
  step_index: number;
  author_user_id: string | null;
  is_ai_step: boolean;
  step_kind: 'seed' | 'guess';
  prompt_text: string;
  medium: 'image' | 'text' | 'web_snapshot';
  twist_applied: TwistPayload | null;
  artifact_status: 'pending' | 'generating' | 'ready' | 'failed';
  artifact_url: string | null;
  artifact_text: string | null;
  artifact_html: string | null;
  artifact_updated_at: string;
}

function redactStepForClient(step: ChainStepRow): Omit<ChainStepRow, 'prompt_text'> {
  const { prompt_text: _redacted, ...safeStep } = step;
  return safeStep;
}

const DECODE_FALLBACK_SEEDS = [
  {
    seed: 'A disco flamingo piloting a brass submarine through neon soup',
    driftGuess: 'A tropical bird driving an underwater party bus',
  },
  {
    seed: 'A sleepy raccoon baking giant cinnamon rolls in a treehouse observatory',
    driftGuess: 'A woodland baker making spiral pastries under the stars',
  },
  {
    seed: 'A Victorian octopus playing an accordion at a rainy train station',
    driftGuess: 'A dapper sea creature busking with music on a misty platform',
  },
];

async function emitArtifactReady(
  supabaseUrl: string,
  serviceRoleKey: string,
  roomId: string,
  chainId: string,
  stepIndex: number,
  artifactStatus: string,
): Promise<void> {
  try {
    await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            topic: `room:${roomId}`,
            event: 'artifact_ready',
            payload: { chainId, stepIndex, artifactStatus },
          },
        ],
      }),
    });
  } catch (err) {
    console.warn('Broadcast failed (non-fatal):', err);
  }
}

async function generateAndPersistStepArtifact(
  supabaseAdmin: SupabaseClient,
  supabaseUrl: string,
  serviceRoleKey: string,
  step: ChainStepRow,
): Promise<ChainStepRow> {
  if (step.artifact_status === 'ready') {
    await emitArtifactReady(
      supabaseUrl,
      serviceRoleKey,
      step.room_id,
      step.chain_id,
      step.step_index,
      'ready',
    );
    return step;
  }

  const staleCutoff = new Date(Date.now() - 45_000).toISOString();
  const nowIso = new Date().toISOString();

  // Atomically claim lock if pending, failed, or stale generating (>45s)
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from('chain_steps')
    .update({
      artifact_status: 'generating',
      artifact_updated_at: nowIso,
    })
    .eq('id', step.id)
    .eq('room_id', step.room_id)
    .or(
      `artifact_status.in.(pending,failed),and(artifact_status.eq.generating,artifact_updated_at.lt.${staleCutoff})`,
    )
    .select('*')
    .maybeSingle();

  if (claimError) {
    throw new Error(`Failed to claim generation lock: ${claimError.message}`);
  }

  if (!claimed) {
    // Another worker is actively generating within the 45s window
    return step;
  }

  try {
    let updateFields: Record<string, unknown> = {
      artifact_status: 'ready',
      artifact_updated_at: new Date().toISOString(),
    };

    if (step.medium === 'image') {
      const { bytes, mimeType, extension } = await generateImageWithGemini(
        step.prompt_text,
        step.twist_applied,
      );
      const path = `${step.room_id}/${step.chain_id}/${step.step_index}.${extension}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from('artifacts')
        .upload(path, bytes, {
          contentType: mimeType,
          upsert: true,
        });
      if (uploadError) {
        throw new Error(`Storage upload failed: ${uploadError.message}`);
      }
      const { data: pub } = supabaseAdmin.storage.from('artifacts').getPublicUrl(path);
      updateFields = {
        ...updateFields,
        artifact_url: `${pub.publicUrl}?t=${Date.now()}`,
      };
    } else if (step.medium === 'text') {
      const textOutput = await generateTextWithGemini(
        step.prompt_text,
        step.twist_applied,
      );
      updateFields = {
        ...updateFields,
        artifact_text: textOutput,
      };
    } else {
      const htmlOutput = await generateWebSnapshotWithGemini(
        step.prompt_text,
        step.twist_applied,
      );
      updateFields = {
        ...updateFields,
        artifact_html: htmlOutput,
      };
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('chain_steps')
      .update(updateFields)
      .eq('id', step.id)
      .eq('room_id', step.room_id)
      .select('*')
      .single();

    if (updateError) {
      throw new Error(`Failed to persist artifact: ${updateError.message}`);
    }

    await emitArtifactReady(
      supabaseUrl,
      serviceRoleKey,
      step.room_id,
      step.chain_id,
      step.step_index,
      'ready',
    );

    return updated as ChainStepRow;
  } catch (genErr) {
    await supabaseAdmin
      .from('chain_steps')
      .update({
        artifact_status: 'failed',
        artifact_updated_at: new Date().toISOString(),
      })
      .eq('id', step.id)
      .eq('room_id', step.room_id);

    throw genErr;
  }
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

    const body = (await req.json()) as GenerateRequestBody;
    const roomId = body.roomId?.trim();
    const chainId = body.chainId?.trim();
    const stepIndex = body.stepIndex;
    const action = body.action ?? 'generate_for_step';

    if (!roomId || !chainId) {
      return jsonResponse({ error: 'roomId and chainId are required' }, 400);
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

    const { data: chainRow, error: chainErr } = await supabaseAdmin
      .from('chains')
      .select('id, room_id')
      .eq('id', chainId)
      .eq('room_id', roomId)
      .single();

    if (chainErr || !chainRow) {
      return jsonResponse({ error: 'Chain not found in this room' }, 404);
    }

    if (action === 'solo_decode_seed') {
      const { data: existingSteps } = await supabaseAdmin
        .from('chain_steps')
        .select('*')
        .eq('chain_id', chainId)
        .eq('room_id', roomId)
        .in('step_index', [0, 1])
        .order('step_index');

      const existing0 = existingSteps?.find((s) => s.step_index === 0) as ChainStepRow | undefined;
      const existing1 = existingSteps?.find((s) => s.step_index === 1) as ChainStepRow | undefined;

      if (existing0?.artifact_status === 'ready' && existing1?.artifact_status === 'ready') {
        await supabaseAdmin.rpc('advance_solo_to_step', { p_room_id: roomId, p_next_step: 2 });
        await emitArtifactReady(supabaseUrl, serviceRoleKey, roomId, chainId, 1, 'ready');
        return jsonResponse({
          ok: true,
          idempotent: true,
          step: redactStepForClient(existing1),
        });
      }

      const fallback =
        DECODE_FALLBACK_SEEDS[Math.floor(Math.random() * DECODE_FALLBACK_SEEDS.length)];
      const aiSeed = await generateJsonWithGemini<{ seed: string; driftGuess: string }>(
        'Generate a fun, vivid 8-to-12 word visual prompt ("seed") and a slightly misheard playful telephone drift ("driftGuess") for Prompt Telephone.',
        'Return JSON: {"seed": "...", "driftGuess": "..."}',
        0.95,
      );

      const seedPrompt = aiSeed?.seed?.trim() || fallback.seed;
      const driftGuess = aiSeed?.driftGuess?.trim() || fallback.driftGuess;

      const { data: med0 } = await supabaseAdmin.rpc('resolve_medium_for_step', {
        p_room_id: roomId,
        p_medium_mode: room.medium_mode,
        p_step_index: 0,
      });
      const { data: med1 } = await supabaseAdmin.rpc('resolve_medium_for_step', {
        p_room_id: roomId,
        p_medium_mode: room.medium_mode,
        p_step_index: 1,
      });
      const { data: twist0 } = await supabaseAdmin.rpc('pick_twist_for_step', {
        p_room_id: roomId,
        p_twists_enabled: room.twists_enabled,
        p_step_index: 0,
      });
      const { data: twist1 } = await supabaseAdmin.rpc('pick_twist_for_step', {
        p_room_id: roomId,
        p_twists_enabled: room.twists_enabled,
        p_step_index: 1,
      });

      if (!existing0) {
        await supabaseAdmin.from('chain_steps').upsert(
          {
            chain_id: chainId,
            room_id: roomId,
            step_index: 0,
            author_user_id: null,
            is_ai_step: true,
            step_kind: 'seed',
            prompt_text: seedPrompt,
            medium: med0 || 'text',
            twist_applied: twist0 ?? null,
            artifact_status: 'pending',
          },
          { onConflict: 'chain_id,step_index', ignoreDuplicates: true },
        );
      }

      const { data: step0Row } = await supabaseAdmin
        .from('chain_steps')
        .select('*')
        .eq('chain_id', chainId)
        .eq('room_id', roomId)
        .eq('step_index', 0)
        .single();

      await generateAndPersistStepArtifact(
        supabaseAdmin,
        supabaseUrl,
        serviceRoleKey,
        step0Row as ChainStepRow,
      );

      if (!existing1) {
        await supabaseAdmin.from('chain_steps').upsert(
          {
            chain_id: chainId,
            room_id: roomId,
            step_index: 1,
            author_user_id: null,
            is_ai_step: true,
            step_kind: 'guess',
            prompt_text: driftGuess,
            medium: med1 || 'image',
            twist_applied: twist1 ?? null,
            artifact_status: 'pending',
          },
          { onConflict: 'chain_id,step_index', ignoreDuplicates: true },
        );
      }

      const { data: step1Row } = await supabaseAdmin
        .from('chain_steps')
        .select('*')
        .eq('chain_id', chainId)
        .eq('room_id', roomId)
        .eq('step_index', 1)
        .single();

      const ready1 = await generateAndPersistStepArtifact(
        supabaseAdmin,
        supabaseUrl,
        serviceRoleKey,
        step1Row as ChainStepRow,
      );

      await supabaseAdmin.rpc('advance_solo_to_step', { p_room_id: roomId, p_next_step: 2 });
      return jsonResponse({ ok: true, step: redactStepForClient(ready1) });
    }

    if (typeof stepIndex !== 'number' || stepIndex < 0) {
      return jsonResponse({ error: 'stepIndex is required' }, 400);
    }

    const { data: stepRow, error: stepErr } = await supabaseAdmin
      .from('chain_steps')
      .select('*')
      .eq('chain_id', chainId)
      .eq('room_id', roomId)
      .eq('step_index', stepIndex)
      .single();

    if (stepErr || !stepRow) {
      return jsonResponse({ error: 'Chain step not found' }, 404);
    }

    const generatedStep = await generateAndPersistStepArtifact(
      supabaseAdmin,
      supabaseUrl,
      serviceRoleKey,
      stepRow as ChainStepRow,
    );

    if (action === 'solo_ai_hop') {
      const aiIndex = stepIndex + 1;
      if (aiIndex >= room.max_steps) {
        await supabaseAdmin.rpc('advance_solo_to_step', {
          p_room_id: roomId,
          p_next_step: room.max_steps,
        });
        return jsonResponse({ ok: true, step: redactStepForClient(generatedStep) });
      }

      const { data: existingAi } = await supabaseAdmin
        .from('chain_steps')
        .select('*')
        .eq('chain_id', chainId)
        .eq('room_id', roomId)
        .eq('step_index', aiIndex)
        .maybeSingle();

      if (existingAi && (existingAi as ChainStepRow).artifact_status === 'ready') {
        await supabaseAdmin.rpc('advance_solo_to_step', {
          p_room_id: roomId,
          p_next_step: stepIndex + 2,
        });
        await emitArtifactReady(
          supabaseUrl,
          serviceRoleKey,
          roomId,
          chainId,
          aiIndex,
          'ready',
        );
        return jsonResponse({
          ok: true,
          idempotent: true,
          step: redactStepForClient(generatedStep),
          aiStep: redactStepForClient(existingAi as ChainStepRow),
        });
      }

      if (!existingAi) {
        const aiHop = await generateJsonWithGemini<{ guess: string }>(
          'You are an AI telephone player guessing what the previous prompt looked like after viewing a playful creative artifact.',
          `Original scene hint (medium: ${generatedStep.medium}): "${generatedStep.prompt_text}". Output a slightly drifted, funny 6-to-14 word guess as if interpreting the artifact without seeing the exact words. Return JSON: {"guess": "..."}`,
          0.95,
        );

        const aiGuessPrompt =
          aiHop?.guess?.trim() ||
          `A playful reimagining of ${generatedStep.prompt_text.slice(0, 80)}`;

        const { data: nextMedium } = await supabaseAdmin.rpc('resolve_medium_for_step', {
          p_room_id: roomId,
          p_medium_mode: room.medium_mode,
          p_step_index: aiIndex,
        });

        const { data: nextTwist } = await supabaseAdmin.rpc('pick_twist_for_step', {
          p_room_id: roomId,
          p_twists_enabled: room.twists_enabled,
          p_step_index: aiIndex,
        });

        await supabaseAdmin.from('chain_steps').upsert(
          {
            chain_id: chainId,
            room_id: roomId,
            step_index: aiIndex,
            author_user_id: null,
            is_ai_step: true,
            step_kind: 'guess',
            prompt_text: aiGuessPrompt,
            medium: nextMedium || 'text',
            twist_applied: nextTwist ?? null,
            artifact_status: 'pending',
          },
          { onConflict: 'chain_id,step_index', ignoreDuplicates: true },
        );
      }

      const { data: aiRow } = await supabaseAdmin
        .from('chain_steps')
        .select('*')
        .eq('chain_id', chainId)
        .eq('room_id', roomId)
        .eq('step_index', aiIndex)
        .single();

      const readyAi = await generateAndPersistStepArtifact(
        supabaseAdmin,
        supabaseUrl,
        serviceRoleKey,
        aiRow as ChainStepRow,
      );

      await supabaseAdmin.rpc('advance_solo_to_step', {
        p_room_id: roomId,
        p_next_step: stepIndex + 2,
      });

      return jsonResponse({
        ok: true,
        step: redactStepForClient(generatedStep),
        aiStep: redactStepForClient(readyAi),
      });
    }

    return jsonResponse({ ok: true, step: redactStepForClient(generatedStep) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected generation error';
    console.error('generate-artifact error:', message);
    return jsonResponse({ error: message, retryable: true }, 500);
  }
});
