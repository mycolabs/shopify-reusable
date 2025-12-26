/**
 * Correlation ID and Request ID utilities
 */

import { generateRequestId } from './uuid';

export function getCorrelationId(req: any): string {
  return req.headers['x-correlation-id'] || req.headers['X-Correlation-Id'] || generateRequestId();
}

export function getRequestId(req: any): string {
  return req.headers['x-request-id'] || req.headers['X-Request-Id'] || generateRequestId();
}

