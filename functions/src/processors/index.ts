/**
 * Job Processors Registry
 * Registers all job processors with the JobService
 */

import { JobService } from '../services/job.service';
import { processInventoryRelease } from './inventory-release.processor';
import { processWebhookRetry } from './webhook-retry.processor';
import { processPaymentReconcile } from './payment-reconcile.processor';
import { processAnalyticsAggregation } from './analytics-aggregation.processor';

/**
 * Register all job processors
 */
export function registerJobProcessors(jobService: JobService): void {
  jobService.registerProcessor('release_inventory_on_order_cancel', processInventoryRelease);
  jobService.registerProcessor('retry_failed_webhook', processWebhookRetry);
  jobService.registerProcessor('reconcile_payment_status', processPaymentReconcile);
  jobService.registerProcessor('aggregate_analytics', processAnalyticsAggregation);
  
  // TODO: Register other processors
  // jobService.registerProcessor('expire_abandoned_cart', processExpireAbandonedCart);
  // jobService.registerProcessor('cleanup_old_rate_limits', processCleanupOldRateLimits);
}

