/**
 * Plan Service - manages tenant plans and limits
 */

import { Plan, TenantPlan, PlanCode, PlanLimits, PlanFeatures } from '../types';
import { AppwritePlanRepository } from '../repositories/plan.repository';
import { AppwriteTenantPlanRepository } from '../repositories/tenant-plan.repository';
import { AppwriteFeatureOverrideRepository } from '../repositories/feature-override.repository';
import { NotFoundError, ValidationError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class PlanService {
  private planRepo: AppwritePlanRepository;
  private tenantPlanRepo: AppwriteTenantPlanRepository;
  private featureOverrideRepo: AppwriteFeatureOverrideRepository;
  private logger: Logger;

  constructor() {
    this.planRepo = new AppwritePlanRepository();
    this.tenantPlanRepo = new AppwriteTenantPlanRepository();
    this.featureOverrideRepo = new AppwriteFeatureOverrideRepository();
    this.logger = new Logger();
  }

  /**
   * Get tenant plan
   */
  async getTenantPlan(tenantId: string): Promise<TenantPlan> {
    const tenantPlan = await this.tenantPlanRepo.getByTenantId(tenantId);
    if (!tenantPlan) {
      // Default to free plan if no plan assigned
      return await this.setTenantPlan(tenantId, 'free');
    }
    return tenantPlan;
  }

  /**
   * Get plan details by code
   */
  async getPlan(planCode: PlanCode): Promise<Plan> {
    const plan = await this.planRepo.getByCode(planCode);
    if (!plan) {
      throw new NotFoundError(`Plan ${planCode} not found`);
    }
    return plan;
  }

  /**
   * Get effective features for tenant (plan features + overrides)
   */
  async getEffectiveFeatures(tenantId: string): Promise<PlanFeatures> {
    const tenantPlan = await this.getTenantPlan(tenantId);
    const plan = await this.getPlan(tenantPlan.planCode);

    // Get feature overrides
    const override = await this.featureOverrideRepo.get(tenantId);

    // Merge plan features with overrides
    const effectiveFeatures: PlanFeatures = {
      ...plan.features,
      ...(override?.overrides || {}),
    };

    return effectiveFeatures;
  }

  /**
   * Get plan limits
   */
  async getPlanLimits(tenantId: string): Promise<PlanLimits> {
    const tenantPlan = await this.getTenantPlan(tenantId);
    const plan = await this.getPlan(tenantPlan.planCode);
    return plan.limits;
  }

  /**
   * Enforce plan limit
   * 
   * @throws ValidationError if limit exceeded
   */
  async enforceLimit(
    tenantId: string,
    limitName: string,
    currentValue: number,
    amountToAdd: number = 1
  ): Promise<void> {
    const limits = await this.getPlanLimits(tenantId);
    const limit = limits[limitName];

    if (limit === undefined) {
      // No limit set, allow
      return;
    }

    const newValue = currentValue + amountToAdd;
    if (newValue > limit) {
      throw new ValidationError(
        `Plan limit exceeded: ${limitName}. Current: ${currentValue}, Limit: ${limit}, Attempted: +${amountToAdd}`
      );
    }
  }

  /**
   * Set tenant plan (admin only)
   */
  async setTenantPlan(
    tenantId: string,
    planCode: PlanCode,
    metadata?: Record<string, unknown>
  ): Promise<TenantPlan> {
    this.logger.info('Setting tenant plan', {
      tenantId,
      planCode,
    });

    const plan = await this.getPlan(planCode);
    const existing = await this.tenantPlanRepo.getByTenantId(tenantId);

    const now = new Date().toISOString();
    const renewAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days

    if (existing) {
      // Update existing plan
      return await this.tenantPlanRepo.updatePlanCode(
        tenantId,
        planCode,
        renewAt,
        metadata
      );
    } else {
      // Create new plan assignment
      return await this.tenantPlanRepo.create({
        tenantId,
        planCode,
        status: 'active',
        startedAt: now,
        renewAt,
        metadata,
      });
    }
  }

  /**
   * List all plans
   */
  async listPlans(): Promise<Plan[]> {
    return await this.planRepo.listAll();
  }
}

