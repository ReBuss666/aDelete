#!/usr/bin/env node
/**
 * Синхронизирует каноничный JSON-файл `frontend/src/aboutChapters.json`
 * в тонкий генерируемый TS-модуль `frontend/src/aboutChaptersData.ts`
 * для 100% нативной поддержки во всех браузерах (без import attributes `with { type: 'json' }`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const JSON_PATH = path.join(REPO_ROOT, 'frontend', 'src', 'aboutChapters.json');
const TS_PATH = path.join(REPO_ROOT, 'frontend', 'src', 'aboutChaptersData.ts');

export function syncChaptersData(rawJsonText) {
  const source = rawJsonText ?? fs.readFileSync(JSON_PATH, 'utf8');
  const parsed = JSON.parse(source);
  if (!Array.isArray(parsed)) {
    throw new Error('aboutChapters.json must export a top-level array');
  }
  const formatted = JSON.stringify(parsed, null, 2);
  const content =
    `// AUTO-GENERATED from frontend/src/aboutChapters.json — do not edit manually.\n` +
    `// Run \`node scripts/sync-me-chapters.mjs\` (executed automatically by npm run build / typecheck).\n` +
    `export const ABOUT_CHAPTERS_JSON: readonly unknown[] = ${formatted};\n`;

  const tmpPath = `${TS_PATH}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, TS_PATH);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncChaptersData();
}
