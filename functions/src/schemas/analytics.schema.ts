/**
 * Zod schemas for analytics validation
 */

import { z } from 'zod';

export const analyticsEventTypeSchema = z.enum([
  'order.paid',
  'order.refunded',
  'order.created',
  'product.viewed',
  'product.add_to_cart',
  'product.purchased',
  'customer.created',
  'cart.abandoned',
]);

export const recordEventSchema = z.object({
  eventType: analyticsEventTypeSchema,
  tenantId: z.string().uuid().optional().nullable(),
  entityType: z.string(),
  entityId: z.string().uuid().optional().nullable(),
  meta: z.record(z.unknown()),
});

export const dateRangeSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD'),
}).refine((data) => {
  return new Date(data.startDate) <= new Date(data.endDate);
}, {
  message: 'Start date must be before or equal to end date',
});

export const analyticsQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: z.number().int().positive().max(100).optional().default(10),
});

