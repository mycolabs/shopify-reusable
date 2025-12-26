/**
 * Usage Service - manages usage counters for plan limits
 */

import { UsageCounter } from '../types';
import { AppwriteUsageCounterRepository } from '../repositories/usage-counter.repository';
import { AppwriteProductRepository } from '../repositories/product.repository';
import { getDateKey } from '../utils/rate-limit';
import { Logger } from '../utils/logger';

export class UsageService {
  private usageRepo: AppwriteUsageCounterRepository;
  private productRepo: AppwriteProductRepository;
  private logger: Logger;

  constructor() {
    this.usageRepo = new AppwriteUsageCounterRepository();
    this.productRepo = new AppwriteProductRepository();
    this.logger = new Logger();
  }

  /**
   * Increment usage counter
   */
  async incrementCounter(
    tenantId: string,
    counterName: 'ordersCreated' | 'productsActive' | 'storageUsedMB',
    value: number = 1,
    dateKey?: string
  ): Promise<UsageCounter> {
    const key = dateKey || getDateKey();

    this.logger.debug('Incrementing usage counter', {
      tenantId,
      counterName,
      value,
      dateKey: key,
    });

    return await this.usageRepo.increment(tenantId, key, counterName, value);
  }

  /**
   * Get usage counter for tenant and date
   */
  async getCounter(tenantId: string, dateKey?: string): Promise<UsageCounter> {
    const key = dateKey || getDateKey();
    const counter = await this.usageRepo.get(tenantId, key);

    if (!counter) {
      // Return zero counter if not found
      return await this.usageRepo.getOrCreate(tenantId, key);
    }

    return counter;
  }

  /**
   * Recompute active products count
   * Called when product status changes
   */
  async recomputeActiveProducts(tenantId: string): Promise<void> {
    const products = await this.productRepo.listByTenant(tenantId, {
      status: 'active',
    });

    const dateKey = getDateKey();
    await this.usageRepo.set(tenantId, dateKey, 'productsActive', products.length);

    this.logger.info('Recomputed active products', {
      tenantId,
      count: products.length,
    });
  }

  /**
   * Get current usage for tenant (today)
   */
  async getCurrentUsage(tenantId: string): Promise<UsageCounter> {
    return await this.getCounter(tenantId);
  }
}

