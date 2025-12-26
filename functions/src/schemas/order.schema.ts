/**
 * Zod schemas for order-related validation
 */

import { z } from 'zod';

export const addressSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  addressLine1: z.string().min(1).max(200),
  addressLine2: z.string().max(200).optional(),
  city: z.string().min(1).max(100),
  state: z.string().min(1).max(100),
  postalCode: z.string().min(1).max(20),
  country: z.string().length(2, 'Country must be ISO 2-letter code'),
  phone: z.string().max(20).optional(),
});

export const checkoutSchema = z.object({
  cartId: z.string().uuid('Cart ID must be a valid UUID'),
  idempotencyKey: z.string().min(1).max(100),
  shippingAddress: addressSchema,
  billingAddress: addressSchema,
  shippingFee: z.number().nonnegative().optional(),
  tax: z.number().nonnegative().optional(),
  discountTotal: z.number().nonnegative().optional(),
});

export const orderStatusSchema = z.enum([
  'created',
  'pending_payment',
  'paid',
  'confirmed',
  'fulfilled',
  'cancelled',
  'refund_pending',
  'refunded',
]);

export const updateOrderStatusSchema = z.object({
  status: orderStatusSchema,
  reason: z.string().max(500).optional(),
});

export const orderIdSchema = z.string().uuid('Order ID must be a valid UUID');
export const orderNumberSchema = z.string().min(1).max(50);

