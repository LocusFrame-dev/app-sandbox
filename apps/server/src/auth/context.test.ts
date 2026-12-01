import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { getRequestUser } from './context.js';

describe('request user context', () => {
  it('returns the anonymous user for any request (no real auth yet)', () => {
    const req = { headers: { authorization: 'Bearer anything' } } as unknown as IncomingMessage;
    const user = getRequestUser(req);
    expect(user).toEqual({ kind: 'anonymous', id: null });
    expect(Object.isFrozen(user)).toBe(true);
  });
});
