/**
 * Zod schemas for cart-related validation
 */

import { z } from 'zod';

export const addCartItemSchema = z.object({
  productId: z.string().uuid('Product ID must be a valid UUID'),
  variantId: z.string().uuid('Variant ID must be a valid UUID').nullable().optional(),
  quantity: z.number().int().positive('Quantity must be a positive integer').min(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().positive('Quantity must be a positive integer').min(1),
});

export const cartIdSchema = z.string().uuid('Cart ID must be a valid UUID');
export const cartItemIdSchema = z.string().uuid('Cart item ID must be a valid UUID');

