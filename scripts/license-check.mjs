// Dependency license check (allowlist).
// Reads `pnpm licenses list --json --recursive` (all installed deps of every
// workspace project, prod + dev) and fails
// if any package's license is not allowed by scripts/license-policy.mjs, or if
// no package was found at all (e.g. node_modules not installed).
import { execSync } from 'node:child_process';
import { ALLOWED, checkLicenses } from './license-policy.mjs';

function readLicenses() {
  // Run through the shell so `pnpm` is resolved from PATH on every platform
  // (pnpm.cmd / pnpm.ps1 / standalone binary on Windows, pnpm on Linux CI).
  // `--recursive` includes every workspace project (apps/*, packages/*), not
  // only the root package.json.
  const out = execSync('pnpm licenses list --json --recursive', {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return /** @type {Record<string, Array<{ name: string, versions: string[] }>>} */ (
    JSON.parse(out)
  );
}

const { ok, total, violations, excepted } = checkLicenses(readLicenses());

for (const line of excepted) console.log(`license:check exception: ${line}`);

if (total === 0) {
  console.error('license:check failed: no packages found. Run `pnpm install` first.');
  process.exit(1);
}

if (!ok) {
  console.error(`license:check failed: ${violations.length} package(s) not allowed:`);
  for (const line of violations) console.error(`  - ${line}`);
  console.error('Allowed: ' + [...ALLOWED].join(', '));
  process.exit(1);
}

console.log(`license:check passed: ${total} package(s) checked.`);
