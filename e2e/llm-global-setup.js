import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

const CACHE_DIR = path.resolve(process.cwd(), 'playwright-llm-cache');

export default async function globalSetup() {
  // Kill every Playwright Chrome process (main + renderer + gpu + crashpad children)
  // that references playwright-llm-cache — a leftover from a crashed prior run.
  try {
    execSync(
      `powershell -Command "` +
        `Get-WmiObject Win32_Process | ` +
        `Where-Object { $_.CommandLine -like '*playwright-llm-cache*' -and $_.Name -eq 'chrome.exe' } | ` +
        `ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`,
      { stdio: 'ignore' }
    );
  } catch {
    /* ignore */
  }

  await new Promise((r) => setTimeout(r, 2000));

  // Remove stale lock files
  for (const f of [
    path.join(CACHE_DIR, 'SingletonLock'),
    path.join(CACHE_DIR, 'SingletonSocket'),
    path.join(CACHE_DIR, 'Default', 'LOCK'),
  ]) {
    try {
      fs.unlinkSync(f);
    } catch {
      /* fine */
    }
  }
}
