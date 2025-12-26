/**
 * Billing routes - Tenant owner/staff endpoints for billing info
 */

import { AppwriteResponse, TenantPlan, Plan, PlanFeatures, UsageCounter } from '../types';
import { PlanService } from '../services/plan.service';
import { UsageService } from '../services/usage.service';
import { AuthService } from '../services/auth.service';
import { ForbiddenError } from '../utils/errors';
import { Logger } from '../utils/logger';

const planService = new PlanService();
const usageService = new UsageService();
const authService = new AuthService();
const logger = new Logger();

/**
 * GET /billing/plan
 * Get tenant plan (owner/staff only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required)
 * - X-Tenant-Id: Tenant ID (required)
 */
export async function getTenantPlan(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate role (owner/staff only)
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can view billing plan');
    }

    // Get tenant plan
    const tenantPlan = await planService.getTenantPlan(context.tenantId);
    const plan = await planService.getPlan(tenantPlan.planCode);

    const response: AppwriteResponse<{ tenantPlan: TenantPlan; plan: Plan }> = {
      success: true,
      data: {
        tenantPlan,
        plan,
      },
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /billing/usage
 * Get tenant usage (owner/staff only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required)
 * - X-Tenant-Id: Tenant ID (required)
 */
export async function getTenantUsage(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate role (owner/staff only)
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can view usage');
    }

    // Get current usage
    const usage = await usageService.getCurrentUsage(context.tenantId);
    const limits = await planService.getPlanLimits(context.tenantId);

    const response: AppwriteResponse<{ usage: UsageCounter; limits: Record<string, unknown> }> = {
      success: true,
      data: {
        usage,
        limits,
      },
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /billing/features
 * Get tenant features (owner/staff only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (required)
 * - X-Tenant-Id: Tenant ID (required)
 */
export async function getTenantFeatures(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate role (owner/staff only)
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can view features');
    }

    // Get effective features
    const features = await planService.getEffectiveFeatures(context.tenantId);

    const response: AppwriteResponse<PlanFeatures> = {
      success: true,
      data: features,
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

