/**
 * Payment Provider Interface
 * Abstract interface for payment providers (Razorpay, Stripe, Cashfree)
 */

import { PaymentProvider, PaymentSession, PaymentStatus } from '../types';

export interface PaymentSessionInput {
  orderId: string;
  amount: number;
  currency: string;
  customer: {
    id: string;
    email: string;
    name: string;
    phone?: string;
  };
  metadata?: Record<string, unknown>;
}

export interface WebhookEvent {
  providerEventId: string;
  eventType: string;
  providerPaymentId: string;
  providerOrderId: string;
  status: PaymentStatus;
  amount: number;
  currency: string;
  metadata?: Record<string, unknown>;
}

export interface RefundInput {
  providerPaymentId: string;
  amount: number;
  reason?: string;
}

export interface RefundResult {
  refundId: string;
  status: 'succeeded' | 'failed';
  amount: number;
  metadata?: Record<string, unknown>;
}

export interface IPaymentProvider {
  /**
   * Create a payment session for an order
   * Returns payment URL and provider order ID
   */
  createPaymentSession(input: PaymentSessionInput): Promise<PaymentSession>;

  /**
   * Verify webhook signature
   * Returns true if signature is valid, false otherwise
   */
  verifyWebhookSignature(headers: Record<string, string>, rawBody: string): boolean;

  /**
   * Parse webhook event from raw body
   * Extracts event details from provider-specific payload
   */
  parseWebhookEvent(rawBody: string): WebhookEvent;

  /**
   * Initiate a refund
   * Returns refund details
   */
  initiateRefund(input: RefundInput): Promise<RefundResult>;
}

/**
 * Get payment provider instance
 */
export function getPaymentProvider(provider: PaymentProvider): IPaymentProvider {
  switch (provider) {
    case 'razorpay':
      // Import Razorpay provider
      const { RazorpayProvider } = require('./razorpay.provider');
      return new RazorpayProvider();
    case 'stripe':
      // TODO: Implement Stripe provider
      const { StripeProvider } = require('./stripe.provider');
      return new StripeProvider();
    case 'cashfree':
      // TODO: Implement Cashfree provider
      const { CashfreeProvider } = require('./cashfree.provider');
      return new CashfreeProvider();
    default:
      throw new Error(`Unknown payment provider: ${provider}`);
  }
}

