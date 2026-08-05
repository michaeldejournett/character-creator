/**
 * PDF export harness.
 *
 * Fills the real character sheet template with stress-case characters, then
 * measures every field it wrote against that field's actual box. Isolates PDF
 * work from the React app: no browser, no API, no model.
 *
 *   npm run pdf                       audit every fixture
 *   npm run pdf -- srd-rogue          one fixture
 *   npm run pdf -- --verbose          list every field, not just the problems
 *   npm run pdf -- --png              also rasterize the pages to look at
 *
 * Exits non-zero when any field overflows its box or a spell lands in the wrong
 * level, so it works as a check as well as a tool.
 *
 * Output lands in scripts/pdf-harness/out/ (git-ignored).
 */

import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fixtures, fixtureNames } from './fixtures.mjs';
import { auditPdf, auditSpellPlacement } from './audit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(HERE, 'out');
const TEMPLATE = path.join(ROOT, 'public/docs/5E_CharacterSheet_Fillable.pdf');

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const requested = args.filter((a) => !a.startsWith('--'));
const verbose = flags.has('--verbose');
const wantPng = flags.has('--png');

const names = requested.length ? requested : fixtureNames;
for (const name of names) {
  if (!fixtures[name]) {
    console.error(`Unknown fixture "${name}". Available: ${fixtureNames.join(', ')}`);
    process.exit(1);
  }
}

const c = {
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

// Overflow means text is drawn outside its box, which is invisible on print.
// Truncation is a deliberate, visible fallback — worth reporting, not a failure.
const FAILING = new Set([
  'overflow-width',
  'overflow-height',
  'too-small',
  'wrong-level-block',
  'unknown-spell',
  'spell-missing',
  'wrong-prepared-state',
]);

async function main() {
  await mkdir(OUT, { recursive: true });

  // Load the app's own module through Vite so the harness exercises the real
  // exporter rather than a copy that can drift away from it.
  const server = await createServer({
    configFile: false,
    root: ROOT,
    logLevel: 'error',
    server: { middlewareMode: true },
    appType: 'custom',
  });

  let templateBytes;
  try {
    templateBytes = await readFile(TEMPLATE);
  } catch {
    console.error(`Template not found at ${TEMPLATE}`);
    process.exit(1);
  }

  const { fillCharacterSheetAndSave } = await server.ssrLoadModule(
    '/src/CharacterCreator/utils/pdfExport.js'
  );

  let totalFailing = 0;
  const written = [];

  for (const name of names) {
    const { character, ac, label } = fixtures[name];
    console.log(`\n${c.bold(name)} ${c.dim(`— ${label}`)}`);

    const started = Date.now();
    let bytes;
    try {
      bytes = await fillCharacterSheetAndSave(character, ac, templateBytes);
    } catch (err) {
      console.log(`  ${c.red('EXPORT THREW')} ${err.message}`);
      console.log(c.dim(err.stack?.split('\n').slice(1, 4).join('\n') ?? ''));
      totalFailing++;
      continue;
    }
    const elapsed = Date.now() - started;

    const file = path.join(OUT, `${name}.pdf`);
    await writeFile(file, bytes);
    written.push({ name, file });

    const { fields, problems } = await auditPdf(bytes);

    // Spells that overflow the sheet's slots are expected on the overflow
    // fixture; a spell in the wrong level's box never is.
    const spells = character.spells || [];
    const { problems: spellProblems, blocks } = await auditSpellPlacement(bytes, spells);
    const overCapacity = spells.length > blocks.reduce((n, b) => n + b.slots, 0);
    for (const p of spellProblems) {
      if (p.kind === 'spell-missing' && overCapacity) continue;
      problems.push({ name: 'spells', ...p });
    }

    const failing = problems.filter((p) => FAILING.has(p.kind));
    const notes = problems.filter((p) => !FAILING.has(p.kind));
    totalFailing += failing.length;

    const verdict = failing.length
      ? c.red(`${failing.length} overflowing`)
      : c.green('all fields fit');
    console.log(
      `  ${fields.length} fields filled in ${elapsed}ms — ${verdict}` +
        (notes.length ? c.dim(`, ${notes.length} noted`) : '')
    );

    for (const p of failing) {
      console.log(`  ${c.red('✗')} ${p.name.padEnd(22)} ${p.kind}: ${p.detail}`);
    }
    for (const p of notes) {
      console.log(`  ${c.yellow('!')} ${p.name.padEnd(22)} ${p.kind}: ${p.detail}`);
    }

    if (verbose) {
      console.log(c.dim('  ── every filled field ──'));
      for (const f of fields) {
        const size = f.size === null ? 'none' : f.size === 0 ? 'auto' : `${f.size}pt`;
        const preview = f.text.replace(/\n/g, ' ⏎ ').slice(0, 60);
        console.log(
          c.dim(
            `  ${f.name.padEnd(22)} ${String(size).padStart(5)} ` +
              `${String(f.box.width).padStart(6)}×${String(f.box.height).padEnd(6)} ` +
              `${f.multiline ? 'multi' : 'single'} ${f.status.padEnd(15)} ${preview}`
          )
        );
      }
    }
  }

  await server.close();

  if (wantPng) {
    const { renderPdfs } = await import('./render.mjs');
    await renderPdfs(written, OUT);
  }

  console.log(
    `\n${totalFailing ? c.red(`${totalFailing} field(s) overflow their box`) : c.green('No field overflows its box.')}`
  );
  console.log(c.dim(`PDFs in ${path.relative(process.cwd(), OUT)}`));
  process.exit(totalFailing ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
