/**
 * Zod schemas for tenant-related validation
 */

import { z } from 'zod';

export const tenantSlugSchema = z
  .string()
  .min(3)
  .max(50)
  .regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens')
  .refine((val) => !val.startsWith('-') && !val.endsWith('-'), {
    message: 'Slug cannot start or end with a hyphen',
  });

export const createTenantSchema = z.object({
  name: z.string().min(1).max(100),
  slug: tenantSlugSchema,
  ownerUserId: z.string().uuid('Owner user ID must be a valid UUID'),
});

export const addMemberSchema = z.object({
  tenantId: z.string().uuid('Tenant ID must be a valid UUID'),
  userId: z.string().uuid('User ID must be a valid UUID'),
  role: z.enum(['owner', 'staff'], {
    errorMap: () => ({ message: 'Role must be either "owner" or "staff"' }),
  }),
});

export const tenantIdSchema = z.string().uuid('Tenant ID must be a valid UUID');

export const tenantSlugParamSchema = z.object({
  slug: tenantSlugSchema,
});

