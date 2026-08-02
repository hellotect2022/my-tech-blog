#!/usr/bin/env node
/**
 * deploy.mjs — One-command publish.
 *
 * Runs: sync-from-vault → git add → git commit → git push
 *
 * Usage:
 *   npm run deploy                           # auto commit message
 *   npm run deploy -- "post: Rust 정리"      # custom message
 *
 * Exits early if nothing changed (no empty commits).
 */
import { execSync } from 'node:child_process';

function run(cmd) {
  console.log(`▶ ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
}

function quietOutput(cmd) {
  try {
    return execSync(cmd, { stdio: 'pipe' }).toString().trim();
  } catch {
    return '';
  }
}

console.log('━━━ deploy: publish pipeline ━━━━━━━━━━━━━━━━━━━━━━\n');

// 1. Sync vault → synced/
run('node scripts/sync-from-vault.mjs');
console.log('');

// 2. Stage all changes
run('git add -A');

// 3. If nothing staged, exit clean
const staged = quietOutput('git diff --cached --name-only');
if (!staged) {
  console.log('\n✓ No changes to publish. Working tree clean.');
  process.exit(0);
}

const files = staged.split('\n').filter(Boolean);
console.log(`\n✎ Staged ${files.length} file(s):`);
files.slice(0, 20).forEach(f => console.log(`  - ${f}`));
if (files.length > 20) console.log(`  ... and ${files.length - 20} more`);

// 4. Compose commit message
const customMsg = process.argv.slice(2).join(' ').trim();
const now = new Date().toISOString().slice(0, 10);
const msg = customMsg || `publish: ${now} (${files.length} file${files.length > 1 ? 's' : ''})`;

console.log(`\n✎ Commit message: "${msg}"\n`);

// 5. Commit + push
run(`git commit -m ${JSON.stringify(msg)}`);
console.log('');
run('git push');

// 6. Report
const remote = quietOutput('git remote get-url origin');
const actionsUrl = remote
  .replace(/^git@github\.com:/, 'https://github.com/')
  .replace(/\.git$/, '') + '/actions';

console.log('\n━━━ ✓ Deployed ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`  Actions:  ${actionsUrl}`);
console.log('  Site will update in ~1-2 min after Actions finish.');
