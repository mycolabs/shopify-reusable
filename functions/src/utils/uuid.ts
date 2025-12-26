/**
 * UUID generation utility
 */

import { v4 as uuidv4 } from 'uuid';

export function generateId(): string {
  return uuidv4();
}

export function generateRequestId(): string {
  return `req_${Date.now()}_${uuidv4().substring(0, 8)}`;
}

