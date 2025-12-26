/**
 * Rate limit window key generation
 */

export function getWindowKey(windowSeconds: number = 60): string {
  const now = new Date();
  const windowMs = windowSeconds * 1000;
  const windowStart = Math.floor(now.getTime() / windowMs) * windowMs;
  return new Date(windowStart).toISOString();
}

export function getDateKey(): string {
  const now = new Date();
  return now.toISOString().split('T')[0]; // YYYY-MM-DD
}

export function getResetAt(windowSeconds: number = 60): string {
  const now = new Date();
  const windowMs = windowSeconds * 1000;
  const nextWindow = Math.ceil(now.getTime() / windowMs) * windowMs;
  return new Date(nextWindow).toISOString();
}

