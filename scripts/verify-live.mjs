import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local not found at workspace root');
  }
  const raw = fs.readFileSync(envPath, 'utf8');
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function logPass(message) {
  console.log(`[PASS] ${message}`);
}

async function callEdgeFunction(supabaseUrl, anonKey, accessToken, fnName, payload) {
  const res = await fetch(`${supabaseUrl}/functions/v1/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Edge Function ${fnName} returned non-JSON (HTTP ${res.status}): ${text.slice(0, 300)}`);
  }
  if (!res.ok) {
    throw new Error(`Edge Function ${fnName} failed (HTTP ${res.status}): ${JSON.stringify(json)}`);
  }
  return json;
}

function assertSanitizedHtmlSafe(html) {
  assert(typeof html === 'string' && html.length > 50, 'artifact_html must be non-empty HTML');
  assert(
    html.includes('http-equiv="Content-Security-Policy"') &&
      html.includes("default-src 'none'"),
    'artifact_html must include injected strict CSP <meta> tag',
  );

  const forbiddenPatterns = [
    { name: '<script src=...>', re: /<script\b[^>]*\bsrc\s*=/i },
    { name: 'non-CSP <meta http-equiv=...>', re: /<meta\b[^>]*\bhttp-equiv\s*=\s*(?!["']Content-Security-Policy["'])[^>]*>/i },
    { name: '<base>', re: /<base\b/i },
    { name: 'javascript: URI', re: /j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:/i },
    { name: '<iframe>', re: /<iframe\b/i },
    { name: '<object>', re: /<object\b/i },
    { name: '<embed>', re: /<embed\b/i },
    { name: 'fetch(', re: /\bfetch\s*\(/i },
    { name: 'XMLHttpRequest', re: /\bXMLHttpRequest\b/i },
    { name: 'navigator.sendBeacon', re: /\bnavigator\s*\.\s*sendBeacon\b/i },
    { name: 'localStorage', re: /\blocalStorage\b/i },
    { name: 'document.cookie', re: /\bdocument\s*\.\s*cookie\b/i },
    { name: 'window.top', re: /\bwindow\s*\.\s*top\b/i },
    { name: 'window.parent', re: /\bwindow\s*\.\s*parent\b/i },
  ];

  for (const { name, re } of forbiddenPatterns) {
    assert(!re.test(html), `artifact_html contains forbidden pattern: ${name}`);
  }
}

async function main() {
  const env = loadEnvLocal();
  const supabaseUrl = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY;

  assert(supabaseUrl && supabaseUrl.startsWith('https://'), 'VITE_SUPABASE_URL missing or invalid');
  assert(anonKey && anonKey.length > 20, 'VITE_SUPABASE_ANON_KEY missing or invalid');

  const clientOpts = { auth: { persistSession: false, autoRefreshToken: false } };
  const clientA = createClient(supabaseUrl, anonKey, clientOpts);
  const clientB = createClient(supabaseUrl, anonKey, clientOpts);

  // 1. Sign in 2 anonymous Supabase users
  const { data: authA, error: errAuthA } = await clientA.auth.signInAnonymously();
  assert(!errAuthA && authA.user && authA.session, `userA anon sign-in failed: ${errAuthA?.message}`);
  const { data: authB, error: errAuthB } = await clientB.auth.signInAnonymously();
  assert(!errAuthB && authB.user && authB.session, `userB anon sign-in failed: ${errAuthB?.message}`);

  const userA = authA.user;
  const userB = authB.user;
  const tokenA = authA.session.access_token;
  const tokenB = authB.session.access_token;
  assert(userA.id !== userB.id, 'userA and userB must have distinct UIDs');
  logPass(`Signed in 2 anonymous users (${userA.id.slice(0, 8)}, ${userB.id.slice(0, 8)})`);

  // 2. Create room (cycle mode, 3 steps: image -> text -> web_snapshot), join, ready, start
  const { data: room, error: createErr } = await clientA.rpc('create_room', {
    p_display_name: 'LiveTesterA',
    p_mode: 'classic',
    p_medium_mode: 'cycle',
    p_max_steps: 3,
    p_turn_seconds: 90,
    p_twists_enabled: false,
    p_team: 'none',
  });
  assert(!createErr && room?.id, `create_room failed: ${createErr?.message}`);

  const { data: joinedRoom, error: joinErr } = await clientB.rpc('join_room', {
    p_code: room.code,
    p_display_name: 'LiveTesterB',
    p_team: 'none',
  });
  assert(!joinErr && joinedRoom?.id === room.id, `join_room failed: ${joinErr?.message}`);

  const { error: readyAErr } = await clientA.rpc('toggle_ready', {
    p_room_id: room.id,
    p_ready: true,
  });
  assert(!readyAErr, `userA toggle_ready failed: ${readyAErr?.message}`);
  const { error: readyBErr } = await clientB.rpc('toggle_ready', {
    p_room_id: room.id,
    p_ready: true,
  });
  assert(!readyBErr, `userB toggle_ready failed: ${readyBErr?.message}`);

  const { data: startedRoom, error: startErr } = await clientA.rpc('start_game', {
    p_room_id: room.id,
  });
  assert(
    !startErr && startedRoom?.status === 'playing' && startedRoom?.current_step === 0,
    `start_game failed: ${startErr?.message ?? JSON.stringify(startedRoom)}`,
  );
  logPass(`Created room ${room.code} (cycle, 3 steps), joined userB, readied both, started game`);

  // 3. Step 0 (image): submit both prompts and generate live image artifact via gemini-nano-banana-3
  const { data: assignA0, error: assignA0Err } = await clientA.rpc('get_my_assignment', {
    p_room_id: room.id,
  });
  assert(!assignA0Err && assignA0?.step_index === 0 && assignA0?.assigned_medium === 'image', `assignA0 invalid: ${assignA0Err?.message ?? JSON.stringify(assignA0)}`);

  const { data: assignB0, error: assignB0Err } = await clientB.rpc('get_my_assignment', {
    p_room_id: room.id,
  });
  assert(!assignB0Err && assignB0?.step_index === 0 && assignB0?.assigned_medium === 'image', `assignB0 invalid: ${assignB0Err?.message ?? JSON.stringify(assignB0)}`);

  const secretSeedA = 'A cheerful raccoon wearing disco sunglasses';
  const secretSeedB = 'A sleepy octopus playing a brass accordion';

  const { error: subA0Err } = await clientA.rpc('submit_step', {
    p_room_id: room.id,
    p_chain_id: assignA0.chain_id,
    p_step_index: 0,
    p_prompt_text: secretSeedA,
  });
  assert(!subA0Err, `userA submit_step 0 failed: ${subA0Err?.message}`);

  const { error: subB0Err } = await clientB.rpc('submit_step', {
    p_room_id: room.id,
    p_chain_id: assignB0.chain_id,
    p_step_index: 0,
    p_prompt_text: secretSeedB,
  });
  assert(!subB0Err, `userB submit_step 0 failed: ${subB0Err?.message}`);

  const genImgA = await callEdgeFunction(supabaseUrl, anonKey, tokenA, 'generate-artifact', {
    roomId: room.id,
    chainId: assignA0.chain_id,
    stepIndex: 0,
    action: 'generate_for_step',
  });
  assert(genImgA.ok && genImgA.step?.artifact_status === 'ready', `image gen A failed: ${JSON.stringify(genImgA)}`);
  assert(typeof genImgA.step.artifact_url === 'string' && genImgA.step.artifact_url.startsWith('http'), 'image artifact_url missing');

  const imgRes = await fetch(genImgA.step.artifact_url);
  assert(imgRes.status === 200, `artifact_url returned HTTP ${imgRes.status}`);
  const imgContentType = imgRes.headers.get('content-type') ?? '';
  assert(imgContentType.startsWith('image/'), `artifact_url unexpected content-type: ${imgContentType}`);
  const imgBuf = await imgRes.arrayBuffer();
  assert(imgBuf.byteLength > 1000, `artifact_url image too small (${imgBuf.byteLength} bytes)`);
  logPass(`Medium 1/3 [image] generated & verified (${imgContentType}, ${imgBuf.byteLength} bytes)`);

  const genImgB = await callEdgeFunction(supabaseUrl, anonKey, tokenB, 'generate-artifact', {
    roomId: room.id,
    chainId: assignB0.chain_id,
    stepIndex: 0,
    action: 'generate_for_step',
  });
  assert(genImgB.ok && genImgB.step?.artifact_status === 'ready', `image gen B failed: ${JSON.stringify(genImgB)}`);

  // 4. Verify Blind-Guessing RLS Invariant during 'playing'
  const { data: visibleToB, error: rlsBErr } = await clientB
    .from('chain_steps')
    .select('id, chain_id, step_index, author_user_id, prompt_text')
    .eq('room_id', room.id);
  assert(!rlsBErr, `userB chain_steps query failed: ${rlsBErr?.message}`);
  assert(Array.isArray(visibleToB) && visibleToB.length === 1, `Expected userB to see only 1 own step during playing, saw ${visibleToB?.length}`);
  assert(visibleToB[0].author_user_id === userB.id, 'userB saw a chain_step not authored by userB');
  assert(!visibleToB.some((row) => row.prompt_text === secretSeedA), 'userB leaked userA prompt_text!');

  const { data: assignB1, error: assignB1Err } = await clientB.rpc('get_my_assignment', {
    p_room_id: room.id,
  });
  assert(!assignB1Err && assignB1?.step_index === 1, `assignB1 failed: ${assignB1Err?.message ?? JSON.stringify(assignB1)}`);
  assert(assignB1.assigned_medium === 'text', `Expected step 1 medium 'text', got ${assignB1.assigned_medium}`);
  assert(assignB1.previous_step && assignB1.previous_step.artifact_status === 'ready', 'assignB1 missing ready previous_step');
  assert(!Object.prototype.hasOwnProperty.call(assignB1.previous_step, 'prompt_text'), 'get_my_assignment leaked prompt_text in previous_step!');
  logPass('Blind-guessing RLS invariant verified (chain_steps isolated & get_my_assignment omits prompt_text)');

  // 5. Step 1 (text): submit & generate live text artifact
  const { data: assignA1, error: assignA1Err } = await clientA.rpc('get_my_assignment', {
    p_room_id: room.id,
  });
  assert(!assignA1Err && assignA1?.step_index === 1, `assignA1 failed: ${assignA1Err?.message}`);
  assert(!Object.prototype.hasOwnProperty.call(assignA1.previous_step, 'prompt_text'), 'assignA1 leaked prompt_text');

  const { error: subA1Err } = await clientA.rpc('submit_step', {
    p_room_id: room.id,
    p_chain_id: assignA1.chain_id,
    p_step_index: 1,
    p_prompt_text: 'An octopus musician playing jazz at dusk',
  });
  assert(!subA1Err, `userA submit_step 1 failed: ${subA1Err?.message}`);

  const { error: subB1Err } = await clientB.rpc('submit_step', {
    p_room_id: room.id,
    p_chain_id: assignB1.chain_id,
    p_step_index: 1,
    p_prompt_text: 'A groovy raccoon wearing shiny retro shades',
  });
  assert(!subB1Err, `userB submit_step 1 failed: ${subB1Err?.message}`);

  const genTextA = await callEdgeFunction(supabaseUrl, anonKey, tokenA, 'generate-artifact', {
    roomId: room.id,
    chainId: assignA1.chain_id,
    stepIndex: 1,
    action: 'generate_for_step',
  });
  assert(genTextA.ok && genTextA.step?.artifact_status === 'ready', `text gen A failed: ${JSON.stringify(genTextA)}`);
  assert(typeof genTextA.step.artifact_text === 'string' && genTextA.step.artifact_text.trim().length > 10, 'artifact_text empty');
  logPass(`Medium 2/3 [text] generated & verified (${genTextA.step.artifact_text.trim().length} chars)`);

  const genTextB = await callEdgeFunction(supabaseUrl, anonKey, tokenB, 'generate-artifact', {
    roomId: room.id,
    chainId: assignB1.chain_id,
    stepIndex: 1,
    action: 'generate_for_step',
  });
  assert(genTextB.ok && genTextB.step?.artifact_status === 'ready', `text gen B failed: ${JSON.stringify(genTextB)}`);

  // 6. Step 2 (web_snapshot): submit & generate live sanitized HTML artifact
  const { data: assignA2, error: assignA2Err } = await clientA.rpc('get_my_assignment', {
    p_room_id: room.id,
  });
  assert(!assignA2Err && assignA2?.step_index === 2 && assignA2?.assigned_medium === 'web_snapshot', `assignA2 invalid: ${JSON.stringify(assignA2)}`);

  const { data: assignB2, error: assignB2Err } = await clientB.rpc('get_my_assignment', {
    p_room_id: room.id,
  });
  assert(!assignB2Err && assignB2?.step_index === 2 && assignB2?.assigned_medium === 'web_snapshot', `assignB2 invalid: ${JSON.stringify(assignB2)}`);

  const { error: subA2Err } = await clientA.rpc('submit_step', {
    p_room_id: room.id,
    p_chain_id: assignA2.chain_id,
    p_step_index: 2,
    p_prompt_text: 'A cool raccoon DJ spinning retro records',
  });
  assert(!subA2Err, `userA submit_step 2 failed: ${subA2Err?.message}`);

  const { error: subB2Err } = await clientB.rpc('submit_step', {
    p_room_id: room.id,
    p_chain_id: assignB2.chain_id,
    p_step_index: 2,
    p_prompt_text: 'A sea creature busking jazz on a pier',
  });
  assert(!subB2Err, `userB submit_step 2 failed: ${subB2Err?.message}`);

  const genWebA = await callEdgeFunction(supabaseUrl, anonKey, tokenA, 'generate-artifact', {
    roomId: room.id,
    chainId: assignA2.chain_id,
    stepIndex: 2,
    action: 'generate_for_step',
  });
  assert(genWebA.ok && genWebA.step?.artifact_status === 'ready', `web_snapshot gen A failed: ${JSON.stringify(genWebA)}`);
  assertSanitizedHtmlSafe(genWebA.step.artifact_html);
  logPass(`Medium 3/3 [web_snapshot] generated, sanitized with strict CSP, and verified (${genWebA.step.artifact_html.length} chars)`);

  // 7. Solo Decode end-to-end (solo_decode_seed -> guess step 2 -> score-chain -> reveal)
  const { data: decodeRoom, error: decodeCreateErr } = await clientA.rpc('create_room', {
    p_display_name: 'SoloDecodeTester',
    p_mode: 'solo_decode',
    p_medium_mode: 'text',
    p_max_steps: 3,
    p_turn_seconds: 90,
    p_twists_enabled: false,
    p_team: 'none',
  });
  assert(!decodeCreateErr && decodeRoom?.id, `solo_decode create_room failed: ${decodeCreateErr?.message}`);

  const { data: decodeStarted, error: decodeStartErr } = await clientA.rpc('start_game', {
    p_room_id: decodeRoom.id,
  });
  assert(
    !decodeStartErr && decodeStarted?.status === 'playing' && decodeStarted?.current_step === 2,
    `solo_decode start_game failed: ${decodeStartErr?.message ?? JSON.stringify(decodeStarted)}`,
  );

  const { data: decodeChains, error: decodeChainsErr } = await clientA
    .from('chains')
    .select('id')
    .eq('room_id', decodeRoom.id);
  assert(!decodeChainsErr && decodeChains?.length === 1, `solo_decode chain lookup failed: ${decodeChainsErr?.message}`);
  const decodeChainId = decodeChains[0].id;

  const seedRes = await callEdgeFunction(supabaseUrl, anonKey, tokenA, 'generate-artifact', {
    roomId: decodeRoom.id,
    chainId: decodeChainId,
    action: 'solo_decode_seed',
  });
  assert(seedRes.ok && seedRes.step?.artifact_status === 'ready', `solo_decode_seed failed: ${JSON.stringify(seedRes)}`);

  // Verify AI steps 0 & 1 remain redacted during 'playing'
  const { data: decodeHiddenSteps, error: decodeRlsErr } = await clientA
    .from('chain_steps')
    .select('id, prompt_text')
    .eq('room_id', decodeRoom.id);
  assert(!decodeRlsErr, `solo_decode chain_steps query failed: ${decodeRlsErr?.message}`);
  assert(decodeHiddenSteps.length === 0, `Expected 0 visible AI steps during solo_decode playing, got ${decodeHiddenSteps.length}`);

  const { data: decodeAssign, error: decodeAssignErr } = await clientA.rpc('get_my_assignment', {
    p_room_id: decodeRoom.id,
  });
  assert(!decodeAssignErr && decodeAssign?.step_index === 2, `solo_decode assignment failed: ${decodeAssignErr?.message}`);
  assert(decodeAssign.previous_step?.artifact_status === 'ready', 'solo_decode previous_step not ready');
  assert(!Object.prototype.hasOwnProperty.call(decodeAssign.previous_step, 'prompt_text'), 'solo_decode assignment leaked prompt_text');

  const { error: decodeSubmitErr } = await clientA.rpc('submit_step', {
    p_room_id: decodeRoom.id,
    p_chain_id: decodeChainId,
    p_step_index: 2,
    p_prompt_text: 'A playful creature on a whimsical midnight adventure',
  });
  assert(!decodeSubmitErr, `solo_decode submit_step 2 failed: ${decodeSubmitErr?.message}`);

  const scoreRes = await callEdgeFunction(supabaseUrl, anonKey, tokenA, 'score-chain', {
    roomId: decodeRoom.id,
  });
  assert(scoreRes.ok && Array.isArray(scoreRes.chains) && scoreRes.chains.length === 1, `score-chain failed: ${JSON.stringify(scoreRes)}`);

  const { data: finalDecodeRoom } = await clientA
    .from('rooms')
    .select('status')
    .eq('id', decodeRoom.id)
    .single();
  assert(finalDecodeRoom?.status === 'reveal', `Expected solo_decode room status 'reveal', got ${finalDecodeRoom?.status}`);

  const { data: finalDecodeChain } = await clientA
    .from('chains')
    .select('status, fidelity_score, ai_summary')
    .eq('id', decodeChainId)
    .single();
  assert(finalDecodeChain?.status === 'completed', `Expected completed chain, got ${finalDecodeChain?.status}`);
  assert(
    typeof finalDecodeChain?.fidelity_score === 'number' &&
      finalDecodeChain.fidelity_score >= 0 &&
      finalDecodeChain.fidelity_score <= 100,
    `Invalid fidelity_score: ${finalDecodeChain?.fidelity_score}`,
  );
  assert(
    typeof finalDecodeChain?.ai_summary === 'string' && finalDecodeChain.ai_summary.trim().length > 0,
    'ai_summary missing after score-chain',
  );

  const { data: finalPlayer } = await clientA
    .from('room_players')
    .select('score')
    .eq('room_id', decodeRoom.id)
    .eq('user_id', userA.id)
    .single();
  assert(
    typeof finalPlayer?.score === 'number' && finalPlayer.score === finalDecodeChain.fidelity_score,
    `Expected room_players.score (${finalPlayer?.score}) to equal fidelity_score (${finalDecodeChain.fidelity_score})`,
  );

  const { data: revealedSteps } = await clientA
    .from('chain_steps')
    .select('step_index, prompt_text')
    .eq('chain_id', decodeChainId)
    .order('step_index');
  assert(revealedSteps?.length === 3 && revealedSteps.every((s) => typeof s.prompt_text === 'string' && s.prompt_text.length > 0), 'Reveal did not unlock all 3 chain_steps prompt_text rows');

  logPass(
    `Solo Decode + score-chain verified (status=reveal, fidelity=${finalDecodeChain.fidelity_score}, playerScore=${finalPlayer.score})`,
  );
  console.log('\nALL LIVE SUPABASE + GEMINI-NANO-BANANA-3 CHECKS PASSED!');
}

main().catch((err) => {
  console.error('\n[FAIL]', err instanceof Error ? err.message : err);
  process.exit(1);
});
