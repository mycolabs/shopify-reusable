/**
 * Zod schemas for admin and plan-related validation
 */

import { z } from 'zod';

export const planCodeSchema = z.enum(['free', 'starter', 'growth', 'pro'], {
  errorMap: () => ({ message: 'Plan code must be free, starter, growth, or pro' }),
});

export const setTenantPlanSchema = z.object({
  planCode: planCodeSchema,
  reason: z.string().max(500).optional(),
});

export const suspendTenantSchema = z.object({
  reason: z.string().min(1).max(500),
});

export const tenantIdSchema = z.string().uuid('Tenant ID must be a valid UUID');

export const auditFilterSchema = z.object({
  tenantId: z.string().uuid().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  actionType: z.string().optional(),
  limit: z.number().int().positive().max(100).optional().default(50),
  offset: z.number().int().nonnegative().optional().default(0),
});

