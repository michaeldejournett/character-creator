import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

// Vitest runs with `globals: true` (see vite.config.js), so test files get the
// suite API on globalThis rather than via import.
const vitestGlobals = {
  describe: 'readonly',
  it: 'readonly',
  test: 'readonly',
  expect: 'readonly',
  vi: 'readonly',
  beforeAll: 'readonly',
  afterAll: 'readonly',
  beforeEach: 'readonly',
  afterEach: 'readonly',
};

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'playwright-llm-cache/**',
      'playwright-report/**',
      'test-results/**',
      'scripts/.app-profile/**',
      'scripts/pdf-harness/out/**',
      'scripts/_tmp-*.mjs',
    ],
  },

  js.configs.recommended,

  // Application source.
  {
    files: ['src/**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,

      // The project has never used PropTypes and has no type layer to generate
      // them from; turning this on would mean 240 annotations that document
      // nothing the call sites don't already show.
      'react/prop-types': 'off',

      // Swallowing an error is a deliberate idiom here — cache writes, storage
      // access and engine teardown are all best-effort. Other empty blocks are
      // still worth flagging.
      'no-empty': ['error', { allowEmptyCatch: true }],

      // This codebase is dense with effects that sync derived state onto the
      // character. Missing deps there are the bug class that actually bites, so
      // it is worth seeing — but as a warning, since a few effects deliberately
      // read a value without subscribing to it.
      'react-hooks/exhaustive-deps': 'warn',

      // Unused args are usually a signal here, but leading-underscore names and
      // ignored catch bindings are an intentional convention in this repo.
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrors: 'none', varsIgnorePattern: '^_' },
      ],

      // warn/error carry real diagnostics for API, PDF and LLM failures, and
      // debug is used deliberately for non-actionable notes (browsers hide it
      // at the default log level). Stray console.log does not belong in the
      // shipped bundle.
      'no-console': ['warn', { allow: ['warn', 'error', 'debug'] }],

      // React Compiler rules, shipped as errors in react-hooks v6. They flag
      // real inefficiencies (an effect that setStates synchronously, a useMemo
      // the compiler can't verify) but the code they point at is working and
      // predates them, so they are advisory here rather than build-breaking.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
    },
  },

  // Test files: same rules, plus the Vitest globals and jsdom's browser API.
  {
    files: ['src/**/*.{test,spec}.{js,jsx}', 'src/test/**/*.js'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, ...vitestGlobals },
    },
    rules: { 'no-console': 'off' },
  },

  // Node-side tooling: Playwright specs, the PDF harness, config files.
  // Browser globals are included because page.evaluate() bodies are written
  // here but execute in the page.
  {
    files: ['e2e/**/*.js', 'scripts/**/*.mjs', '*.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, ...vitestGlobals },
    },
    rules: { 'no-console': 'off' },
  },

  // Must stay last: turns off every rule Prettier owns.
  prettier,
];
