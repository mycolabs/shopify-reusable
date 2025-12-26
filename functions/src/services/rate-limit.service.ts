/**
 * Rate Limit Service - enforces rate limiting per tenant/user/IP
 */

import { RateLimitBucket } from '../types';
import { AppwriteRateLimitBucketRepository } from '../repositories/rate-limit-bucket.repository';
import { PlanService } from './plan.service';
import { getWindowKey, getResetAt } from '../utils/rate-limit';
import { ValidationError } from '../utils/errors';
import { Logger } from '../utils/logger';

export interface RateLimitConfig {
  windowSeconds: number;
  limit: number;
}

export interface RateLimitCheck {
  tenantId?: string;
  userId?: string;
  ip?: string;
  routeKey: string;
}

export class RateLimitService {
  private bucketRepo: AppwriteRateLimitBucketRepository;
  private planService: PlanService;
  private logger: Logger;

  // Default rate limits per plan
  private readonly planLimits: Record<string, RateLimitConfig> = {
    free: { windowSeconds: 60, limit: 10 },
    starter: { windowSeconds: 60, limit: 50 },
    growth: { windowSeconds: 60, limit: 200 },
    pro: { windowSeconds: 60, limit: 1000 },
  };

  // Route-specific limits (override plan limits)
  private readonly routeLimits: Record<string, RateLimitConfig> = {
    'checkout': { windowSeconds: 60, limit: 5 }, // Lower limit for checkout
    'payment.session': { windowSeconds: 60, limit: 10 },
    'webhook': { windowSeconds: 60, limit: 100 }, // IP-based for webhooks
    'product.create': { windowSeconds: 60, limit: 20 },
    'product.update': { windowSeconds: 60, limit: 50 },
  };

  constructor() {
    this.bucketRepo = new AppwriteRateLimitBucketRepository();
    this.planService = new PlanService();
    this.logger = new Logger();
  }

  /**
   * Check and increment rate limit
   * 
   * @throws ValidationError if rate limit exceeded
   */
  async checkAndIncrement(check: RateLimitCheck): Promise<void> {
    // Determine scope and scopeId
    let scope: 'tenant' | 'user' | 'ip';
    let scopeId: string;

    if (check.tenantId) {
      scope = 'tenant';
      scopeId = check.tenantId;
    } else if (check.userId) {
      scope = 'user';
      scopeId = check.userId;
    } else if (check.ip) {
      scope = 'ip';
      scopeId = check.ip;
    } else {
      throw new ValidationError('Rate limit check requires tenantId, userId, or ip');
    }

    // Get rate limit config
    const config = await this.getRateLimitConfig(check.routeKey, check.tenantId);

    // Get window key
    const windowKey = getWindowKey(config.windowSeconds);
    const resetAt = getResetAt(config.windowSeconds);

    // Get current count
    const currentCount = await this.bucketRepo.getCount(scope, scopeId, windowKey);

    // Check limit
    if (currentCount >= config.limit) {
      this.logger.warn('Rate limit exceeded', {
        scope,
        scopeId,
        routeKey: check.routeKey,
        currentCount,
        limit: config.limit,
      });

      throw new ValidationError(
        `Rate limit exceeded. Limit: ${config.limit} requests per ${config.windowSeconds} seconds. Retry after: ${resetAt}`,
        'RATE_LIMIT_EXCEEDED',
        429
      );
    }

    // Increment counter
    await this.bucketRepo.increment(scope, scopeId, windowKey, resetAt);

    this.logger.debug('Rate limit check passed', {
      scope,
      scopeId,
      routeKey: check.routeKey,
      count: currentCount + 1,
      limit: config.limit,
    });
  }

  /**
   * Get rate limit configuration for route and tenant
   */
  private async getRateLimitConfig(routeKey: string, tenantId?: string): Promise<RateLimitConfig> {
    // Check route-specific limit first
    if (this.routeLimits[routeKey]) {
      return this.routeLimits[routeKey];
    }

    // Get plan-based limit
    if (tenantId) {
      try {
        const tenantPlan = await this.planService.getTenantPlan(tenantId);
        return this.planLimits[tenantPlan.planCode] || this.planLimits.free;
      } catch (error) {
        // Default to free plan if error
        return this.planLimits.free;
      }
    }

    // Default to free plan limits
    return this.planLimits.free;
  }
}

