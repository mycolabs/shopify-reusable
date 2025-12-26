/**
 * Enforcement Middleware
 * Centralized enforcement helpers for tenant active, rate limiting, plan limits, and feature gates
 */

import { TenantContext } from '../types';
import { TenantLifecycleService } from '../services/tenant-lifecycle.service';
import { RateLimitService, RateLimitCheck } from '../services/rate-limit.service';
import { PlanService } from '../services/plan.service';
import { FeatureGateService } from '../services/feature-gate.service';
import { UsageService } from '../services/usage.service';
import { ValidationError } from '../utils/errors';
import { Logger } from '../utils/logger';

const tenantLifecycleService = new TenantLifecycleService();
const rateLimitService = new RateLimitService();
const planService = new PlanService();
const featureGateService = new FeatureGateService();
const usageService = new UsageService();
const logger = new Logger();

/**
 * Ensure tenant is active before write operations
 * 
 * @throws ValidationError if tenant is suspended
 */
export async function ensureTenantActive(tenantId: string): Promise<void> {
  await tenantLifecycleService.ensureTenantActive(tenantId);
}

/**
 * Rate limit check
 * 
 * @throws ValidationError if rate limit exceeded (429 status)
 */
export async function rateLimit(
  context: TenantContext,
  routeKey: string,
  ip?: string
): Promise<void> {
  const check: RateLimitCheck = {
    tenantId: context.tenantId,
    userId: context.userId || undefined,
    ip,
    routeKey,
  };

  await rateLimitService.checkAndIncrement(check);
}

/**
 * Enforce plan limit
 * 
 * @throws ValidationError if limit exceeded
 */
export async function enforcePlanLimit(
  tenantId: string,
  limitName: string,
  currentValue: number,
  amountToAdd: number = 1
): Promise<void> {
  await planService.enforceLimit(tenantId, limitName, currentValue, amountToAdd);
}

/**
 * Feature gate check
 * 
 * @throws ValidationError if feature disabled
 */
export async function featureGate(tenantId: string, featureFlagName: string): Promise<void> {
  await featureGateService.requireFeature(tenantId, featureFlagName);
}

/**
 * Get current usage for limit checking
 */
export async function getCurrentUsage(
  tenantId: string,
  counterName: 'ordersCreated' | 'productsActive' | 'storageUsedMB'
): Promise<number> {
  const counter = await usageService.getCurrentUsage(tenantId);
  return counter[counterName] || 0;
}

/**
 * Increment usage counter
 */
export async function incrementUsage(
  tenantId: string,
  counterName: 'ordersCreated' | 'productsActive' | 'storageUsedMB',
  value: number = 1
): Promise<void> {
  await usageService.incrementCounter(tenantId, counterName, value);
}

/**
 * Combined enforcement wrapper
 * 
 * Checks tenant active, rate limit, and optionally plan limits/feature gates
 */
export async function enforce(
  context: TenantContext,
  options: {
    routeKey: string;
    ip?: string;
    limitName?: string;
    currentValue?: number;
    amountToAdd?: number;
    featureFlag?: string;
  }
): Promise<void> {
  // 1. Ensure tenant is active
  await ensureTenantActive(context.tenantId);

  // 2. Rate limit check
  await rateLimit(context, options.routeKey, options.ip);

  // 3. Feature gate check (if specified)
  if (options.featureFlag) {
    await featureGate(context.tenantId, options.featureFlag);
  }

  // 4. Plan limit check (if specified)
  if (options.limitName && options.currentValue !== undefined) {
    await enforcePlanLimit(
      context.tenantId,
      options.limitName,
      options.currentValue,
      options.amountToAdd || 1
    );
  }
}

