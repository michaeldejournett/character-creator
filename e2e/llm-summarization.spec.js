/**
 * Real end-to-end test for WebLLM AI summarization.
 *
 * Uses real APIs and a persistent browser context so model weights survive
 * between runs. No API mocking — we want real class features to summarize.
 *
 * Run with:  npx playwright test --project=llm
 *
 * First run: ~15 min (model download ~800MB + API calls).
 * Subsequent runs: ~2 min (model loads from browser cache).
 */

import { test, expect, chromium } from '@playwright/test';
import path from 'path';

const LLM_CACHE_DIR = path.resolve(process.cwd(), 'playwright-llm-cache');
const BASE_URL = 'http://localhost:5173/character-creator/';

const classSelect = (page) =>
  page
    .locator('select')
    .filter({ has: page.locator('option[value=""]', { hasText: 'Select Class' }) });

const raceSelect = (page) =>
  page
    .locator('select')
    .filter({ has: page.locator('option[value=""]', { hasText: 'Select Race' }) });

/** Wait for the class dropdown to be populated from the API. */
async function waitForClassOptions(page) {
  await page.waitForFunction(
    () => {
      for (const sel of document.querySelectorAll('select')) {
        if ([...sel.options].some((o) => o.value === '' && o.text === 'Select Class')) {
          return sel.options.length > 1;
        }
      }
      return false;
    },
    { timeout: 30_000 }
  );
}

/** Wait for the race dropdown to be populated from the API. */
async function waitForRaceOptions(page) {
  await page.waitForFunction(
    () => {
      for (const sel of document.querySelectorAll('select')) {
        if ([...sel.options].some((o) => o.value === '' && o.text === 'Select Race')) {
          return sel.options.length > 1;
        }
      }
      return false;
    },
    { timeout: 30_000 }
  );
}

