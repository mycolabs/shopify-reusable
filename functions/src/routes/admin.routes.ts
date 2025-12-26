/**
 * Admin routes - Platform admin only endpoints
 */

import { AppwriteResponse, Tenant, Plan, TenantPlan, AdminAction, UsageCounter } from '../types';
import { TenantService } from '../services/tenant.service';
import { PlanService } from '../services/plan.service';
import { TenantLifecycleService } from '../services/tenant-lifecycle.service';
import { UsageService } from '../services/usage.service';
import { AuditService } from '../services/audit.service';
import { AuthService } from '../services/auth.service';
import {
  setTenantPlanSchema,
  suspendTenantSchema,
  tenantIdSchema,
  auditFilterSchema,
} from '../schemas/admin.schema';
import { ValidationError, UnauthorizedError, ForbiddenError } from '../utils/errors';
import { Logger } from '../utils/logger';
import { withAudit } from '../middleware/audit';

const tenantService = new TenantService();
const planService = new PlanService();
const tenantLifecycleService = new TenantLifecycleService();
const usageService = new UsageService();
const auditService = new AuditService();
const authService = new AuthService();
const logger = new Logger();

/**
 * GET /admin/tenants
 * List all tenants (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 */
export async function listTenants(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can list tenants');
    }

    // TODO: Implement tenant listing (requires new method in TenantService)
    // For now, return empty array
    const tenants: Tenant[] = [];

    const response: AppwriteResponse<Tenant[]> = {
      success: true,
      data: tenants,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /admin/tenants/:tenantId
 * Get tenant details (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 */
export async function getTenant(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can view tenant details');
    }

    // Extract tenant ID from URL
    const tenantId = req.variables?.tenantId || req.path?.split('/').pop();
    if (!tenantId) {
      throw new ValidationError('Tenant ID is required');
    }

    tenantIdSchema.parse(tenantId);

    // Get tenant
    const tenant = await tenantService.getTenantById(tenantId, context);

    const response: AppwriteResponse<Tenant> = {
      success: true,
      data: tenant,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /admin/tenants/:tenantId/suspend
 * Suspend tenant (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 */
export async function suspendTenant(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can suspend tenants');
    }

    // Extract tenant ID from URL
    const tenantId = req.variables?.tenantId || req.path?.split('/')[3];
    if (!tenantId) {
      throw new ValidationError('Tenant ID is required');
    }

    tenantIdSchema.parse(tenantId);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = suspendTenantSchema.parse(body);

    // Suspend tenant with audit
    const tenant = await withAudit(req, context, {
      action: 'suspend_tenant',
      entityType: 'tenant',
      entityId: tenantId,
      before: null,
      after: null,
      meta: { reason: validated.reason },
    }, async () => {
      return await tenantLifecycleService.suspendTenant(tenantId, validated.reason);
    });

    const response: AppwriteResponse<Tenant> = {
      success: true,
      data: tenant,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /admin/tenants/:tenantId/reactivate
 * Reactivate tenant (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 */
export async function reactivateTenant(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can reactivate tenants');
    }

    // Extract tenant ID from URL
    const tenantId = req.variables?.tenantId || req.path?.split('/')[3];
    if (!tenantId) {
      throw new ValidationError('Tenant ID is required');
    }

    tenantIdSchema.parse(tenantId);

    // Reactivate tenant with audit
    const tenant = await withAudit(req, context, {
      action: 'reactivate_tenant',
      entityType: 'tenant',
      entityId: tenantId,
      before: null,
      after: null,
      meta: {},
    }, async () => {
      return await tenantLifecycleService.reactivateTenant(tenantId);
    });

    const response: AppwriteResponse<Tenant> = {
      success: true,
      data: tenant,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /admin/tenants/:tenantId/plan
 * Set tenant plan (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 * 
 * Body:
 * {
 *   "planCode": "pro",
 *   "reason": "Upgrade requested"
 * }
 */
export async function setTenantPlan(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can set tenant plans');
    }

    // Extract tenant ID from URL
    const tenantId = req.variables?.tenantId || req.path?.split('/')[3];
    if (!tenantId) {
      throw new ValidationError('Tenant ID is required');
    }

    tenantIdSchema.parse(tenantId);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = setTenantPlanSchema.parse(body);

    // Set tenant plan with audit
    const tenantPlan = await withAudit(req, context, {
      action: 'set_plan',
      entityType: 'tenant_plan',
      entityId: tenantId,
      before: null,
      after: null,
      meta: { planCode: validated.planCode, reason: validated.reason },
    }, async () => {
      return await planService.setTenantPlan(tenantId, validated.planCode, {
        reason: validated.reason,
        setBy: context.userId,
      });
    });

    const response: AppwriteResponse<TenantPlan> = {
      success: true,
      data: tenantPlan,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /admin/plans
 * List all plans (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 */
export async function listPlans(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can list plans');
    }

    // List plans
    const plans = await planService.listPlans();

    const response: AppwriteResponse<Plan[]> = {
      success: true,
      data: plans,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /admin/audit
 * Get audit log (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 * 
 * Query params:
 * - tenantId: Filter by tenant (optional)
 * - startDate: ISO datetime (optional)
 * - endDate: ISO datetime (optional)
 * - actionType: Filter by action type (optional)
 * - limit: number (optional, default 50)
 * - offset: number (optional, default 0)
 */
export async function getAuditLog(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can view audit log');
    }

    // Parse query params
    const filters = {
      tenantId: req.variables?.tenantId || undefined,
      startDate: req.variables?.startDate || undefined,
      endDate: req.variables?.endDate || undefined,
      actionType: req.variables?.actionType || undefined,
      limit: req.variables?.limit ? parseInt(req.variables.limit) : 50,
      offset: req.variables?.offset ? parseInt(req.variables.offset) : 0,
    };

    const validated = auditFilterSchema.parse(filters);

    // Get audit events
    const events = await auditService.getAuditEvents(validated);

    const response: AppwriteResponse<AdminAction[]> = {
      success: true,
      data: events,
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

  if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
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

