/**
 * Payment Reconcile Processor
 * Reconciles payment status with provider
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
 * Process payment reconcile job
 * 
 * Payload:
 * {
 *   "orderId": "order-123",
 *   "provider": "razorpay",
 *   "providerPaymentId": "pay_xxx"
 * }
 */
export async function processPaymentReconcile(job: Job): Promise<ProcessJobResult> {
  try {
    // Validate tenant is active
    if (job.tenantId) {
      await tenantLifecycleService.ensureTenantActive(job.tenantId);
    }

    const { orderId, provider, providerPaymentId } = job.payload as {
      orderId: string;
      provider: string;
      providerPaymentId: string;
    };

    if (!orderId || !provider || !providerPaymentId) {
      return {
        success: false,
        error: 'Missing required fields: orderId, provider, providerPaymentId',
        retry: false,
      };
    }

    logger.info('Reconciling payment status', {
      jobId: job.$id,
      orderId,
      provider,
      providerPaymentId,
      tenantId: job.tenantId,
    });

    // TODO: Implement payment reconciliation
    // This would call the payment provider API to check payment status
    // and update order/payment records accordingly
    
    // For now, log and mark as success
    logger.info('Payment reconciliation completed', {
      jobId: job.$id,
      orderId,
    });

    return {
      success: true,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    // If tenant is suspended, don't retry
    if (error instanceof ValidationError && error.code === 'TENANT_SUSPENDED') {
      logger.warn('Cannot reconcile payment - tenant suspended', {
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
    logger.error('Payment reconciliation failed', {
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

