/// <reference types="node" />
// @vitest-environment node
// Unit-level layout checks for "no horizontal scroll at 390px and 1280px".
// Real viewport checks are T4 (E2E); here we lock the CSS rules that make it hold.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Read from disk: Vitest does not process CSS (even `?raw`) by default.
const read = (relative: string) =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');
const css = read('./styles.css');
const indexHtml = read('../index.html');

/** `selector { body }` blocks, comments removed. */
function rules(source: string): Array<{ selector: string; body: string }> {
  const stripped = source.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: (m[1] ?? '').trim().replace(/\s+/g, ' '),
    body: m[2] ?? '',
  }));
}

function bodyOf(selector: string): string {
  const rule = rules(css).find((r) => r.selector === selector);
  if (!rule) throw new Error(`no rule for ${selector}`);
  return rule.body;
}

describe('styles.css layout rules', () => {
  it('uses border-box sizing everywhere', () => {
    expect(bodyOf('*, *::before, *::after')).toMatch(/box-sizing:\s*border-box/);
  });

  it('breaks long words so text cannot widen the page', () => {
    expect(bodyOf('body')).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it('keeps media within the container', () => {
    expect(bodyOf('img, svg, video, canvas')).toMatch(/max-width:\s*100%/);
  });

  it('uses a fluid container (max-width, not a fixed width)', () => {
    const body = bodyOf('.container');
    expect(body).toMatch(/width:\s*100%/);
    expect(body).toMatch(/max-width:\s*[\d.]+rem/);
  });

  it('lets the navigation wrap on narrow screens', () => {
    expect(bodyOf('.nav')).toMatch(/flex-wrap:\s*wrap/);
    expect(bodyOf('.nav-links')).toMatch(/flex-wrap:\s*wrap/);
  });

  it('has no fixed widths wider than the 390px viewport and no 100vw', () => {
    for (const { selector, body } of rules(css)) {
      expect(body, selector).not.toMatch(/100vw/);
      for (const m of body.matchAll(/(?:^|[;\s])(?:min-)?width:\s*([\d.]+)(px|rem|em)/g)) {
        const px = Number(m[1]) * (m[2] === 'px' ? 1 : 16);
        expect(px, `${selector}: ${m[0].trim()}`).toBeLessThanOrEqual(390);
      }
    }
  });

  it('does not hide horizontal overflow on the page (overflow must not exist)', () => {
    expect(bodyOf('html')).not.toMatch(/overflow/);
    expect(bodyOf('body')).not.toMatch(/overflow(-x)?:/);
  });
});

describe('index.html', () => {
  it('has a responsive viewport meta tag', () => {
    expect(indexHtml).toMatch(
      /<meta name="viewport" content="width=device-width, initial-scale=1"/,
    );
  });

  it('mounts the app from src/main.tsx', () => {
    expect(indexHtml).toContain('<div id="root"></div>');
    expect(indexHtml).toContain('src="/src/main.tsx"');
  });
});
