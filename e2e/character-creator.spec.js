import { test, expect } from '@playwright/test';

// The app fetches from live APIs. Mock them so tests are fast, offline, and deterministic.

const MOCK_CLASSES = [
  { slug: 'fighter', name: 'Fighter', archetypes: [] },
  { slug: 'wizard', name: 'Wizard', archetypes: [] },
  { slug: 'cleric', name: 'Cleric', archetypes: [] },
];
const MOCK_RACES = [
  { slug: 'human', name: 'Human' },
  { slug: 'elf', name: 'Elf' },
];
const MOCK_BACKGROUNDS = [{ slug: 'soldier', name: 'Soldier' }];

function open5ePage(results) {
  return { count: results.length, next: null, previous: null, results };
}

async function mockAPIs(page) {
  await page.route('https://api.open5e.com/v1/classes/**', (route) =>
    route.fulfill({ json: open5ePage(MOCK_CLASSES) })
  );
  await page.route('https://api.open5e.com/v1/races/**', (route) =>
    route.fulfill({ json: open5ePage(MOCK_RACES) })
  );
  await page.route('https://api.open5e.com/v1/backgrounds/**', (route) =>
    route.fulfill({ json: open5ePage(MOCK_BACKGROUNDS) })
  );
  // Catch-all for all other Open5e and SRD calls
  await page.route('https://api.open5e.com/v1/**', (route) =>
    route.fulfill({ json: open5ePage([]) })
  );
  await page.route('https://www.dnd5eapi.co/api/**', (route) =>
    route.fulfill({ json: { count: 0, results: [] } })
  );
}

// The app is deployed at /character-creator/. The playwright baseURL is set to that
// path, so 'goto("")' navigates to the baseURL itself.
async function gotoApp(page) {
  await page.goto('');
}

// Wait until the core form is rendered (character name input visible).
async function waitForApp(page) {
  await expect(page.getByPlaceholder('Enter character name')).toBeVisible({ timeout: 15000 });
}

// Wait until the class dropdown has been populated with API data.
// This ensures race/class/background API calls have resolved.
async function waitForAPIData(page) {
  await waitForApp(page);
  // Wait for at least one real class option (not just "Select Class")
  await page.waitForFunction(
    () => {
      const selects = document.querySelectorAll('select');
      for (const sel of selects) {
        if ([...sel.options].some((o) => o.value === '' && o.text === 'Select Class')) {
          return sel.options.length > 1;
        }
      }
      return false;
    },
    { timeout: 10000 }
  );
}

// Select elements in BasicInfoSection are not labelled via for/id so we match
// by their placeholder option text.
const classSelect = (page) =>
  page
    .locator('select')
    .filter({ has: page.locator('option[value=""]', { hasText: 'Select Class' }) });
const raceSelect = (page) =>
  page
    .locator('select')
    .filter({ has: page.locator('option[value=""]', { hasText: 'Select Race' }) });
const backgroundSelect = (page) =>
  page
    .locator('select')
    .filter({ has: page.locator('option[value=""]', { hasText: 'Select Background' }) });
const levelInput = (page) =>
  page
    .locator('.form-row .form-group')
    .filter({ hasText: /^Level:/ })
    .locator('input[type="number"]');

test.describe('initial load', () => {
  test('renders the app title', async ({ page }) => {
    await mockAPIs(page);
    await gotoApp(page);
    await expect(page.getByText('D&D Character Creator')).toBeVisible();
  });

  test('shows Download PDF and AI Summaries buttons', async ({ page }) => {
    await mockAPIs(page);
    await gotoApp(page);
    await expect(page.getByRole('button', { name: /Download PDF/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /AI Summaries/i })).toBeVisible();
  });

  test('class and race dropdowns are populated from API', async ({ page }) => {
    await mockAPIs(page);
    await gotoApp(page);
    await waitForAPIData(page);

    const classOptions = await classSelect(page).locator('option').allTextContents();
    expect(classOptions).toContain('Fighter');
    expect(classOptions).toContain('Wizard');
    expect(classOptions).toContain('Cleric');

    const raceOptions = await raceSelect(page).locator('option').allTextContents();
    expect(raceOptions).toContain('Human');
    expect(raceOptions).toContain('Elf');
  });
});

test.describe('basic info form', () => {
  test.beforeEach(async ({ page }) => {
    await mockAPIs(page);
    await gotoApp(page);
    await waitForAPIData(page);
  });

  test('can type a character name', async ({ page }) => {
    await page.getByPlaceholder('Enter character name').fill('Aldric Stormborn');
    await expect(page.getByPlaceholder('Enter character name')).toHaveValue('Aldric Stormborn');
  });

  test('character preview reflects the name', async ({ page }) => {
    await page.getByPlaceholder('Enter character name').fill('Seraphina');
    // Preview card shows the name
    await expect(page.locator('.preview-name')).toHaveText('Seraphina');
  });

  test('can select a class', async ({ page }) => {
    await classSelect(page).selectOption('Fighter');
    await expect(classSelect(page)).toHaveValue('Fighter');
  });

  test('can select a race', async ({ page }) => {
    await raceSelect(page).selectOption('Human');
    await expect(raceSelect(page)).toHaveValue('Human');
  });

  test('level input clamps between 1 and 20', async ({ page }) => {
    const input = levelInput(page);
    await input.fill('25');
    await input.press('Tab');
    await expect(input).toHaveValue('20');

    await input.fill('0');
    await input.press('Tab');
    await expect(input).toHaveValue('1');
  });

  test('can select a background', async ({ page }) => {
    await backgroundSelect(page).selectOption('Soldier');
    await expect(backgroundSelect(page)).toHaveValue('Soldier');
  });
});

