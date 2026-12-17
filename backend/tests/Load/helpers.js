import { Rate } from 'k6/metrics';

/**
 * Tracks 404 Not Found and 5xx Server Errors across all k6 load scenarios.
 * Level 2 Acceptance Criterion requires rate == 0 (0% 404/5xx).
 */
export const unexpected404Or5xxRate = new Rate('unexpected_404_or_5xx_rate');

export function recordServerOrNotFoundError(res) {
  const isError = res.status === 404 || res.status >= 500 || res.status === 0;
  unexpected404Or5xxRate.add(isError);
  return isError;
}

export function pseudoUuidV4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildJsonHeaders(token, extraHeaders = {}) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...extraHeaders,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}
