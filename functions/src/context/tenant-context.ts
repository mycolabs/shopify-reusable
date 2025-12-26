/**
 * Tenant Context Resolution
 * 
 * This is the CORE security boundary of the multi-tenant system.
 * Every request MUST resolve to a TenantContext before proceeding.
 * 
 * Tenant ID Resolution:
 * 1. Store Admin/Staff: Resolved from membership record (userId → membership → tenantId)
 * 2. Storefront Customer: Resolved from slug in URL (slug → tenant → tenantId)
 * 3. Platform Admin: Special flag, can access any tenant
 */

import { TenantContext, TenantRole } from '../types';
import { AppwriteMembershipRepository } from '../repositories/membership.repository';
import { AppwriteTenantRepository } from '../repositories/tenant.repository';
import { getPlatformAdminIds } from '../config/appwrite';
import { UnauthorizedError, NotFoundError } from '../utils/errors';
import { generateRequestId } from '../utils/uuid';

export interface ResolveContextOptions {
  userId?: string;
  tenantId?: string;
  tenantSlug?: string;
}

export class TenantContextResolver {
  private membershipRepo: AppwriteMembershipRepository;
  private tenantRepo: AppwriteTenantRepository;

  constructor() {
    this.membershipRepo = new AppwriteMembershipRepository();
    this.tenantRepo = new AppwriteTenantRepository();
  }

  /**
   * Resolve Tenant Context from request
   * 
   * Resolution priority:
   * 1. If tenantId provided → validate user has membership
   * 2. If tenantSlug provided → resolve tenantId, then validate membership (if userId provided)
   * 3. If only userId provided → get first membership (for admin portal)
   * 
   * @throws UnauthorizedError if user cannot access tenant
   */
  async resolve(options: ResolveContextOptions): Promise<TenantContext> {
    const requestId = generateRequestId();
    const { userId, tenantId: providedTenantId, tenantSlug } = options;

    // Check if user is platform admin
    const isPlatformAdmin = userId ? getPlatformAdminIds().includes(userId) : false;

    // Platform admins can access any tenant (if tenantId provided)
    if (isPlatformAdmin && providedTenantId) {
      const tenant = await this.tenantRepo.getByTenantId(providedTenantId);
      if (!tenant) {
        throw new NotFoundError(`Tenant ${providedTenantId} not found`);
      }

      return {
        requestId,
        tenantId: providedTenantId,
        userId: userId!,
        role: 'platform_admin',
        isPlatformAdmin: true,
      };
    }

    // Resolve tenantId from slug if needed
    let resolvedTenantId = providedTenantId;
    if (!resolvedTenantId && tenantSlug) {
      const tenant = await this.tenantRepo.getBySlug(tenantSlug);
      if (!tenant) {
        throw new NotFoundError(`Tenant with slug "${tenantSlug}" not found`);
      }
      resolvedTenantId = tenant.tenantId;
    }

    // If no userId provided, this is a public storefront request
    // Only allow if tenantId was resolved from slug
    if (!userId) {
      if (!resolvedTenantId) {
        throw new UnauthorizedError('User ID or tenant slug required');
      }

      // Public storefront access (customer browsing)
      return {
        requestId,
        tenantId: resolvedTenantId,
        userId: '', // No authenticated user
        role: 'customer',
        isPlatformAdmin: false,
      };
    }

    // Authenticated user: must have membership
    if (!resolvedTenantId) {
      // No tenantId provided: get user's first membership (for admin portal)
      const memberships = await this.membershipRepo.getByUserId(userId);
      if (memberships.length === 0) {
        throw new UnauthorizedError('User has no tenant memberships');
      }

      // Use first membership (frontend should allow store selection if multiple)
      const membership = memberships[0];
      return {
        requestId,
        tenantId: membership.tenantId,
        userId,
        role: membership.role,
        isPlatformAdmin: false,
      };
    }

    // Validate user has membership for this tenant
    const membership = await this.membershipRepo.getByTenantAndUser(resolvedTenantId, userId);
    if (!membership) {
      throw new UnauthorizedError(
        `User ${userId} does not have access to tenant ${resolvedTenantId}`
      );
    }

    return {
      requestId,
      tenantId: resolvedTenantId,
      userId,
      role: membership.role,
      isPlatformAdmin: false,
    };
  }

  /**
   * Validate that user has required role for operation
   */
  validateRole(context: TenantContext, requiredRoles: TenantRole[]): void {
    if (context.isPlatformAdmin) {
      return; // Platform admins can do anything
    }

    if (!requiredRoles.includes(context.role)) {
      throw new UnauthorizedError(
        `Role ${context.role} does not have permission. Required: ${requiredRoles.join(', ')}`
      );
    }
  }
}

