// Shared API request/response/error types for the web app and the server.
// Type-only package: export types only (no runtime values). Consumers must use
// `import type`, so nothing from here exists at runtime.

/** Response body of `GET /health`. */
export interface HealthResponse {
  status: 'ok';
}

/** Machine-readable error codes returned in {@link ErrorResponse}. */
export type ErrorCode = 'not_found' | 'method_not_allowed' | 'internal_error';

/** Body of every non-2xx JSON response. */
export interface ErrorResponse {
  error: {
    code: ErrorCode;
    message: string;
  };
}

/** Request/response pair of one API endpoint. `void` means "no body". */
export interface Endpoint<Req, Res> {
  request: Req;
  response: Res;
}

/** All API endpoints, keyed by `"<METHOD> <path>"`. */
export interface ApiEndpoints {
  'GET /health': Endpoint<void, HealthResponse>;
}

export type EndpointKey = keyof ApiEndpoints;
export type RequestOf<K extends EndpointKey> = ApiEndpoints[K]['request'];
export type ResponseOf<K extends EndpointKey> = ApiEndpoints[K]['response'];
