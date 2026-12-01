import { describe, expect, it } from 'vitest';
import { checkLicenses, checkPackage, isAllowedExpression } from './license-policy.mjs';

describe('isAllowedExpression', () => {
  it.each([
    ['MIT'],
    ['MIT OR GPL-3.0-only'],
    ['GPL-3.0-only OR MIT'],
    ['MIT AND Apache-2.0'],
    ['(MIT OR CC0-1.0)'],
    ['(MIT AND ISC) OR GPL-3.0-only'],
    ['GPL-3.0-only OR MIT AND ISC'],
    ['((MIT))'],
    // AND binds tighter than OR: MIT OR (ISC AND GPL-3.0-only).
    ['MIT OR ISC AND GPL-3.0-only'],
    // `+` on a valid identifier parses and is evaluated by the named license.
    ['GPL-2.0+ OR MIT'],
    ['Apache-2.0+'],
  ])('allows %s', (expr) => {
    expect(isAllowedExpression(expr)).toBe(true);
  });

  it.each([
    ['GPL-3.0-only'],
    ['(MIT OR ISC) AND GPL-3.0-only'],
    ['(MIT OR ISC OR BSD-3-Clause) AND GPL-3.0-only'],
    ['MIT AND GPL-3.0-only'],
    ['ISC AND GPL-3.0-only OR BSD-3-Clause AND GPL-2.0-only'],
    ['MIT AND (GPL-3.0-only OR GPL-2.0-only)'],
    ['Apache-2.0 WITH LLVM-exception'],
    ['MIT OR Apache-2.0 WITH LLVM-exception'],
    ['LicenseRef-Proprietary'],
    ['DocumentRef-x:LicenseRef-y'],
    [''],
    ['   '],
    ['UNKNOWN'],
    ['Unknown'],
    ['mit or gpl-3.0-only'],
    // Lower-case `or` is accepted, but `isc` must match the SPDX id `ISC` exactly.
    ['MIT or isc'],
    ['(MIT OR ISC'],
    ['MIT OR'],
    ['MIT ISC'],
    ['()'],
    // Invalid tokens reject the whole expression even when an OR branch is allowed.
    ['MIT OR LicenseRef-Proprietary'],
    ['MIT OR UNKNOWN'],
    ['MIT OR ???'],
    ['MIT OR DocumentRef-x:LicenseRef-y'],
    ['MIT OR NOASSERTION'],
    ['MIT OR (ISC'],
    ['MIT OR ISC)'],
    ['MIT OR with'],
    // Identifiers not on the SPDX license list are rejected by the parser.
    ['MIT OR Not-A-License'],
    ['MIT OR ---'],
    ['MIT OR NONE'],
    ['Not-A-License'],
    // Valid `+` identifier, but GPL is not allowed.
    ['GPL-2.0+'],
    ['GPL-2.0+ AND MIT'],
    ['GPL-2.0 +'],
    [undefined],
    [null],
  ])('rejects %s', (expr) => {
    expect(isAllowedExpression(expr)).toBe(false);
  });

  it('reads operators case-insensitively but identifiers exactly (intended)', () => {
    expect(isAllowedExpression('MIT or ISC')).toBe(true);
    expect(isAllowedExpression('mit or gpl-3.0-only')).toBe(false);
    // Only the identifier's case differs from the allowed `MIT or ISC`.
    expect(isAllowedExpression('MIT or isc')).toBe(false);
  });
});

describe('checkPackage exceptions', () => {
  it('allows lightningcss and its locked platform packages only under MPL-2.0', () => {
    expect(checkPackage('lightningcss', 'MPL-2.0')).toMatchObject({ ok: true });
    expect(checkPackage('lightningcss-win32-x64-msvc', 'MPL-2.0')).toMatchObject({ ok: true });
    expect(checkPackage('lightningcss-linux-x64-gnu', 'MPL-2.0')).toMatchObject({ ok: true });
    expect(checkPackage('lightningcss', 'GPL-3.0-only')).toEqual({ ok: false });
    expect(checkPackage('lightningcss', 'MPL-2.0 AND GPL-3.0-only')).toEqual({ ok: false });
  });

  it('rejects packages that are not on the exception list', () => {
    expect(checkPackage('lightningcss-plugin-example', 'MPL-2.0')).toEqual({ ok: false });
    expect(checkPackage('lightningcss-', 'MPL-2.0')).toEqual({ ok: false });
    expect(checkPackage('other-package', 'MPL-2.0')).toEqual({ ok: false });
  });

  it('allows spdx-exceptions only under CC-BY-3.0', () => {
    expect(checkPackage('spdx-exceptions', 'CC-BY-3.0')).toMatchObject({ ok: true });
    expect(checkPackage('other-package', 'CC-BY-3.0')).toEqual({ ok: false });
    expect(checkPackage('spdx-exceptions-extra', 'CC-BY-3.0')).toEqual({ ok: false });
    expect(checkPackage('spdx-exceptions', 'GPL-3.0-only')).toEqual({ ok: false });
    expect(checkPackage('spdx-exceptions', 'CC-BY-3.0 AND GPL-3.0-only')).toEqual({ ok: false });
  });

  it('does not put CC-BY-3.0 on the allowlist', () => {
    expect(isAllowedExpression('CC-BY-3.0')).toBe(false);
  });

  it('allows any package whose expression is allowed', () => {
    expect(checkPackage('anything', 'MIT')).toEqual({ ok: true });
  });
});

describe('checkLicenses', () => {
  it('fails when no package was checked', () => {
    expect(checkLicenses({})).toMatchObject({ ok: false, total: 0 });
    expect(checkLicenses({ MIT: [] })).toMatchObject({ ok: false, total: 0 });
  });

  it('passes when every package is allowed', () => {
    expect(
      checkLicenses({
        MIT: [{ name: 'a', versions: ['1.0.0'] }],
        'MPL-2.0': [{ name: 'lightningcss', versions: ['1.0.0'] }],
      }),
    ).toMatchObject({ ok: true, total: 2, violations: [] });
  });

  it('fails and lists packages that are not allowed', () => {
    const result = checkLicenses({
      MIT: [{ name: 'a', versions: ['1.0.0'] }],
      'GPL-3.0-only': [{ name: 'b', versions: ['2.0.0'] }],
    });
    expect(result.ok).toBe(false);
    expect(result.violations).toEqual(['b@2.0.0 (GPL-3.0-only)']);
  });
});
