/**
 * Auth Service - handles authentication and tenant context resolution
 * This is the entry point for all requests
 */

import { TenantContext } from '../types';
import { TenantContextResolver, ResolveContextOptions } from '../context/tenant-context';
import { UnauthorizedError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class AuthService {
  private contextResolver: TenantContextResolver;
  private logger: Logger;

  constructor() {
    this.contextResolver = new TenantContextResolver();
    this.logger = new Logger();
  }

  /**
   * Resolve tenant context from request
   * 
   * This is called at the start of every Function handler.
   * It extracts userId, tenantId, and tenantSlug from request headers/params
   * and builds a TenantContext object.
   * 
   * Request headers expected:
   * - X-User-Id: Appwrite user ID (from Appwrite Auth)
   * - X-Tenant-Id: Tenant ID (for admin/staff requests)
   * - X-Tenant-Slug: Tenant slug (for storefront requests)
   * 
   * @throws UnauthorizedError if context cannot be resolved
   */
  async resolveTenantContext(req: any): Promise<TenantContext> {
    const userId = req.headers['x-user-id'] || req.headers['X-User-Id'];
    const tenantId = req.headers['x-tenant-id'] || req.headers['X-Tenant-Id'];
    const tenantSlug = req.headers['x-tenant-slug'] || req.headers['X-Tenant-Slug'] || req.variables?.tenantSlug;

    const options: ResolveContextOptions = {
      userId,
      tenantId,
      tenantSlug,
    };

    try {
      const context = await this.contextResolver.resolve(options);

      this.logger.info('Tenant context resolved', {
        requestId: context.requestId,
        tenantId: context.tenantId,
        userId: context.userId,
        role: context.role,
        isPlatformAdmin: context.isPlatformAdmin,
      });

      return context;
    } catch (error) {
      this.logger.error('Failed to resolve tenant context', error as Error, {
        userId,
        tenantId,
        tenantSlug,
      });

      if (error instanceof UnauthorizedError || error instanceof Error) {
        throw error;
      }

      throw new UnauthorizedError('Failed to resolve tenant context');
    }
  }

  /**
   * Validate that context has required role
   */
  validateRole(context: TenantContext, requiredRoles: string[]): void {
    this.contextResolver.validateRole(context, requiredRoles as any);
  }
}

