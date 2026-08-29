/**
 * Structured fetch errors. The UI maps each code to a human message and, where
 * it makes sense, offers the "paste content instead" fallback.
 */

export type FetchErrorCode =
  | 'invalid_url'
  | 'timeout'
  | 'rate_limited'
  | 'proxy_error'
  | 'empty_response'
  | 'truncated'
  | 'not_fiverr'
  | 'unknown';

export class FetchError extends Error {
  readonly code: FetchErrorCode;
  readonly retryable: boolean;

  constructor(code: FetchErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'FetchError';
    this.code = code;
    this.retryable = retryable;
  }
}

/** True when the error means "the proxy could not give us the page" — the UI
 *  should then offer the paste fallback. */
export function shouldOfferPasteFallback(code: FetchErrorCode): boolean {
  return code !== 'invalid_url' && code !== 'not_fiverr';
}

export function errorToCode(error: unknown): FetchErrorCode {
  if (error instanceof FetchError) return error.code;
  return 'unknown';
}