test.describe('AI summarization (real WebLLM)', () => {
  let context;
  let page;

  test.beforeAll(async () => {
    context = await chromium.launchPersistentContext(LLM_CACHE_DIR, {
      headless: false,
      args: ['--enable-unsafe-webgpu'],
    });
    page = await context.newPage();
  });

  test.afterAll(async () => {
    await context?.close();
  });

  /**
   * Test 1 — full model-load pipeline.
   *
   * Only runs with TEST_LLM_FIRST_RUN=1 (takes 15–20 min on first run,
   * ~3 min on subsequent runs while model is still in IndexedDB).
   *
   * Verifies: model loads via WebLLM and at least one ✦ AI badge appears.
   * Deliberately does NOT assert textContent while the model is hot in GPU —
   * that races with WebGPU and can crash Chrome. Those assertions live in test 2.
   */
  test('model loads and generates at least one AI summary', async () => {
    if (!process.env.TEST_LLM_FIRST_RUN) {
      test.skip('Pass TEST_LLM_FIRST_RUN=1 to run the full model-load test.');
    }
    test.setTimeout(20 * 60_000);

    await page.goto(BASE_URL);
    await expect(page.getByPlaceholder('Enter character name')).toBeVisible({ timeout: 20_000 });
    await Promise.all([waitForClassOptions(page), waitForRaceOptions(page)]);

    // Human + Rogue level 3 gives race traits + enough class features to summarize
    await raceSelect(page).selectOption('Human');
    await classSelect(page).selectOption('Rogue');

    const levelInput = page.getByLabel(/Level/i).first();
    await levelInput.fill('3');
    await levelInput.dispatchEvent('change');

    // Wait for features to render (API calls for individual feature descriptions)
    await expect(page.locator('[data-testid="feature-description"]').first()).toBeVisible({
      timeout: 30_000,
    });

    // Open AI Summaries settings
    await page.getByRole('button', { name: /AI Summaries/i }).click();
    await expect(page.getByText('AI Feature Summaries').first()).toBeVisible({ timeout: 5_000 });

    const toggle = page.getByRole('checkbox', { name: /Enable AI summaries/i });
    if (!(await toggle.isChecked())) {
      await toggle.check();
    }

    const modelSelect = page.locator('select').filter({
      has: page.locator('option', { hasText: /1\.5B/i }),
    });
    await modelSelect.selectOption({ value: '1.5b' });

    const modelTimeout = 18 * 60_000;
    const deadline = Date.now() + modelTimeout;

    while (Date.now() < deadline) {
      const loadBtn = page.getByRole('button', { name: /Load Model/i });
      if (await loadBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await loadBtn.click();
      }
      const ready = await Promise.race([
        page
          .getByText('Model ready')
          .waitFor({ timeout: Math.min(60_000, deadline - Date.now()) })
          .then(() => true)
          .catch(() => false),
        page
          .getByRole('button', { name: /Unload Model/i })
          .waitFor({ timeout: Math.min(60_000, deadline - Date.now()) })
          .then(() => true)
          .catch(() => false),
      ]);
      if (ready) break;
    }

    await expect(
      page.getByText('Model ready').or(page.getByRole('button', { name: /Unload Model/i }))
    ).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Close' }).click();

    // At least one ✦ AI badge proves the model generated a summary
    await expect(page.locator('text=✦ AI').first()).toBeVisible({ timeout: 3 * 60_000 });

    // Let inference settle so summaries write to localStorage cache
    await page.waitForTimeout(3000);
  });

  /**
   * Test 2 — cached summaries.
   *
   * No model load — just verifies localStorage-cached summaries display correctly.
   * Run this after test 1 has populated the cache at least once.
   *
   * Checks: badge visible, summary < 600 chars, Show original/Show summary toggle works.
   */
  test('cached summaries appear instantly and pass quality checks', async () => {
    test.setTimeout(3 * 60_000);

    // Pre-enable AI before page loads so useLLMSummary checks cache on first render
    await page.addInitScript(() => {
      localStorage.setItem('dnd5e_llm_enabled', 'true');
      localStorage.setItem('dnd5e_llm_model', '1.5b');
    });

    await page.goto(BASE_URL);
    await expect(page.getByPlaceholder('Enter character name')).toBeVisible({ timeout: 20_000 });
    await Promise.all([waitForClassOptions(page), waitForRaceOptions(page)]);

    // Same character setup as test 1 to hit the same cache keys
    await raceSelect(page).selectOption('Human');
    await classSelect(page).selectOption('Rogue');

    const levelInput = page.getByLabel(/Level/i).first();
    await levelInput.fill('3');
    await levelInput.dispatchEvent('change');

    // Wait for features to render from API
    await expect(page.locator('[data-testid="feature-description"]').first()).toBeVisible({
      timeout: 30_000,
    });

    // Check for cached ✦ AI badges
    const aiBadges = page.locator('text=✦ AI');
    if ((await aiBadges.count()) === 0) {
      test.skip('No cached summaries found — run test 1 with TEST_LLM_FIRST_RUN=1 first.');
    }

    await expect(aiBadges.first()).toBeVisible({ timeout: 5_000 });

    // Find a feature-description block that has an ✦ AI badge
    const featureBlock = page
      .locator('[data-testid="feature-description"]')
      .filter({ has: page.locator('text=✦ AI') })
      .first();

    // Summary text: non-empty and shorter than the raw feature prose
    const summaryText = await featureBlock.locator('p').textContent({ timeout: 10_000 });
    expect(summaryText).toBeTruthy();
    expect(summaryText.length).toBeLessThan(600);

    // "Show original" restores the full source text
    const showOriginalBtn = featureBlock.locator('button', { hasText: /Show original/i });
    await expect(showOriginalBtn).toBeVisible({ timeout: 5_000 });
    await showOriginalBtn.click();
    const originalText = await featureBlock.locator('p').textContent({ timeout: 10_000 });
    expect(originalText.length).toBeGreaterThan(summaryText.length);

    // Toggle back to summary
    await featureBlock.locator('button', { hasText: /Show summary/i }).click();
    expect(await featureBlock.locator('p').textContent({ timeout: 5_000 })).toBe(summaryText);
  });
});
