/**
 * Tenant Lifecycle Service - manages tenant suspension/reactivation
 */

import { Tenant, TenantStatus } from '../types';
import { AppwriteTenantRepository } from '../repositories/tenant.repository';
import { AppwriteTenantPlanRepository } from '../repositories/tenant-plan.repository';
import { ValidationError, NotFoundError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class TenantLifecycleService {
  private tenantRepo: AppwriteTenantRepository;
  private tenantPlanRepo: AppwriteTenantPlanRepository;
  private logger: Logger;

  constructor() {
    this.tenantRepo = new AppwriteTenantRepository();
    this.tenantPlanRepo = new AppwriteTenantPlanRepository();
    this.logger = new Logger();
  }

  /**
   * Suspend tenant
   * 
   * Business rules:
   * - Sets tenant status to 'suspended'
   * - Sets tenant plan status to 'suspended'
   * - Tenant cannot perform write operations
   */
  async suspendTenant(tenantId: string, reason: string): Promise<Tenant> {
    this.logger.info('Suspending tenant', {
      tenantId,
      reason,
    });

    const tenant = await this.tenantRepo.getByTenantId(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant ${tenantId} not found`);
    }

    // Update tenant status
    const updatedTenant = await this.tenantRepo.updateStatus(tenantId, 'suspended');

    // Update tenant plan status
    try {
      await this.tenantPlanRepo.updateStatus(tenantId, 'suspended', {
        suspendedReason: reason,
        suspendedAt: new Date().toISOString(),
      });
    } catch (error) {
      // Plan might not exist, log but don't fail
      this.logger.warn('Failed to update tenant plan status', {
        tenantId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    this.logger.info('Tenant suspended', {
      tenantId,
    });

    return updatedTenant;
  }

  /**
   * Reactivate tenant
   * 
   * Business rules:
   * - Sets tenant status to 'active'
   * - Sets tenant plan status to 'active'
   * - Tenant can resume operations
   */
  async reactivateTenant(tenantId: string): Promise<Tenant> {
    this.logger.info('Reactivating tenant', {
      tenantId,
    });

    const tenant = await this.tenantRepo.getByTenantId(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant ${tenantId} not found`);
    }

    // Update tenant status
    const updatedTenant = await this.tenantRepo.updateStatus(tenantId, 'active');

    // Update tenant plan status
    try {
      await this.tenantPlanRepo.updateStatus(tenantId, 'active', {
        reactivatedAt: new Date().toISOString(),
      });
    } catch (error) {
      // Plan might not exist, log but don't fail
      this.logger.warn('Failed to update tenant plan status', {
        tenantId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    this.logger.info('Tenant reactivated', {
      tenantId,
    });

    return updatedTenant;
  }

  /**
   * Ensure tenant is active
   * 
   * Called before any write operation
   * 
   * @throws ValidationError if tenant is suspended
   */
  async ensureTenantActive(tenantId: string): Promise<void> {
    const tenant = await this.tenantRepo.getByTenantId(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant ${tenantId} not found`);
    }

    if (tenant.status !== 'active') {
      throw new ValidationError(
        `Tenant is ${tenant.status}. Active status required for this operation.`,
        'TENANT_SUSPENDED',
        403
      );
    }

    // Also check tenant plan status
    try {
      const tenantPlan = await this.tenantPlanRepo.getByTenantId(tenantId);
      if (tenantPlan && tenantPlan.status !== 'active') {
        throw new ValidationError(
          `Tenant plan is ${tenantPlan.status}. Active plan required for this operation.`,
          'TENANT_PLAN_SUSPENDED',
          403
        );
      }
    } catch (error) {
      // Plan might not exist, allow if tenant is active
      if (error instanceof ValidationError) {
        throw error;
      }
    }
  }
}

