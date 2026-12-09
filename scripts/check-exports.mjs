import fs from 'node:fs';
import path from 'node:path';

const SRC_DIR = path.resolve(process.cwd(), 'src');
const TESTS_DIR = path.resolve(process.cwd(), 'tests');
const ALLOWED_ENTRY_EXPORTS = new Set([
  'src/app.ts:createApp',
  'src/app.ts:default',
  'src/routes/api.ts:DEMO_SCENARIOS',
  'src/services/gemini.ts:buildOfflineExtraction',
]);

function walkTsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

const files = walkTsFiles(SRC_DIR);
const allSearchFiles = [...files, ...walkTsFiles(TESTS_DIR)];
const allSources = new Map(allSearchFiles.map((f) => [f, fs.readFileSync(f, 'utf8')]));
const dead = [];

for (const file of files) {
  const content = allSources.get(file) || '';
  const rel = path.relative(process.cwd(), file);
  const matches = content.matchAll(
    /export\s+(?:async\s+)?(?:function|const|class|interface|type)\s+([A-Za-z0-9_]+)/g,
  );
  for (const m of matches) {
    const symbol = m[1];
    if (!symbol || ALLOWED_ENTRY_EXPORTS.has(`${rel}:${symbol}`)) continue;
    const usedElsewhere = Array.from(allSources.entries()).some(
      ([otherFile, otherContent]) => otherFile !== file && otherContent.includes(symbol),
    );
    if (!usedElsewhere) dead.push(`${rel}:${symbol}`);
  }
}

if (dead.length > 0) {
  console.error('Unused exports detected:', dead.join(', '));
  process.exit(1);
}
console.log(`Checked ${files.length} source files: 0 unused exports.`);
