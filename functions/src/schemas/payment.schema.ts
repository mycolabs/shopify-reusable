/**
 * Zod schemas for payment-related validation
 */

import { z } from 'zod';

export const paymentProviderSchema = z.enum(['razorpay', 'stripe', 'cashfree'], {
  errorMap: () => ({ message: 'Provider must be razorpay, stripe, or cashfree' }),
});

export const createPaymentSessionSchema = z.object({
  orderId: z.string().uuid('Order ID must be a valid UUID'),
  provider: paymentProviderSchema,
});

export const initiateRefundSchema = z.object({
  orderId: z.string().uuid('Order ID must be a valid UUID'),
  amount: z.number().positive('Refund amount must be positive').optional(),
});

export const orderIdSchema = z.string().uuid('Order ID must be a valid UUID');

