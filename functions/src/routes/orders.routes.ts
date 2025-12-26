/**
 * Order routes - API handlers for order operations
 */

import { AppwriteResponse, Order, OrderWithItems } from '../types';
import { CheckoutService } from '../services/checkout.service';
import { OrderService } from '../services/order.service';
import { AuthService } from '../services/auth.service';
import {
  checkoutSchema,
  updateOrderStatusSchema,
  orderIdSchema,
} from '../schemas/order.schema';
import { ValidationError, UnauthorizedError } from '../utils/errors';
import { Logger } from '../utils/logger';
import { ensureTenantActive, rateLimit, withAudit as auditWrapper } from '../middleware/enforcement';
import { withAudit } from '../middleware/audit';

const checkoutService = new CheckoutService();
const orderService = new OrderService();
const authService = new AuthService();
const logger = new Logger();

/**
 * POST /checkout
 * Checkout from cart (idempotent)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (optional for guest)
 * - X-Tenant-Id: Tenant ID (required)
 * 
 * Body:
 * {
 *   "cartId": "uuid",
 *   "idempotencyKey": "unique-key",
 *   "shippingAddress": {...},
 *   "billingAddress": {...},
 *   "shippingFee": 10.00,
 *   "tax": 5.00,
 *   "discountTotal": 0
 * }
 */
export async function checkout(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Enforcement: Ensure tenant active, rate limit
    await ensureTenantActive(context.tenantId);
    await rateLimit(context, 'checkout', req.headers['x-forwarded-for'] || req.headers['x-real-ip']);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = checkoutSchema.parse(body);

    // Checkout from cart with audit
    const orderWithItems = await withAudit(req, context, {
      action: 'order.checkout',
      entityType: 'order',
      entityId: null,
      before: null,
      after: null,
      meta: { cartId: validated.cartId, idempotencyKey: validated.idempotencyKey },
    }, async () => {
      return await checkoutService.checkoutFromCart(validated, context);
    });

    const response: AppwriteResponse<OrderWithItems> = {
      success: true,
      data: orderWithItems,
    };

    res.json(response, 201);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /orders
 * List orders for customer
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required)
 * - X-Tenant-Id: Tenant ID (required)
 */
export async function listOrders(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Parse query params
    const limit = req.variables?.limit ? parseInt(req.variables.limit) : undefined;
    const offset = req.variables?.offset ? parseInt(req.variables.offset) : undefined;

    // List orders
    const orders = await orderService.listOrdersForCustomer(context, {
      limit,
      offset,
    });

    const response: AppwriteResponse<Order[]> = {
      success: true,
      data: orders,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /orders/:id
 * Get order by ID (customer)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required)
 * - X-Tenant-Id: Tenant ID (required)
 */
export async function getOrder(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract order ID from URL
    const orderId = req.variables?.id || req.path?.split('/').pop();
    if (!orderId) {
      throw new ValidationError('Order ID is required');
    }

    // Validate order ID format
    orderIdSchema.parse(orderId);

    // Get order
    const orderWithItems = await orderService.getOrderForCustomer(orderId, context);

    const response: AppwriteResponse<OrderWithItems> = {
      success: true,
      data: orderWithItems,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /admin/orders
 * List orders for staff
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required, must be owner/staff)
 * - X-Tenant-Id: Tenant ID (required)
 * 
 * Query params:
 * - status: Order status (optional)
 * - limit: number (optional)
 * - offset: number (optional)
 */
export async function listOrdersForStaff(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Parse query params
    const status = req.variables?.status;
    const limit = req.variables?.limit ? parseInt(req.variables.limit) : undefined;
    const offset = req.variables?.offset ? parseInt(req.variables.offset) : undefined;

    // List orders
    const orders = await orderService.listOrdersForStaff(context, {
      status,
      limit,
      offset,
    });

    const response: AppwriteResponse<Order[]> = {
      success: true,
      data: orders,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * PATCH /admin/orders/:id/status
 * Update order status (staff only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required, must be owner/staff)
 * - X-Tenant-Id: Tenant ID (required)
 * 
 * Body:
 * {
 *   "status": "confirmed",
 *   "reason": "Payment received"
 * }
 */
export async function updateOrderStatus(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract order ID from URL
    const orderId = req.variables?.id || req.path?.split('/')[3];
    if (!orderId) {
      throw new ValidationError('Order ID is required');
    }

    // Validate order ID format
    orderIdSchema.parse(orderId);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = updateOrderStatusSchema.parse(body);

    // Update order status
    const order = await orderService.updateOrderStatus(orderId, validated, context);

    const response: AppwriteResponse<Order> = {
      success: true,
      data: order,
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

