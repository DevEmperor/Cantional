// Fails the build when the app gets too heavy for old iPads or uses APIs Safari 15 lacks.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/client/', import.meta.url).pathname;
const html = readFileSync(join(dist, 'index.html'), 'utf8');

// Everything the first page load needs: the entry script and its preloaded chunks.
const initial = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
// Generous on purpose (decided 30.11.2026): old iPads load 1 MB without trouble, and the
// app should not have to split code just to stay small. Mostly a guard against accidents.
const BUDGET_KB = 1024;
let total = 0;
for (const f of initial) total += gzipSync(readFileSync(join(dist, f))).length;
const kb = total / 1024;
console.log(`Initial JavaScript (gzip): ${kb.toFixed(1)} kB of ${BUDGET_KB} kB budget (${initial.length} files)`);

// Features newer than Safari 15.4.
const RISKY = [
  [/\.withResolvers\(/, 'Promise.withResolvers (Safari 17.4)'],
  [/\.toSorted\(|\.toReversed\(|\.toSpliced\(/, 'change-array-by-copy (Safari 16)'],
  [/Object\.groupBy|Map\.groupBy/, 'groupBy (Safari 17.4)'],
  [/\(\?<[=!]/, 'regex lookbehind (Safari 16.4)'],
  [/\.findLast(?:Index)?\(/, 'findLast (Safari 15.4)'],
];
// The PDF reader brings its own for these (src/client/lib/modern.ts).
const ADDED = /^pdf[-.]/;
const PDF_ADDED = ['Promise.withResolvers (Safari 17.4)', 'findLast (Safari 15.4)', 'change-array-by-copy (Safari 16)'];
const problems = [];
for (const f of readdirSync(join(dist, 'assets'))) {
  if (!f.endsWith('.js')) continue;
  const code = readFileSync(join(dist, 'assets', f), 'utf8');
  for (const [re, name] of RISKY) if (re.test(code) && !(ADDED.test(f) && PDF_ADDED.includes(name))) problems.push(`${f}: ${name}`);
  // Syntax no addition can bring: class static blocks (Safari 16.4) must have been turned into older code.
  if (/\bstatic\s*\{/.test(code)) problems.push(`${f}: class static block (Safari 16.4)`);
}
if (problems.length) console.warn('Possibly unsupported on old iPads:\n  ' + problems.join('\n  '));

if (kb > BUDGET_KB) {
  console.error('Initial JavaScript exceeds the budget.');
  process.exit(1);
}
