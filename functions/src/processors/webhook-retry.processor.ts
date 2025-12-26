/**
 * Webhook Retry Processor
 * Retries failed webhook processing
 * 
 * IMPORTANT: Must be idempotent - safe to retry
 */

import { Job, ProcessJobResult } from '../types';
import { PaymentService } from '../services/payment.service';
import { TenantLifecycleService } from '../services/tenant-lifecycle.service';
import { Logger } from '../utils/logger';
import { ValidationError } from '../utils/errors';

const paymentService = new PaymentService();
const tenantLifecycleService = new TenantLifecycleService();
const logger = new Logger();

/**
 * Process webhook retry job
 * 
 * Payload:
 * {
 *   "provider": "razorpay",
 *   "headers": {...},
 *   "rawBody": "...",
 *   "tenantId": "tenant-123"
 * }
 */
export async function processWebhookRetry(job: Job): Promise<ProcessJobResult> {
  try {
    // Validate tenant is active
    if (job.tenantId) {
      await tenantLifecycleService.ensureTenantActive(job.tenantId);
    }

    const { provider, headers, rawBody, tenantId } = job.payload as {
      provider: string;
      headers: Record<string, string>;
      rawBody: string;
      tenantId: string;
    };

    if (!provider || !headers || !rawBody || !tenantId) {
      return {
        success: false,
        error: 'Missing required fields: provider, headers, rawBody, tenantId',
        retry: false,
      };
    }

    logger.info('Retrying webhook processing', {
      jobId: job.$id,
      provider,
      tenantId,
    });

    // Process webhook (idempotent - checks idempotency internally)
    await paymentService.handleWebhook(
      provider as any,
      headers,
      rawBody,
      tenantId
    );

    logger.info('Webhook retry successful', {
      jobId: job.$id,
      provider,
    });

    return {
      success: true,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    // If tenant is suspended, don't retry
    if (error instanceof ValidationError && error.code === 'TENANT_SUSPENDED') {
      logger.warn('Cannot retry webhook - tenant suspended', {
        jobId: job.$id,
        tenantId: job.tenantId,
      });

      return {
        success: false,
        error: errorMessage,
        retry: false,
      };
    }

    // Retry on other errors
    logger.error('Webhook retry failed', {
      jobId: job.$id,
      error: errorMessage,
    });

    return {
      success: false,
      error: errorMessage,
      retry: true,
    };
  }
}

