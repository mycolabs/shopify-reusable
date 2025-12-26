/**
 * Payment routes - API handlers for payment operations
 */

import { AppwriteResponse, PaymentSession } from '../types';
import { PaymentService } from '../services/payment.service';
import { AuthService } from '../services/auth.service';
import {
  createPaymentSessionSchema,
  initiateRefundSchema,
  orderIdSchema,
  paymentProviderSchema,
} from '../schemas/payment.schema';
import { ValidationError, UnauthorizedError } from '../utils/errors';
import { Logger } from '../utils/logger';
import { PaymentProvider } from '../types';
import { ensureTenantActive, rateLimit } from '../middleware/enforcement';
import { withAudit } from '../middleware/audit';

const paymentService = new PaymentService();
const authService = new AuthService();
const logger = new Logger();

/**
 * POST /payments/session
 * Create payment session for order
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required)
 * - X-Tenant-Id: Tenant ID (required)
 * 
 * Body:
 * {
 *   "orderId": "uuid",
 *   "provider": "razorpay"
 * }
 */
export async function createPaymentSession(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Enforcement: Ensure tenant active, rate limit
    await ensureTenantActive(context.tenantId);
    await rateLimit(context, 'payment.session', req.headers['x-forwarded-for'] || req.headers['x-real-ip']);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = createPaymentSessionSchema.parse(body);

    // Create payment session with audit
    const session = await withAudit(req, context, {
      action: 'payment.session.created',
      entityType: 'payment',
      entityId: validated.orderId,
      before: null,
      after: null,
      meta: { provider: validated.provider },
    }, async () => {
      return await paymentService.createOrAttachPaymentSession(validated, context);
    });

    const response: AppwriteResponse<PaymentSession> = {
      success: true,
      data: session,
    };

    res.json(response, 201);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /payments/webhook/:provider
 * Handle webhook from payment provider
 * 
 * IMPORTANT: Raw body required (no JSON parsing before signature verification)
 * 
 * Headers:
 * - Provider-specific headers (e.g., X-Razorpay-Signature)
 * 
 * Body: Raw webhook payload (string, not JSON)
 */
export async function handleWebhook(req: any, res: any): Promise<void> {
  try {
    // Extract provider from URL
    const provider = req.variables?.provider || req.path?.split('/').pop();
    if (!provider) {
      throw new ValidationError('Provider is required');
    }

    // Validate provider
    const validatedProvider = paymentProviderSchema.parse(provider) as PaymentProvider;

    // Extract tenant ID from headers or query params
    // In production, you might want to use provider-specific metadata or webhook URL path
    const tenantId = req.headers['x-tenant-id'] || req.headers['X-Tenant-Id'] || req.variables?.tenantId;
    if (!tenantId) {
      throw new ValidationError('Tenant ID is required');
    }

    // Get raw body (critical for signature verification)
    // Appwrite Functions should preserve raw body for webhooks
    const rawBody = req.payloadRaw || req.payload || '';
    if (!rawBody) {
      throw new ValidationError('Webhook body is required');
    }

    // Get headers (for signature verification)
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers || {})) {
      headers[key] = String(value);
    }

    // Rate limit webhook by IP (separate limit for webhooks)
    const ip = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'unknown';
    const { RateLimitService } = await import('../services/rate-limit.service');
    const rateLimitService = new RateLimitService();
    await rateLimitService.checkAndIncrement({
      ip,
      routeKey: 'webhook',
    });

    // Handle webhook
    await paymentService.handleWebhook(
      validatedProvider,
      headers,
      rawBody,
      tenantId
    );

    // Return 200 OK (even if webhook was duplicate)
    res.json(
      {
        success: true,
        message: 'Webhook processed',
      },
      200
    );
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /payments/refund
 * Initiate refund (staff only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required, must be staff)
 * - X-Tenant-Id: Tenant ID (required)
 * 
 * Body:
 * {
 *   "orderId": "uuid",
 *   "amount": 10.00 (optional, defaults to full refund)
 * }
 */
export async function initiateRefund(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Enforcement: Ensure tenant active, feature gate (enableRefunds)
    await ensureTenantActive(context.tenantId);
    const { featureGate } = await import('../middleware/enforcement');
    await featureGate(context.tenantId, 'enableRefunds');

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = initiateRefundSchema.parse(body);

    // Initiate refund with audit
    const result = await withAudit(req, context, {
      action: 'payment.refund.initiated',
      entityType: 'payment',
      entityId: validated.orderId,
      before: null,
      after: null,
      meta: { amount: validated.amount },
    }, async () => {
      return await paymentService.initiateRefund(validated, context);
    });

    const response: AppwriteResponse<{ refundId: string; status: string }> = {
      success: true,
      data: result,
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

