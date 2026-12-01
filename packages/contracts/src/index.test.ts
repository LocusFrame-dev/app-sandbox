import { describe, expectTypeOf, it } from 'vitest';
import type {
  ApiEndpoints,
  ErrorCode,
  ErrorResponse,
  HealthResponse,
  RequestOf,
  ResponseOf,
} from './index.js';

// This package is type-only, so its tests are compile-time checks run by
// `tsc` (pnpm typecheck); vitest just executes the no-op assertions.
describe('@app-template/contracts', () => {
  it('describes GET /health', () => {
    expectTypeOf<ResponseOf<'GET /health'>>().toEqualTypeOf<HealthResponse>();
    expectTypeOf<RequestOf<'GET /health'>>().toEqualTypeOf<void>();
    expectTypeOf<HealthResponse>().toEqualTypeOf<{ status: 'ok' }>();
  });

  it('describes the error body', () => {
    expectTypeOf<ErrorResponse['error']['code']>().toEqualTypeOf<ErrorCode>();
    expectTypeOf<'not_found'>().toExtend<ErrorCode>();
  });

  it('keys endpoints by "<METHOD> <path>"', () => {
    expectTypeOf<keyof ApiEndpoints>().toEqualTypeOf<'GET /health'>();
  });
});
