/**
 * Razorpay Payment Provider Implementation
 */

import { IPaymentProvider, PaymentSessionInput, WebhookEvent, RefundInput, RefundResult } from './payment-provider.interface';
import { PaymentSession } from '../types';
import crypto from 'crypto';

export class RazorpayProvider implements IPaymentProvider {
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor() {
    this.keyId = process.env.RAZORPAY_KEY_ID || '';
    this.keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    this.webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';

    if (!this.keyId || !this.keySecret) {
      throw new Error('Razorpay credentials not configured');
    }
  }

  /**
   * Create Razorpay payment session
   * 
   * Note: This is a stub implementation. In production, you would:
   * 1. Call Razorpay API to create order
   * 2. Return payment URL and order ID
   */
  async createPaymentSession(input: PaymentSessionInput): Promise<PaymentSession> {
    // In production, make actual Razorpay API call:
    // const razorpay = new Razorpay({ key_id: this.keyId, key_secret: this.keySecret });
    // const order = await razorpay.orders.create({
    //   amount: input.amount * 100, // Razorpay expects amount in paise
    //   currency: input.currency,
    //   receipt: input.orderId,
    //   notes: input.metadata,
    // });

    // For now, return stub data
    const providerOrderId = `order_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const paymentUrl = `https://checkout.razorpay.com/v1/checkout.js?key=${this.keyId}&order_id=${providerOrderId}`;

    return {
      providerOrderId,
      paymentUrl,
      meta: {
        keyId: this.keyId,
        amount: input.amount,
        currency: input.currency,
      },
    };
  }

  /**
   * Verify Razorpay webhook signature
   * 
   * Razorpay signs webhooks with HMAC SHA256
   * Signature is in X-Razorpay-Signature header
   */
  verifyWebhookSignature(headers: Record<string, string>, rawBody: string): boolean {
    const signature = headers['x-razorpay-signature'] || headers['X-Razorpay-Signature'];
    
    if (!signature) {
      return false;
    }

    if (!this.webhookSecret) {
      // If webhook secret not configured, log warning but allow (for development)
      console.warn('Razorpay webhook secret not configured - signature verification skipped');
      return true; // In production, return false
    }

    // Razorpay uses HMAC SHA256
    const expectedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');

    // Use constant-time comparison to prevent timing attacks
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  /**
   * Parse Razorpay webhook event
   * 
   * Razorpay webhook payload structure:
   * {
   *   "event": "payment.captured",
   *   "payload": {
   *     "payment": {
   *       "entity": {
   *         "id": "pay_xxx",
   *         "order_id": "order_xxx",
   *         "status": "captured",
   *         "amount": 50000,
   *         "currency": "INR",
   *         ...
   *       }
   *     }
   *   }
   * }
   */
  parseWebhookEvent(rawBody: string): WebhookEvent {
    try {
      const payload = JSON.parse(rawBody);
      const event = payload.event || '';
      const paymentEntity = payload.payload?.payment?.entity || {};

      // Map Razorpay status to our PaymentStatus
      const statusMap: Record<string, PaymentStatus> = {
        created: 'created',
        authorized: 'authorized',
        captured: 'captured',
        failed: 'failed',
        refunded: 'refunded',
      };

      const status = statusMap[paymentEntity.status] || 'failed';

      return {
        providerEventId: payload.id || `evt_${Date.now()}`,
        eventType: event,
        providerPaymentId: paymentEntity.id || '',
        providerOrderId: paymentEntity.order_id || '',
        status,
        amount: paymentEntity.amount ? paymentEntity.amount / 100 : 0, // Razorpay uses paise
        currency: paymentEntity.currency || 'INR',
        metadata: {
          razorpayEvent: event,
          paymentEntity,
        },
      };
    } catch (error) {
      throw new Error(`Failed to parse Razorpay webhook: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Initiate Razorpay refund
   * 
   * Note: This is a stub implementation
   */
  async initiateRefund(input: RefundInput): Promise<RefundResult> {
    // In production, make actual Razorpay API call:
    // const razorpay = new Razorpay({ key_id: this.keyId, key_secret: this.keySecret });
    // const refund = await razorpay.payments.refund(input.providerPaymentId, {
    //   amount: input.amount * 100, // Razorpay expects amount in paise
    //   notes: { reason: input.reason },
    // });

    // For now, return stub data
    return {
      refundId: `rfnd_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      status: 'succeeded',
      amount: input.amount,
      metadata: {
        providerPaymentId: input.providerPaymentId,
        reason: input.reason,
      },
    };
  }
}