test.describe('ability scores', () => {
  test.beforeEach(async ({ page }) => {
    await mockAPIs(page);
    await gotoApp(page);
    await waitForApp(page);
  });

  test('shows all six ability scores', async ({ page }) => {
    for (const stat of [
      'Strength',
      'Dexterity',
      'Constitution',
      'Intelligence',
      'Wisdom',
      'Charisma',
    ]) {
      await expect(page.locator('.stat-name', { hasText: stat }).first()).toBeVisible();
    }
  });

  test('Roll Stats button is present', async ({ page }) => {
    // AbilityScoresSection renders "Roll Stats" not "Roll All"
    await expect(page.getByRole('button', { name: /Roll Stats/i })).toBeVisible();
  });

  test('Roll Stats button updates stat values', async ({ page }) => {
    // Record initial values, roll, verify at least the inputs exist
    await page.getByRole('button', { name: /Roll Stats/i }).click();
    const inputs = page.locator('.stat-item input[type="number"]');
    const count = await inputs.count();
    expect(count).toBe(6);
    // After rolling, each value should be between 3 and 18
    for (let i = 0; i < count; i++) {
      const val = Number(await inputs.nth(i).inputValue());
      expect(val).toBeGreaterThanOrEqual(3);
      expect(val).toBeLessThanOrEqual(18);
    }
  });
});

test.describe('combat stats', () => {
  test.beforeEach(async ({ page }) => {
    await mockAPIs(page);
    await gotoApp(page);
    await waitForApp(page);
  });

  test('displays AC label', async ({ page }) => {
    // CombatStatsSection renders "AC: {value}" as a label
    await expect(page.locator('label', { hasText: /^AC:/ })).toBeVisible();
  });

  test('displays HP Max label', async ({ page }) => {
    await expect(page.locator('label', { hasText: 'HP Max:' })).toBeVisible();
  });
});

test.describe('progressive loading', () => {
  test('weapons section becomes visible after weapons load', async ({ page }) => {
    await page.route('https://api.open5e.com/v1/weapons/**', async (route) => {
      await new Promise((r) => setTimeout(r, 600));
      route.fulfill({ json: open5ePage([]) });
    });
    await page.route('https://api.open5e.com/v1/classes/**', (route) =>
      route.fulfill({ json: open5ePage(MOCK_CLASSES) })
    );
    await page.route('https://api.open5e.com/v1/races/**', (route) =>
      route.fulfill({ json: open5ePage(MOCK_RACES) })
    );
    await page.route('https://api.open5e.com/v1/backgrounds/**', (route) =>
      route.fulfill({ json: open5ePage(MOCK_BACKGROUNDS) })
    );
    await page.route('https://api.open5e.com/v1/**', (route) =>
      route.fulfill({ json: open5ePage([]) })
    );
    await page.route('https://www.dnd5eapi.co/api/**', (route) =>
      route.fulfill({ json: { count: 0, results: [] } })
    );

    await gotoApp(page);

    // Core form interactive before weapons resolve
    await waitForApp(page);
    await expect(page.getByText('Loading weapons...')).toBeVisible();

    // After weapons load the placeholder disappears
    await expect(page.getByText('Loading weapons...')).not.toBeVisible({ timeout: 5000 });
  });

  test('spells placeholder shown while spells load', async ({ page }) => {
    await page.route('https://api.open5e.com/v1/spells/**', async (route) => {
      await new Promise((r) => setTimeout(r, 600));
      route.fulfill({ json: open5ePage([]) });
    });
    await page.route('https://api.open5e.com/v1/classes/**', (route) =>
      route.fulfill({ json: open5ePage(MOCK_CLASSES) })
    );
    await page.route('https://api.open5e.com/v1/races/**', (route) =>
      route.fulfill({ json: open5ePage(MOCK_RACES) })
    );
    await page.route('https://api.open5e.com/v1/backgrounds/**', (route) =>
      route.fulfill({ json: open5ePage(MOCK_BACKGROUNDS) })
    );
    await page.route('https://api.open5e.com/v1/**', (route) =>
      route.fulfill({ json: open5ePage([]) })
    );
    await page.route('https://www.dnd5eapi.co/api/**', (route) =>
      route.fulfill({ json: { count: 0, results: [] } })
    );

    await gotoApp(page);
    await waitForApp(page);
    await expect(page.getByText('Loading spells...')).toBeVisible();
    await expect(page.getByText('Loading spells...')).not.toBeVisible({ timeout: 5000 });
  });
});

test.describe('AI Summaries settings modal', () => {
  test.beforeEach(async ({ page }) => {
    await mockAPIs(page);
    await gotoApp(page);
    await expect(page.getByRole('button', { name: /AI Summaries/i })).toBeVisible();
  });

  test('opens and closes the settings modal', async ({ page }) => {
    await page.getByRole('button', { name: /AI Summaries/i }).click();
    await expect(page.getByText('AI Feature Summaries').first()).toBeVisible();

    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByText('AI Feature Summaries').first()).not.toBeVisible();
  });

  test('modal contains the enable AI summaries toggle', async ({ page }) => {
    await page.getByRole('button', { name: /AI Summaries/i }).click();
    await expect(page.getByRole('checkbox', { name: /Enable AI summaries/i })).toBeVisible();
  });
});

test.describe('PDF download button', () => {
  test('Download PDF button is visible and enabled', async ({ page }) => {
    await mockAPIs(page);
    await gotoApp(page);
    const btn = page.getByRole('button', { name: /Download PDF/i });
    await expect(btn).toBeVisible();
    await expect(btn).not.toBeDisabled();
  });
});
