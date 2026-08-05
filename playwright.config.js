import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://localhost:5173/character-creator/',
    headless: true,
  },
  webServer: {
    command: 'npx vite --port 5173',
    url: 'http://localhost:5173/character-creator/',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    {
      // Runs with real WebGPU + a persistent context so model weights survive between runs.
      // First run downloads ~800MB (1.5B model); subsequent runs load from disk.
      // Run with: npx playwright test --project=llm
      name: 'llm',
      testMatch: '**/llm-*.spec.js',
      globalSetup: './e2e/llm-global-setup.js',
      use: {
        browserName: 'chromium',
        headless: false,
      },
    },
  ],
});
