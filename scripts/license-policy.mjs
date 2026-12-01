// License policy used by scripts/license-check.mjs (pure functions, unit-tested).
//
// - SPDX expressions are parsed by `spdx-expression-parse`, which checks every
//   identifier against the `spdx-license-ids` / `spdx-exceptions` lists and
//   handles parentheses, precedence (AND binds tighter than OR), `+` and
//   `WITH`. Anything it cannot parse (unknown identifier, bad syntax, empty)
//   is rejected. Operators (AND/OR/WITH) are read case-insensitively, so
//   `MIT or ISC` is accepted; identifiers must still match the official SPDX
//   list exactly (`mit` is rejected).
// - On the parse tree: AND needs every term allowed; OR needs at least one.
//   If the tree contains a `WITH` exception or a `LicenseRef-*`/`DocumentRef-*`
//   reference, the whole expression is rejected — even if another OR branch
//   would be allowed.
// - Valid but non-allowlisted licenses (e.g. GPL-3.0-only) are evaluated
//   normally, so `MIT OR GPL-3.0-only` is allowed.
// - EXCEPTIONS: exact package names allowed only for one exact license
//   expression. Each entry needs a reason. Keep this list short and reviewed.

import parseExpression from 'spdx-expression-parse';

export const ALLOWED = new Set([
  '0BSD',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC0-1.0',
  'CC-BY-4.0',
  'ISC',
  'MIT',
  'MIT-0',
  'Python-2.0',
  'Unlicense',
]);

/** @type {ReadonlyArray<{ names: ReadonlySet<string>, license: string, reason: string }>} */
export const EXCEPTIONS = [
  {
    // lightningcss and the platform binaries present in pnpm-lock.yaml.
    names: new Set([
      'lightningcss',
      'lightningcss-android-arm64',
      'lightningcss-darwin-arm64',
      'lightningcss-darwin-x64',
      'lightningcss-freebsd-x64',
      'lightningcss-linux-arm-gnueabihf',
      'lightningcss-linux-arm64-gnu',
      'lightningcss-linux-arm64-musl',
      'lightningcss-linux-x64-gnu',
      'lightningcss-linux-x64-musl',
      'lightningcss-win32-arm64-msvc',
      'lightningcss-win32-x64-msvc',
    ]),
    license: 'MPL-2.0',
    reason:
      'Transitive dev-only dependency of vitest (via vite). Not modified or bundled into the app; MPL-2.0 is file-level copyleft. Approved by owner.',
  },
  {
    // Data-only package (list of SPDX exception ids) pulled in by spdx-expression-parse.
    names: new Set(['spdx-exceptions']),
    license: 'CC-BY-3.0',
    reason:
      'Dev-only dependency of spdx-expression-parse used by scripts/license-check. Data list only, not bundled into the app. Approved by owner (narrow exception; CC-BY-3.0 is not on ALLOWED).',
  },
];

/**
 * @typedef {{ license: string, plus?: boolean, exception?: string }} LicenseNode
 * @typedef {{ left: SpdxNode, conjunction: 'and' | 'or', right: SpdxNode }} ConjunctionNode
 * @typedef {LicenseNode | ConjunctionNode} SpdxNode
 */

const REJECTED_IDS = new Set(['UNKNOWN', 'NONE', 'NOASSERTION']);

/**
 * Parses with spdx-expression-parse. Returns null when the expression is not
 * valid SPDX (unknown identifier, bad syntax, empty value, ...).
 * @param {string} expr
 * @returns {SpdxNode | null}
 */
function parseSpdx(expr) {
  try {
    return /** @type {SpdxNode} */ (parseExpression(expr));
  } catch {
    return null;
  }
}

/**
 * True if any leaf in the tree must reject the whole expression:
 * a `WITH` exception, a `LicenseRef-*`/`DocumentRef-*` reference, or
 * UNKNOWN/NONE/NOASSERTION.
 * @param {SpdxNode} node
 * @returns {boolean}
 */
function hasRejectedLeaf(node) {
  if ('conjunction' in node) return hasRejectedLeaf(node.left) || hasRejectedLeaf(node.right);
  if (node.exception !== undefined) return true;
  if (node.license.startsWith('LicenseRef-') || node.license.startsWith('DocumentRef-')) {
    return true;
  }
  return REJECTED_IDS.has(node.license.toUpperCase());
}

/**
 * AND needs both sides allowed; OR needs at least one. A `+` suffix
 * ("or later") is evaluated by the named license.
 * @param {SpdxNode} node
 * @param {ReadonlySet<string>} allowed
 * @returns {boolean}
 */
function evaluate(node, allowed) {
  if ('conjunction' in node) {
    const left = evaluate(node.left, allowed);
    const right = evaluate(node.right, allowed);
    return node.conjunction === 'and' ? left && right : left || right;
  }
  return allowed.has(node.license);
}

/**
 * Evaluates an SPDX license expression against the allowlist.
 * Returns false for anything it cannot evaluate safely.
 * @param {string | null | undefined} expr
 * @param {ReadonlySet<string>} [allowed]
 * @returns {boolean}
 */
export function isAllowedExpression(expr, allowed = ALLOWED) {
  if (typeof expr !== 'string' || expr.trim() === '') return false;
  const tree = parseSpdx(expr);
  if (tree === null || hasRejectedLeaf(tree)) return false;
  return evaluate(tree, allowed);
}

/**
 * @param {string} name
 * @param {string} license
 */
export function findException(name, license) {
  return EXCEPTIONS.find((e) => e.names.has(name) && e.license === license);
}

/**
 * @param {string} name
 * @param {string} license
 * @returns {{ ok: true, exception?: { reason: string } } | { ok: false }}
 */
export function checkPackage(name, license) {
  if (isAllowedExpression(license)) return { ok: true };
  const exception = findException(name, license);
  if (exception) return { ok: true, exception };
  return { ok: false };
}

/**
 * Checks the output of `pnpm licenses list --json`. Fails when any package is
 * not allowed, or when no package was checked at all (e.g. deps not installed).
 * @param {Record<string, Array<{ name: string, versions: string[] }>>} byLicense
 * @returns {{ ok: boolean, total: number, violations: string[], excepted: string[] }}
 */
export function checkLicenses(byLicense) {
  /** @type {string[]} */
  const violations = [];
  /** @type {string[]} */
  const excepted = [];
  let total = 0;
  for (const [license, packages] of Object.entries(byLicense)) {
    for (const pkg of packages) {
      total += 1;
      const label = `${pkg.name}@${pkg.versions.join(',')} (${license})`;
      const result = checkPackage(pkg.name, license);
      if (!result.ok) {
        violations.push(label);
      } else if (result.exception) {
        excepted.push(`${label} — ${result.exception.reason}`);
      }
    }
  }
  return { ok: total > 0 && violations.length === 0, total, violations, excepted };
}
