// Bookmarked. — pre-commit privacy check
// Fails (exit 1) if the project folder contains anything that looks like personal reading data,
// an environment file or a credential. Run it before every commit: npm run check:privacy
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname, basename } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.vercel']);
const FIXTURES = 'tests/fixtures/';          // fictional test data only (see tests/fixtures/README.md)
const problems = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (SKIP_DIRS.has(name)) continue;
    if (statSync(full).isDirectory()) { walk(full); continue; }
    check(full, relative(ROOT, full).split('\\').join('/'));
  }
}

const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{16,}/, 'API key'],
  [/\bsk-[A-Za-z0-9_-]{20,}/, 'API key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
];

function check(full, rel) {
  const ext = extname(rel).toLowerCase(), base = basename(rel).toLowerCase();
  const inFixtures = rel.startsWith(FIXTURES);
  if (/^\.env($|\.)/.test(base) && base !== '.env.example') problems.push(`${rel}: environment file (keep it out of Git)`);
  if (['.csv', '.tsv'].includes(ext) && !inFixtures) problems.push(`${rel}: spreadsheet file outside tests/fixtures (personal exports must not be committed)`);
  if (/^bookmarked-.*\.(json|png)$/.test(base) && !inFixtures) problems.push(`${rel}: looks like a Bookmarked. backup or slide download`);
  if (statSync(full).size > 2_000_000 || ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff2'].includes(ext)) return;
  const text = readFileSync(full, 'utf8');
  if (!inFixtures && /^\uFEFF?"?Book Id"?,"?Title"?,"?Author"?/m.test(text)) problems.push(`${rel}: contains a Goodreads export header`);
  if (!inFixtures && /"app"\s*:\s*"Bookmarked\."\s*,\s*"kind"\s*:\s*"(library|library-backup|draft)"/.test(text)) problems.push(`${rel}: contains a Bookmarked. library backup`);
  for (const [re, what] of SECRET_PATTERNS) if (re.test(text)) problems.push(`${rel}: possible ${what}`);
}

walk(ROOT);
if (problems.length) {
  console.error('Privacy check failed:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('Privacy check passed: no personal reading data, environment files or credentials found.');
