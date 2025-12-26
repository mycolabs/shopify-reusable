/**
 * Zod schemas for product-related validation
 */

import { z } from 'zod';

export const productSlugSchema = z
  .string()
  .min(3)
  .max(100)
  .regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens')
  .refine((val) => !val.startsWith('-') && !val.endsWith('-'), {
    message: 'Slug cannot start or end with a hyphen',
  });

export const productStatusSchema = z.enum(['draft', 'active', 'archived'], {
  errorMap: () => ({ message: 'Status must be draft, active, or archived' }),
});

export const createProductSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional().default(''),
  slug: productSlugSchema,
  basePrice: z.number().nonnegative('Base price must be non-negative'),
  currency: z.string().length(3, 'Currency must be 3 characters (ISO code)'),
  costPrice: z.number().nonnegative().optional(),
  internalNotes: z.string().max(1000).optional(),
  status: productStatusSchema.optional().default('draft'),
});

export const updateProductSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(5000).optional(),
  slug: productSlugSchema.optional(),
  basePrice: z.number().nonnegative('Base price must be non-negative').optional(),
  currency: z.string().length(3, 'Currency must be 3 characters (ISO code)').optional(),
  costPrice: z.number().nonnegative().optional(),
  internalNotes: z.string().max(1000).optional(),
  status: productStatusSchema.optional(),
});

export const createVariantSchema = z.object({
  productId: z.string().uuid('Product ID must be a valid UUID'),
  sku: z.string().min(1).max(100),
  price: z.number().nonnegative('Price must be non-negative'),
  inventoryQty: z.number().int().nonnegative('Inventory quantity must be a non-negative integer'),
  attributes: z.record(z.string(), z.string()).refine(
    (val) => Object.keys(val).length > 0,
    { message: 'Attributes must have at least one key-value pair' }
  ),
});

export const updateVariantSchema = z.object({
  sku: z.string().min(1).max(100).optional(),
  price: z.number().nonnegative('Price must be non-negative').optional(),
  inventoryQty: z.number().int().nonnegative('Inventory quantity must be a non-negative integer').optional(),
  attributes: z.record(z.string(), z.string()).optional(),
  isActive: z.boolean().optional(),
});

export const updateInventorySchema = z.object({
  delta: z.number().int('Delta must be an integer'),
  reason: z.string().min(1).max(200),
});

export const productIdSchema = z.string().uuid('Product ID must be a valid UUID');
export const variantIdSchema = z.string().uuid('Variant ID must be a valid UUID');
export const tenantSlugParamSchema = z.object({
  slug: z.string().min(1),
});

