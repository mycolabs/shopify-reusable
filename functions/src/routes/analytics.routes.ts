/**
 * Analytics routes - Tenant and platform analytics endpoints
 */

import { AppwriteResponse, AnalyticsOverview, PlatformMetrics } from '../types';
import { TenantAnalyticsService } from '../services/tenant-analytics.service';
import { PlatformAnalyticsService } from '../services/platform-analytics.service';
import { AuthService } from '../services/auth.service';
import { analyticsQuerySchema } from '../schemas/analytics.schema';
import { ForbiddenError, ValidationError } from '../utils/errors';
import { Logger } from '../utils/logger';

const tenantAnalyticsService = new TenantAnalyticsService();
const platformAnalyticsService = new PlatformAnalyticsService();
const authService = new AuthService();
const logger = new Logger();

/**
 * GET /analytics/overview
 * Get analytics overview for tenant (owner/staff only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required)
 * - X-Tenant-Id: Tenant ID (required)
 * 
 * Query params:
 * - startDate: YYYY-MM-DD (optional, defaults to today)
 * - endDate: YYYY-MM-DD (optional, defaults to today)
 */
export async function getTenantOverview(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate role (owner/staff only)
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can view analytics');
    }

    // Parse query params
    const query = {
      startDate: req.variables?.startDate || req.query?.startDate,
      endDate: req.variables?.endDate || req.query?.endDate,
    };

    const validated = analyticsQuerySchema.parse(query);

    // Get overview
    const overview = await tenantAnalyticsService.getOverview(
      context.tenantId,
      validated.startDate,
      validated.endDate
    );

    const response: AppwriteResponse<AnalyticsOverview> = {
      success: true,
      data: overview,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /analytics/products
 * Get top products analytics (owner/staff only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required)
 * - X-Tenant-Id: Tenant ID (required)
 * 
 * Query params:
 * - startDate: YYYY-MM-DD (optional)
 * - endDate: YYYY-MM-DD (optional)
 * - limit: number (optional, default 10)
 */
export async function getTenantProducts(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate role (owner/staff only)
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can view analytics');
    }

    // Parse query params
    const query = {
      startDate: req.variables?.startDate || req.query?.startDate,
      endDate: req.variables?.endDate || req.query?.endDate,
      limit: req.variables?.limit ? parseInt(req.variables.limit) : req.query?.limit ? parseInt(req.query.limit) : 10,
    };

    const validated = analyticsQuerySchema.parse(query);

    // Get top products
    const topProducts = await tenantAnalyticsService.getTopProducts(
      context.tenantId,
      validated.startDate || '',
      validated.endDate || '',
      validated.limit
    );

    const response: AppwriteResponse<typeof topProducts> = {
      success: true,
      data: topProducts,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /admin/analytics/platform
 * Get platform-wide analytics (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 * 
 * Query params:
 * - startDate: YYYY-MM-DD (optional)
 * - endDate: YYYY-MM-DD (optional)
 */
export async function getPlatformAnalytics(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can view platform analytics');
    }

    // Parse query params
    const query = {
      startDate: req.variables?.startDate || req.query?.startDate,
      endDate: req.variables?.endDate || req.query?.endDate,
    };

    const validated = analyticsQuerySchema.parse(query);

    // Get platform metrics
    const metrics = await platformAnalyticsService.getPlatformMetrics(
      validated.startDate,
      validated.endDate
    );

    const response: AppwriteResponse<PlatformMetrics> = {
      success: true,
      data: metrics,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /admin/analytics/tenants
 * Get tenant analytics summary (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 * 
 * Query params:
 * - startDate: YYYY-MM-DD (optional)
 * - endDate: YYYY-MM-DD (optional)
 */
export async function getTenantsAnalytics(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can view tenant analytics');
    }

    // Parse query params
    const query = {
      startDate: req.variables?.startDate || req.query?.startDate,
      endDate: req.variables?.endDate || req.query?.endDate,
    };

    const validated = analyticsQuerySchema.parse(query);

    // TODO: Implement tenant analytics summary
    // For now, return empty array
    const tenants: Array<{
      tenantId: string;
      name: string;
      orders: number;
      revenue: number;
    }> = [];

    const response: AppwriteResponse<typeof tenants> = {
      success: true,
      data: tenants,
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

  if (error instanceof ForbiddenError) {
    logger.warn('Access denied', { error: error.message });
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

