/**
 * Zod schemas for job and system operations validation
 */

import { z } from 'zod';

export const jobTypeSchema = z.enum([
  'release_inventory_on_order_cancel',
  'retry_failed_webhook',
  'reconcile_payment_status',
  'expire_abandoned_cart',
  'sync_usage_counters',
  'cleanup_old_rate_limits',
]);

export const enqueueJobSchema = z.object({
  jobType: jobTypeSchema,
  payload: z.record(z.unknown()),
  tenantId: z.string().uuid().nullable().optional(),
  maxAttempts: z.number().int().positive().max(10).optional().default(3),
  delaySeconds: z.number().int().nonnegative().max(3600).optional().default(0),
});

export const retryJobSchema = z.object({
  jobId: z.string().uuid(),
});

export const replayDeadLetterSchema = z.object({
  deadLetterId: z.string().uuid(),
});

