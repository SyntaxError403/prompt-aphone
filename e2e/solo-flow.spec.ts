import { expect, test, type Page } from '@playwright/test';

async function assertNoHorizontalOverflow(page: Page) {
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 2,
  );
  expect(fits).toBe(true);
}

test('complete Solo Mystery Decode flow with hand-drawn SVG art, sound toggle, and zero console/page errors', async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedUrls: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      failedUrls.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.goto('/');
  await expect(page.getByText('Wire connected & ready!')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // Verify custom hand-drawn SVG art renders with non-zero bounding box
  const mascot = page.getByTestId('tin-can-mascot').first();
  await expect(mascot).toBeVisible();
  const mascotBox = await mascot.boundingBox();
  expect(mascotBox).not.toBeNull();
  expect(mascotBox!.width).toBeGreaterThan(40);
  expect(mascotBox!.height).toBeGreaterThan(25);

  const wireSvg = page.locator('[data-testid="sketch-wire"]:visible').first();
  await expect(wireSvg).toBeVisible();

  // Verify Web Audio sound mute toggle persists pt_sound_muted in localStorage
  const muteBtn = page.getByRole('button', { name: 'Mute sound effects' });
  await muteBtn.click();
  await expect(
    page.getByRole('button', { name: 'Unmute sound effects' }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => window.localStorage.getItem('pt_sound_muted')),
  ).toBe('true');

  await page.getByRole('button', { name: 'Unmute sound effects' }).click();
  await expect(
    page.getByRole('button', { name: 'Mute sound effects' }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => window.localStorage.getItem('pt_sound_muted')),
  ).toBe('false');

  // Configure Solo Mystery Decode on Text medium with twists disabled for deterministic speed
  await page.getByLabel('Your studio nickname').fill(`Solo${testInfo.project.name}`);
  await page.getByRole('button', { name: 'Medium mode: Text' }).click();
  await page.getByRole('button', { name: 'Disable twist cards' }).click();

  await page.getByRole('button', { name: 'Start Mystery Decode' }).click();

  // TurnPlayScreen: Mystery Decode starts at Step 3 of 3 and waits for Gemini solo_decode_seed
  await expect(page.getByTestId('step-counter')).toHaveText('Step 3 of 3');
  const artifactCard = page.getByTestId('text-artifact-card');
  await expect(artifactCard).toBeVisible();
  await assertNoHorizontalOverflow(page);

  const guessInput = page.getByLabel('Your prompt guess input');
  await expect(guessInput).toBeEnabled();
  await guessInput.fill('A playful creature on a whimsical midnight adventure');

  await page.getByRole('button', { name: 'Send prompt down the wire' }).click();

  // RevealGalleryScreen: verify scoring completes, SVG connectors & mascot render
  await expect(
    page.getByRole('heading', { name: /Reveal Gallery & Drift Scores/i }),
  ).toBeVisible();
  await expect(page.getByTestId('chain-fidelity-gauge')).toContainText('%');
  await expect(page.getByTestId('tin-can-mascot').last()).toHaveAttribute(
    'data-mood',
    'celebrating',
  );
  await expect(page.locator('[data-testid="sketch-wire"]:visible').first()).toBeVisible();
  await expect(page.getByTestId('reveal-step-0')).toBeVisible();
  await expect(page.getByTestId('reveal-step-1')).toBeVisible();
  await expect(page.getByTestId('reveal-step-2')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // Return to studio home cleanly
  await page
    .getByRole('button', { name: /Play again or return to studio home/i })
    .click();
  await expect(
    page.getByRole('button', { name: 'Start Mystery Decode' }),
  ).toBeVisible();

  expect(consoleErrors, `Failed URLs: ${failedUrls.join(', ')}`).toEqual([]);
  expect(pageErrors).toEqual([]);
});
