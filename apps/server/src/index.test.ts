import { describe, expect, it } from 'vitest';
import { APP_NAME } from './index.js';

describe('@app-template/server', () => {
  it('exposes its app name', () => {
    expect(APP_NAME).toBe('app-template-server');
  });
});
