/**
 * Tenant Service - business logic for tenant operations
 * Enforces business rules and tenant isolation
 */

import { Tenant, CreateTenantInput, TenantStatus } from '../types';
import { AppwriteTenantRepository } from '../repositories/tenant.repository';
import { AppwriteMembershipRepository } from '../repositories/membership.repository';
import { TenantContext } from '../types';
import { ConflictError, ForbiddenError } from '../utils/errors';
import { generateId } from '../utils/uuid';
import { Logger } from '../utils/logger';

export class TenantService {
  private tenantRepo: AppwriteTenantRepository;
  private membershipRepo: AppwriteMembershipRepository;
  private logger: Logger;

  constructor() {
    this.tenantRepo = new AppwriteTenantRepository();
    this.membershipRepo = new AppwriteMembershipRepository();
    this.logger = new Logger();
  }

  /**
   * Create a new tenant
   * 
   * Business rules:
   * - Slug must be unique
   * - Creates tenant with 'active' status
   * - Automatically creates owner membership
   * 
   * @throws ConflictError if slug already exists
   */
  async createTenant(input: CreateTenantInput, context: TenantContext): Promise<Tenant> {
    this.logger.info('Creating tenant', {
      tenantId: 'new',
      userId: context.userId,
      slug: input.slug,
    });

    // Check if slug is available
    const slugAvailable = await this.tenantRepo.isSlugAvailable(input.slug);
    if (!slugAvailable) {
      throw new ConflictError(`Slug "${input.slug}" is already taken`);
    }

    // Generate tenantId
    const tenantId = generateId();

    // Create tenant
    const tenant = await this.tenantRepo.create({
      tenantId,
      name: input.name,
      slug: input.slug,
      status: 'active',
    });

    // Create owner membership
    await this.membershipRepo.create({
      tenantId,
      userId: input.ownerUserId,
      role: 'owner',
    });

    this.logger.info('Tenant created successfully', {
      tenantId,
      userId: context.userId,
    });

    return tenant;
  }

  /**
   * Get tenant by slug
   * Used for storefront customer access
   * 
   * @throws NotFoundError if tenant not found
   */
  async getTenantBySlug(slug: string): Promise<Tenant> {
    const tenant = await this.tenantRepo.getBySlug(slug);
    if (!tenant) {
      throw new NotFoundError(`Tenant with slug "${slug}" not found`);
    }

    // Only return active tenants for public access
    if (tenant.status !== 'active') {
      throw new NotFoundError(`Tenant with slug "${slug}" not found`);
    }

    return tenant;
  }

  /**
   * Get tenant by tenantId
   * Requires user to have membership (enforced by context)
   */
  async getTenantById(tenantId: string, context: TenantContext): Promise<Tenant> {
    // Validate context has access to this tenant
    if (context.tenantId !== tenantId && !context.isPlatformAdmin) {
      throw new ForbiddenError('Cannot access tenant outside your context');
    }

    const tenant = await this.tenantRepo.getByTenantId(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant ${tenantId} not found`);
    }

    return tenant;
  }

  /**
   * Update tenant status (suspend/activate)
   * Only platform admins can do this
   */
  async updateTenantStatus(
    tenantId: string,
    status: TenantStatus,
    context: TenantContext
  ): Promise<Tenant> {
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can update tenant status');
    }

    return await this.tenantRepo.updateStatus(tenantId, status);
  }
}

