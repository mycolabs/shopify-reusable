/**
 * Exponential backoff utility for retries
 */

/**
 * Calculate next retry delay using exponential backoff
 * 
 * @param attemptNumber - Current attempt number (1-indexed)
 * @param baseDelaySeconds - Base delay in seconds (default: 60)
 * @param maxDelaySeconds - Maximum delay in seconds (default: 3600)
 * @returns Next retry delay in seconds
 */
export function calculateBackoffDelay(
  attemptNumber: number,
  baseDelaySeconds: number = 60,
  maxDelaySeconds: number = 3600
): number {
  // Exponential backoff: baseDelay * 2^(attemptNumber - 1)
  const delay = baseDelaySeconds * Math.pow(2, attemptNumber - 1);
  
  // Cap at max delay
  return Math.min(delay, maxDelaySeconds);
}

/**
 * Calculate next run time with exponential backoff
 * 
 * @param attemptNumber - Current attempt number (1-indexed)
 * @param baseDelaySeconds - Base delay in seconds (default: 60)
 * @returns ISO 8601 timestamp for next run
 */
export function calculateNextRunTime(
  attemptNumber: number,
  baseDelaySeconds: number = 60
): string {
  const delaySeconds = calculateBackoffDelay(attemptNumber, baseDelaySeconds);
  const nextRun = new Date(Date.now() + delaySeconds * 1000);
  return nextRun.toISOString();
}

