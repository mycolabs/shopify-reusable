/**
 * Payment Service - orchestrates payment operations
 * Handles payment sessions, webhooks, and refunds
 */

import {
  Payment,
  PaymentSession,
  PaymentProvider,
  PaymentStatus,
  OrderStatus,
  CreatePaymentSessionInput,
  InitiateRefundInput,
} from '../types';
import { AppwriteOrderRepository } from '../repositories/order.repository';
import { AppwritePaymentRepository } from '../repositories/payment.repository';
import { AppwritePaymentEventRepository } from '../repositories/payment-event.repository';
import { AppwriteWebhookLogRepository } from '../repositories/webhook-log.repository';
import { AppwritePaymentIntentRepository } from '../repositories/payment-intent.repository';
import { OrderEventService } from './order-event.service';
import { OrderStateMachine } from '../utils/state-machine';
import { getPaymentProvider } from '../providers/payment-provider.interface';
import { JobService } from './job.service';
import { AppwriteDeadLetterRepository } from '../repositories/dead-letter.repository';
import { TenantContext } from '../types';
import { ValidationError, NotFoundError, ForbiddenError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class PaymentService {
  private orderRepo: AppwriteOrderRepository;
  private paymentRepo: AppwritePaymentRepository;
  private paymentEventRepo: AppwritePaymentEventRepository;
  private webhookLogRepo: AppwriteWebhookLogRepository;
  private paymentIntentRepo: AppwritePaymentIntentRepository;
  private eventService: OrderEventService;
  private jobService: JobService;
  private deadLetterRepo: AppwriteDeadLetterRepository;
  private analyticsIngest: AnalyticsIngestService;
  private logger: Logger;

  constructor() {
    this.orderRepo = new AppwriteOrderRepository();
    this.paymentRepo = new AppwritePaymentRepository();
    this.paymentEventRepo = new AppwritePaymentEventRepository();
    this.webhookLogRepo = new AppwriteWebhookLogRepository();
    this.paymentIntentRepo = new AppwritePaymentIntentRepository();
    this.eventService = new OrderEventService();
    this.jobService = new JobService();
    this.deadLetterRepo = new AppwriteDeadLetterRepository();
    this.analyticsIngest = new AnalyticsIngestService();
    this.logger = new Logger();
  }

  /**
   * Create or attach payment session for order
   * 
   * Business rules:
   * - Order must exist and belong to tenant
   * - Customer can create session for their own order
   * - Staff can create session for any tenant order
   * - If payment already exists, return existing session
   */
  async createOrAttachPaymentSession(
    input: CreatePaymentSessionInput,
    context: TenantContext
  ): Promise<PaymentSession> {
    this.logger.info('Creating payment session', {
      tenantId: context.tenantId,
      orderId: input.orderId,
      provider: input.provider,
      userId: context.userId,
    });

    // Get order
    const order = await this.orderRepo.getById(context.tenantId, input.orderId);
    if (!order) {
      throw new NotFoundError(`Order ${input.orderId} not found`);
    }

    // Validate access: customer can only create session for their own order
    if (context.userId && order.userId !== context.userId && context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Cannot create payment session for order that does not belong to user');
    }

    // Check if payment already exists
    const existingPayment = await this.paymentRepo.getByOrderId(
      context.tenantId,
      input.orderId
    );

    if (existingPayment && existingPayment.provider === input.provider) {
      // Return existing payment session
      const provider = getPaymentProvider(input.provider);
      // Recreate session URL (in production, you might cache this)
      const session = await provider.createPaymentSession({
        orderId: input.orderId,
        amount: order.grandTotal,
        currency: order.currency,
        customer: {
          id: order.userId,
          email: '', // TODO: Get from user profile
          name: `${order.shippingAddress.firstName} ${order.shippingAddress.lastName}`,
          phone: order.shippingAddress.phone,
        },
        metadata: {
          orderNumber: order.orderNumber,
        },
      });

      return session;
    }

    // Create new payment session
    const provider = getPaymentProvider(input.provider);
    const session = await provider.createPaymentSession({
      orderId: input.orderId,
      amount: order.grandTotal,
      currency: order.currency,
      customer: {
        id: order.userId,
        email: '', // TODO: Get from user profile
        name: `${order.shippingAddress.firstName} ${order.shippingAddress.lastName}`,
        phone: order.shippingAddress.phone,
      },
      metadata: {
        orderNumber: order.orderNumber,
      },
    });

    // Create payment record
    await this.paymentRepo.create({
      tenantId: context.tenantId,
      orderId: input.orderId,
      provider: input.provider,
      providerPaymentId: '', // Will be updated when webhook arrives
      providerOrderId: session.providerOrderId,
      amount: order.grandTotal,
      currency: order.currency,
      status: 'created',
    });

    // Update payment intent
    const paymentIntent = await this.paymentIntentRepo.getByOrderId(
      context.tenantId,
      input.orderId
    );
    if (paymentIntent) {
      await this.paymentIntentRepo.updateStatus(
        context.tenantId,
        paymentIntent.$id,
        'pending'
      );
    }

    this.logger.info('Payment session created', {
      tenantId: context.tenantId,
      orderId: input.orderId,
      providerOrderId: session.providerOrderId,
    });

    return session;
  }

  /**
   * Handle webhook from payment provider
   * 
   * Flow:
   * 1. Verify signature
   * 2. Check idempotency (webhooks_log)
   * 3. Parse webhook event
   * 4. Append payment_event (always)
   * 5. Update payment record
   * 6. Update order payment status
   * 7. Update order status (if allowed by state machine)
   * 8. Log webhook processing
   */
  async handleWebhook(
    provider: PaymentProvider,
    headers: Record<string, string>,
    rawBody: string,
    tenantId: string
  ): Promise<void> {
    try {
      this.logger.info('Processing webhook', {
        tenantId,
        provider,
      });

      // Get provider instance
      const providerInstance = getPaymentProvider(provider);

      // Verify signature
      const signatureValid = providerInstance.verifyWebhookSignature(headers, rawBody);

    // Parse webhook event (even if signature invalid, for logging)
    let webhookEvent;
    try {
      webhookEvent = providerInstance.parseWebhookEvent(rawBody);
    } catch (error) {
      // Log invalid webhook
      await this.paymentEventRepo.create({
        tenantId,
        provider,
        providerEventId: `invalid_${Date.now()}`,
        orderId: null,
        paymentId: null,
        eventType: 'payment.failed',
        rawPayload: { error: error instanceof Error ? error.message : 'Unknown error' },
        signatureValid: false,
      });

      throw new ValidationError(`Failed to parse webhook: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    // If signature invalid, log and reject
    if (!signatureValid) {
      await this.paymentEventRepo.create({
        tenantId,
        provider,
        providerEventId: webhookEvent.providerEventId,
        orderId: null,
        paymentId: null,
        eventType: webhookEvent.eventType as any,
        rawPayload: JSON.parse(rawBody),
        signatureValid: false,
      });

      await this.webhookLogRepo.log({
        tenantId,
        provider,
        providerEventId: webhookEvent.providerEventId,
        status: 'failed',
        error: 'Invalid signature',
      });

      throw new ValidationError('Invalid webhook signature');
    }

    // Idempotency check: Check if webhook already processed
    const existingLog = await this.webhookLogRepo.isProcessed(
      tenantId,
      provider,
      webhookEvent.providerEventId
    );

    if (existingLog && existingLog.status === 'processed') {
      // Already processed, return success (idempotent)
      this.logger.info('Webhook already processed', {
        tenantId,
        provider,
        providerEventId: webhookEvent.providerEventId,
      });
      return;
    }

    // Find order by provider order ID
    let order = null;
    if (webhookEvent.providerOrderId) {
      // Find payment by provider order ID
      const paymentByOrderId = await this.paymentRepo.getByProviderOrderId(
        tenantId,
        provider,
        webhookEvent.providerOrderId
      );

      if (paymentByOrderId) {
        order = await this.orderRepo.getById(tenantId, paymentByOrderId.orderId);
      }
    }

    // If order not found, log event but don't fail (order might be created later)
    if (!order && webhookEvent.providerOrderId) {
      await this.paymentEventRepo.create({
        tenantId,
        provider,
        providerEventId: webhookEvent.providerEventId,
        orderId: null,
        paymentId: null,
        eventType: webhookEvent.eventType as any,
        rawPayload: JSON.parse(rawBody),
        signatureValid: true,
      });

      await this.webhookLogRepo.log({
        tenantId,
        provider,
        providerEventId: webhookEvent.providerEventId,
        status: 'failed',
        error: 'Order not found',
      });

      return; // Don't throw - webhook might arrive before order is fully created
    }

    // Get or create payment record
    let payment = await this.paymentRepo.getByProviderPaymentId(
      tenantId,
      provider,
      webhookEvent.providerPaymentId
    );

    if (!payment && order) {
      // Create payment record if doesn't exist
      payment = await this.paymentRepo.create({
        tenantId,
        orderId: order.$id,
        provider,
        providerPaymentId: webhookEvent.providerPaymentId,
        providerOrderId: webhookEvent.providerOrderId,
        amount: webhookEvent.amount,
        currency: webhookEvent.currency,
        status: webhookEvent.status,
      });
    } else if (payment) {
      // Update payment status
      await this.paymentRepo.updateStatus(
        tenantId,
        payment.$id,
        webhookEvent.status
      );
    }

    // Append payment event (always, even if duplicate)
    await this.paymentEventRepo.create({
      tenantId,
      provider,
      providerEventId: webhookEvent.providerEventId,
      orderId: order?.$id || null,
      paymentId: payment?.$id || null,
      eventType: webhookEvent.eventType as any,
      rawPayload: JSON.parse(rawBody),
      signatureValid: true,
    });

    // Update order payment status and order status
    if (order) {
      await this.updateOrderPaymentStatus(order.$id, webhookEvent.status, tenantId);
    }

    // Log webhook as processed
    await this.webhookLogRepo.log({
      tenantId,
      provider,
      providerEventId: webhookEvent.providerEventId,
      status: 'processed',
      error: null,
    });

      // Record analytics events (non-blocking)
      if (order && webhookEvent.status === 'captured') {
        this.analyticsIngest.recordEvent({
          eventType: 'order.paid',
          tenantId,
          entityType: 'order',
          entityId: order.$id,
          meta: {
            amount: webhookEvent.amount,
            currency: webhookEvent.currency,
            provider,
          },
        }).catch((error) => {
          // Don't fail webhook if analytics fails
          this.logger.warn('Failed to record analytics event', {
            error: error instanceof Error ? error.message : 'Unknown error',
            orderId: order.$id,
          });
        });
      }

      this.logger.info('Webhook processed successfully', {
        tenantId,
        provider,
        providerEventId: webhookEvent.providerEventId,
        orderId: order?.$id,
      });
    } catch (error) {
      // If webhook processing fails, enqueue retry job
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      this.logger.error('Webhook processing failed, enqueuing retry', {
        tenantId,
        provider,
        error: errorMessage,
      });

      // Try to parse webhook event for idempotency check
      try {
        const providerInstance = getPaymentProvider(provider);
        const webhookEvent = providerInstance.parseWebhookEvent(rawBody);
        
        // Log webhook as failed
        await this.webhookLogRepo.log({
          tenantId,
          provider,
          providerEventId: webhookEvent.providerEventId,
          status: 'failed',
          error: errorMessage,
        });

        // Check if already processed (idempotency)
        const existingLog = await this.webhookLogRepo.isProcessed(
          tenantId,
          provider,
          webhookEvent.providerEventId
        );

        // Only enqueue retry if not already processed
        if (!existingLog || existingLog.status !== 'processed') {
          await this.jobService.enqueueJob({
            jobType: 'retry_failed_webhook',
            payload: {
              provider,
              headers,
              rawBody,
              tenantId,
            },
            tenantId,
            maxAttempts: 3,
            delaySeconds: 60, // Retry after 1 minute
          });
        }
      } catch (retryError) {
        // If retry job enqueue fails, move to dead letter
        this.logger.error('Failed to enqueue webhook retry, moving to dead letter', {
          tenantId,
          provider,
          error: retryError instanceof Error ? retryError.message : 'Unknown error',
        });

        await this.deadLetterRepo.create({
          tenantId,
          source: 'webhook',
          sourceId: `failed_${Date.now()}`,
          payload: {
            provider,
            headers,
            rawBody,
            tenantId,
          },
          error: errorMessage,
        });
      }

      // Re-throw error
      throw error;
    }
  }

  /**
   * Update order payment status and order status
   * 
   * Business rules:
   * - Maps payment status to order payment status
   * - Updates order status if allowed by state machine
   */
  private async updateOrderPaymentStatus(
    orderId: string,
    paymentStatus: PaymentStatus,
    tenantId: string
  ): Promise<void> {
    const order = await this.orderRepo.getById(tenantId, orderId);
    if (!order) {
      return;
    }

    // Map payment status to order payment status
    const orderPaymentStatusMap: Record<PaymentStatus, string> = {
      created: 'pending',
      authorized: 'pending',
      captured: 'paid',
      failed: 'failed',
      refunded: 'refunded',
    };

    const newPaymentStatus = orderPaymentStatusMap[paymentStatus] || 'pending';

    // Update order payment status
    await this.orderRepo.updatePaymentStatus(tenantId, orderId, newPaymentStatus);

    // Update order status if payment succeeded
    if (paymentStatus === 'captured' && order.status === 'pending_payment') {
      // Check if transition is allowed
      if (OrderStateMachine.canTransition(order.status, 'paid', 'system')) {
        await this.orderRepo.updateStatus(tenantId, orderId, 'paid');

        // Log order event
        await this.eventService.appendEvent({
          tenantId,
          orderId,
          eventType: 'payment_status_changed',
          fromStatus: order.status,
          toStatus: 'paid',
          actorId: 'system',
          meta: {
            paymentStatus: newPaymentStatus,
          },
        });
      }
    }

    // Update payment intent status
    const paymentIntent = await this.paymentIntentRepo.getByOrderId(tenantId, orderId);
    if (paymentIntent) {
      const intentStatusMap: Record<PaymentStatus, string> = {
        created: 'pending',
        authorized: 'pending',
        captured: 'succeeded',
        failed: 'failed',
        refunded: 'refunded',
      };

      await this.paymentIntentRepo.updateStatus(
        tenantId,
        paymentIntent.$id,
        intentStatusMap[paymentStatus] as any
      );
    }
  }

  /**
   * Initiate refund
   * 
   * Business rules:
   * - Only staff can initiate refunds
   * - Order must be paid
   * - Refund amount cannot exceed order total
   */
  async initiateRefund(
    input: InitiateRefundInput,
    context: TenantContext
  ): Promise<{ refundId: string; status: string }> {
    this.logger.info('Initiating refund', {
      tenantId: context.tenantId,
      orderId: input.orderId,
      userId: context.userId,
    });

    // Validate role (staff only)
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only staff can initiate refunds');
    }

    // Get order
    const order = await this.orderRepo.getById(context.tenantId, input.orderId);
    if (!order) {
      throw new NotFoundError(`Order ${input.orderId} not found`);
    }

    // Get payment
    const payment = await this.paymentRepo.getByOrderId(
      context.tenantId,
      input.orderId
    );
    if (!payment) {
      throw new NotFoundError(`Payment not found for order ${input.orderId}`);
    }

    // Validate payment status
    if (payment.status !== 'captured') {
      throw new ValidationError(`Cannot refund payment with status ${payment.status}`);
    }

    // Determine refund amount
    const refundAmount = input.amount || order.grandTotal;
    if (refundAmount > order.grandTotal) {
      throw new ValidationError(`Refund amount cannot exceed order total`);
    }

    // Initiate refund with provider
    const provider = getPaymentProvider(payment.provider);
    const refundResult = await provider.initiateRefund({
      providerPaymentId: payment.providerPaymentId,
      amount: refundAmount,
      reason: 'Customer request',
    });

    // Update payment status
    if (refundResult.status === 'succeeded') {
      await this.paymentRepo.updateStatus(
        context.tenantId,
        payment.$id,
        'refunded'
      );

      // Update order payment status
      await this.orderRepo.updatePaymentStatus(
        context.tenantId,
        input.orderId,
        'refunded'
      );

      // Update order status if full refund
      if (refundAmount >= order.grandTotal) {
        if (OrderStateMachine.canTransition(order.status, 'refunded', 'staff')) {
          await this.orderRepo.updateStatus(context.tenantId, input.orderId, 'refunded');
        }
      }
    }

    // Record analytics event (non-blocking)
    if (refundResult.status === 'succeeded') {
      this.analyticsIngest.recordEvent({
        eventType: 'order.refunded',
        tenantId: context.tenantId,
        entityType: 'order',
        entityId: input.orderId,
        meta: {
          refundId: refundResult.refundId,
          amount: refundAmount,
        },
      }).catch((error) => {
        // Don't fail refund if analytics fails
        this.logger.warn('Failed to record analytics event', {
          error: error instanceof Error ? error.message : 'Unknown error',
          orderId: input.orderId,
        });
      });
    }

    this.logger.info('Refund initiated', {
      tenantId: context.tenantId,
      orderId: input.orderId,
      refundId: refundResult.refundId,
    });

    return {
      refundId: refundResult.refundId,
      status: refundResult.status,
    };
  }
}

