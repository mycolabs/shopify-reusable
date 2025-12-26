/**
 * Cart routes - API handlers for cart operations
 */

import { AppwriteResponse, CartItem, CartWithItems } from '../types';
import { CartService } from '../services/cart.service';
import { AuthService } from '../services/auth.service';
import { addCartItemSchema, updateCartItemSchema, cartIdSchema } from '../schemas/cart.schema';
import { ValidationError, UnauthorizedError } from '../utils/errors';
import { Logger } from '../utils/logger';

const cartService = new CartService();
const authService = new AuthService();
const logger = new Logger();

/**
 * GET /cart
 * Get active cart with items
 * 
 * Headers (optional for guest):
 * - X-User-Id: Appwrite user ID (if authenticated)
 * - X-Tenant-Id: Tenant ID (required)
 * - X-Tenant-Slug: Tenant slug (alternative to X-Tenant-Id for public)
 */
export async function getCart(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context (may be public/guest)
    const context = await authService.resolveTenantContext(req);

    // Get active cart with items
    const cartWithItems = await cartService.getActiveCartWithItems(context);

    if (!cartWithItems) {
      // Return empty cart
      const response: AppwriteResponse<CartWithItems> = {
        success: true,
        data: {
          cart: {
            $id: '',
            tenantId: context.tenantId,
            userId: context.userId || null,
            status: 'active',
            createdAt: new Date().toISOString(),
          },
          items: [],
          total: 0,
        },
      };
      res.json(response, 200);
      return;
    }

    const response: AppwriteResponse<CartWithItems> = {
      success: true,
      data: cartWithItems,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /cart/items
 * Add item to cart
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (optional for guest)
 * - X-Tenant-Id: Tenant ID (required)
 * - X-Tenant-Slug: Tenant slug (alternative to X-Tenant-Id)
 * 
 * Body:
 * {
 *   "productId": "uuid",
 *   "variantId": "uuid" (optional),
 *   "quantity": 2
 * }
 */
export async function addCartItem(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Get or create cart
    const cart = await cartService.getOrCreateCart(context);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = addCartItemSchema.parse(body);

    // Add item to cart
    const item = await cartService.addItem(cart.$id, validated, context);

    const response: AppwriteResponse<CartItem> = {
      success: true,
      data: item,
    };

    res.json(response, 201);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * PATCH /cart/items/:id
 * Update cart item quantity
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (optional for guest)
 * - X-Tenant-Id: Tenant ID (required)
 * 
 * Body:
 * {
 *   "quantity": 3
 * }
 */
export async function updateCartItem(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract item ID from URL
    const itemId = req.variables?.id || req.path?.split('/').pop();
    if (!itemId) {
      throw new ValidationError('Cart item ID is required');
    }

    // Get active cart
    const cart = await cartService.getOrCreateCart(context);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = updateCartItemSchema.parse(body);

    // Update item quantity
    const item = await cartService.updateItemQty(cart.$id, itemId, validated, context);

    const response: AppwriteResponse<CartItem> = {
      success: true,
      data: item,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * DELETE /cart/items/:id
 * Remove item from cart
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (optional for guest)
 * - X-Tenant-Id: Tenant ID (required)
 */
export async function removeCartItem(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract item ID from URL
    const itemId = req.variables?.id || req.path?.split('/').pop();
    if (!itemId) {
      throw new ValidationError('Cart item ID is required');
    }

    // Get active cart
    const cart = await cartService.getOrCreateCart(context);

    // Remove item
    await cartService.removeItem(cart.$id, itemId, context);

    const response: AppwriteResponse<null> = {
      success: true,
      data: null,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * DELETE /cart
 * Clear cart (remove all items)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (optional for guest)
 * - X-Tenant-Id: Tenant ID (required)
 */
export async function clearCart(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Get active cart
    const cart = await cartService.getOrCreateCart(context);

    // Clear cart
    await cartService.clearCart(cart.$id, context);

    const response: AppwriteResponse<null> = {
      success: true,
      data: null,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * Error handler
 */
function handleError(error: unknown, res: any, logger: Logger): void {
  if (error instanceof ValidationError) {
    logger.warn('Validation error', { error: error.message, details: error.details });
    res.json(
      {
        success: false,
        error: error.message,
        code: error.code,
        details: error.details,
      },
      error.statusCode
    );
    return;
  }

  if (error instanceof UnauthorizedError) {
    logger.warn('Unauthorized access', { error: error.message });
    res.json(
      {
        success: false,
        error: error.message,
        code: error.code,
      },
      error.statusCode
    );
    return;
  }

  if (error instanceof Error) {
    logger.error('Unhandled error', error);
    res.json(
      {
        success: false,
        error: error.message || 'Internal server error',
        code: 'INTERNAL_ERROR',
      },
      500
    );
    return;
  }

  logger.error('Unknown error', new Error('Unknown error occurred'));
  res.json(
    {
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    },
    500
  );
}

