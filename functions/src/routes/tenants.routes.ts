/**
 * Tenant routes - API handlers for tenant operations
 */

import { AppwriteResponse, Tenant, CreateTenantInput, AddMemberInput } from '../types';
import { TenantService } from '../services/tenant.service';
import { MembershipService } from '../services/membership.service';
import { AuthService } from '../services/auth.service';
import { createTenantSchema, addMemberSchema, tenantSlugParamSchema } from '../schemas/tenant.schema';
import { ValidationError, UnauthorizedError } from '../utils/errors';
import { Logger } from '../utils/logger';

const tenantService = new TenantService();
const membershipService = new MembershipService();
const authService = new AuthService();
const logger = new Logger();

/**
 * POST /tenants
 * Create a new tenant
 * 
 * Request body:
 * {
 *   "name": "My Store",
 *   "slug": "my-store",
 *   "ownerUserId": "uuid"
 * }
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 */
export async function createTenant(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = createTenantSchema.parse(body);

    // Create tenant
    const tenant = await tenantService.createTenant(validated, context);

    const response: AppwriteResponse<Tenant> = {
      success: true,
      data: tenant,
    };

    res.json(response, 201);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /tenants/by-slug/:slug
 * Get tenant by slug (public storefront access)
 * 
 * URL params:
 * - slug: Tenant slug
 * 
 * Headers (optional):
 * - X-User-Id: If provided, validates user has membership
 */
export async function getTenantBySlug(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context (may be public if no userId)
    const context = await authService.resolveTenantContext(req);

    // Extract slug from URL path
    const slug = req.variables?.slug || req.path?.split('/').pop();
    if (!slug) {
      throw new ValidationError('Slug parameter is required');
    }

    // Validate slug format
    const validated = tenantSlugParamSchema.parse({ slug });

    // Get tenant
    const tenant = await tenantService.getTenantBySlug(validated.slug);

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
 * POST /tenants/:tenantId/members
 * Add a member to a tenant
 * 
 * URL params:
 * - tenantId: Tenant ID
 * 
 * Request body:
 * {
 *   "userId": "uuid",
 *   "role": "staff"
 * }
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be owner)
 * - X-Tenant-Id: Tenant ID
 */
export async function addMember(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract tenantId from URL path
    const tenantId = req.variables?.tenantId || req.path?.split('/')[2];
    if (!tenantId) {
      throw new ValidationError('Tenant ID parameter is required');
    }

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = addMemberSchema.parse({
      ...body,
      tenantId,
    });

    // Add member
    const membership = await membershipService.addMember(validated, context);

    const response: AppwriteResponse<any> = {
      success: true,
      data: membership,
    };

    res.json(response, 201);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /tenants/:tenantId/members
 * List all members of a tenant
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be owner)
 * - X-Tenant-Id: Tenant ID
 */
export async function listMembers(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract tenantId from URL path
    const tenantId = req.variables?.tenantId || req.path?.split('/')[2];
    if (!tenantId) {
      throw new ValidationError('Tenant ID parameter is required');
    }

    // List members
    const members = await membershipService.getTenantMembers(tenantId, context);

    const response: AppwriteResponse<any> = {
      success: true,
      data: members,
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

