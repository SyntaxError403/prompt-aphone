import { expect, test } from '@playwright/test';

test('2-player Team Coral vs Team Mint multiplayer flow through Reveal Gallery & live vote bonuses', async ({
  browser,
}) => {
  const contextA = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const contextB = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });

  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  const errorsA: string[] = [];
  const errorsB: string[] = [];
  pageA.on('console', (m) => {
    if (m.type() === 'error') errorsA.push(m.text());
  });
  pageA.on('pageerror', (e) => errorsA.push(e.message));
  pageB.on('console', (m) => {
    if (m.type() === 'error') errorsB.push(m.text());
  });
  pageB.on('pageerror', (e) => errorsB.push(e.message));

  try {
    // 1. Player A creates Team Coral vs Team Mint room (Text medium, 3 steps, twists off)
    await pageA.goto('/');
    await expect(pageA.getByText('Wire connected & ready!')).toBeVisible();
    await pageA.getByLabel('Your studio nickname').fill('AliceCoral');
    await pageA.getByRole('button', { name: 'Medium mode: Text' }).click();
    await pageA.getByRole('button', { name: 'Disable twist cards' }).click();
    await pageA
      .getByRole('button', { name: 'Team Coral vs Team Mint' })
      .click();
    await pageA.getByLabel('Number of chain steps').selectOption('3');
    await pageA
      .getByRole('button', { name: 'Create multiplayer room' })
      .click();

    const codeEl = pageA.getByTestId('lobby-room-code');
    await expect(codeEl).toBeVisible();
    const roomCode = (await codeEl.innerText()).trim();
    expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

    // 2. Player B joins by code, picks Team Mint, and readies up
    await pageB.goto('/');
    await expect(pageB.getByText('Wire connected & ready!')).toBeVisible();
    await pageB.getByLabel('Your studio nickname').fill('BobMint');
    await pageB.getByLabel('Enter 6-character room code').fill(roomCode);
    await pageB.getByRole('button', { name: 'Join room' }).click();

    await expect(pageB.getByTestId('lobby-room-code')).toHaveText(roomCode);
    await pageB.getByRole('button', { name: 'Join Team Mint' }).click();
    await pageB.getByRole('button', { name: 'Mark yourself ready' }).click();

    // Host sees BobMint and starts game
    await expect(pageA.getByText('BobMint')).toBeVisible();
    const startBtn = pageA.getByRole('button', { name: 'Start Telephone game' });
    await expect(startBtn).toBeEnabled();
    await startBtn.click();

    // 3. Step 0 (Seed prompts)
    await expect(pageA.getByTestId('step-counter')).toHaveText('Step 1 of 3');
    await expect(pageB.getByTestId('step-counter')).toHaveText('Step 1 of 3');

    await pageA
      .getByLabel('Opening prompt input')
      .fill('A disco flamingo playing saxophone on a glowing cloud');
    await pageA
      .getByRole('button', { name: 'Send prompt down the wire' })
      .click();

    await pageB
      .getByLabel('Opening prompt input')
      .fill('A sleepy raccoon baking giant cinnamon rolls in a treehouse');
    await pageB
      .getByRole('button', { name: 'Send prompt down the wire' })
      .click();

    // 4. Step 1 (Guess from Step 0 Gemini text artifacts)
    await expect(pageA.getByTestId('step-counter')).toHaveText('Step 2 of 3');
    await expect(pageB.getByTestId('step-counter')).toHaveText('Step 2 of 3');

    await expect(pageA.getByTestId('text-artifact-card')).toBeVisible();
    await expect(pageB.getByTestId('text-artifact-card')).toBeVisible();

    await pageA
      .getByLabel('Your prompt guess input')
      .fill('A woodland raccoon baking warm pastries in a treetop kitchen');
    await pageA
      .getByRole('button', { name: 'Send prompt down the wire' })
      .click();

    await pageB
      .getByLabel('Your prompt guess input')
      .fill('A flashy pink bird playing jazz high in the sky');
    await pageB
      .getByRole('button', { name: 'Send prompt down the wire' })
      .click();

    // 5. Step 2 (Final guess from Step 1 Gemini text artifacts)
    await expect(pageA.getByTestId('step-counter')).toHaveText('Step 3 of 3');
    await expect(pageB.getByTestId('step-counter')).toHaveText('Step 3 of 3');

    await expect(pageA.getByTestId('text-artifact-card')).toBeVisible();
    await expect(pageB.getByTestId('text-artifact-card')).toBeVisible();

    await pageA
      .getByLabel('Your prompt guess input')
      .fill('A groovy flamingo musician jamming in the clouds');
    await pageA
      .getByRole('button', { name: 'Send prompt down the wire' })
      .click();

    await pageB
      .getByLabel('Your prompt guess input')
      .fill('A cozy raccoon chef making sweet cinnamon rolls');
    await pageB
      .getByRole('button', { name: 'Send prompt down the wire' })
      .click();

    // 6. Reveal Gallery: Team Scoreboard, Leaderboard, SketchWireConnector & Live Voting
    await expect(
      pageA.getByRole('heading', { name: /Reveal Gallery & Drift Scores/i }),
    ).toBeVisible();
    await expect(
      pageB.getByRole('heading', { name: /Reveal Gallery & Drift Scores/i }),
    ).toBeVisible();

    await expect(pageA.getByTestId('chain-fidelity-gauge')).toContainText('%');
    await expect(pageA.getByTestId('team-standing-coral')).toBeVisible();
    await expect(pageA.getByTestId('team-standing-mint')).toBeVisible();
    await expect(pageA.getByText('Studio Leaderboard')).toBeVisible();
    await expect(pageA.getByTestId('sketch-wire').first()).toBeVisible();

    // Cast Best Wire (+25) vote on currently selected chain and verify score update
    const voteBtn = pageA.getByRole('button', {
      name: /Vote Best Wire \(\+25\) for this chain/i,
    });
    await voteBtn.click();
    await expect(pageA.getByText('Votes 25')).toBeVisible();
    await expect(pageA.getByText('(+25)', { exact: true })).toBeVisible();

    expect(errorsA).toEqual([]);
    expect(errorsB).toEqual([]);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
