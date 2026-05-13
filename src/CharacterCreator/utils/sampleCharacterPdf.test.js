/**
 * Generates a filled level 20 character sheet PDF.
 * Run: npm run sample:pdf
 * No React/UI - runs in Node via Vitest.
 */
import { it, vi } from 'vitest';
import { readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { generateSampleCharacter } from './sampleCharacter.js';

// Mock Transformers to prevent network requests for 200MB models and 30s timeouts
vi.mock('@huggingface/transformers', () => ({
  pipeline: vi.fn(),
  env: { allowLocalModels: false, allowRemoteModels: false },
}));

it('generates sample character PDF', async () => {
  const projectRoot = process.cwd();

  const { fillCharacterSheetAndSave } = await import('./pdfExport.js');

  const character = generateSampleCharacter();
  const templatePath = join(projectRoot, 'public', 'docs', '5E_CharacterSheet_Fillable.pdf');
  const templateBuf = await readFile(templatePath);
  const templateBytes = new Uint8Array(templateBuf);

  const currentAC = Number(character.ac) || 10;
  const pdfBytes = await fillCharacterSheetAndSave(character, currentAC, templateBytes);

  const outFile = `${character.name.replace(/\s+/g, '-').toLowerCase()}_sheet.pdf`;
  const outPath = join(projectRoot, outFile);
  await writeFile(outPath, Buffer.from(pdfBytes));

  console.log(`\n✅ PDF written to ${outPath}\n`);
}, 30000);
