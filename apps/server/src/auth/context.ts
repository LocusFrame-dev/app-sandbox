import type { IncomingMessage } from 'node:http';

// Request user context. Placeholder: no real authentication yet (D-007), so
// every request is anonymous. An app replaces `getRequestUser` once it picks
// its auth method; route handlers only see `RequestUser`.

export interface AnonymousUser {
  kind: 'anonymous';
  id: null;
}

export type RequestUser = AnonymousUser;

const ANONYMOUS: AnonymousUser = Object.freeze({ kind: 'anonymous', id: null });

export type ResolveUser = (req: IncomingMessage) => RequestUser;

export const getRequestUser: ResolveUser = () => ANONYMOUS;
