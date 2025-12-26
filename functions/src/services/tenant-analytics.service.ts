/**
 * Tenant Analytics Service - provides tenant-scoped analytics
 */

import { AnalyticsOverview, TenantDailyMetrics, TenantProductMetrics } from '../types';
import { AppwriteTenantDailyMetricsRepository } from '../repositories/tenant-daily-metrics.repository';
import { AppwriteTenantProductMetricsRepository } from '../repositories/tenant-product-metrics.repository';
import { AppwriteProductRepository } from '../repositories/product.repository';
import { getDateKey } from '../utils/rate-limit';
import { Logger } from '../utils/logger';
import { ValidationError } from '../utils/errors';

export class TenantAnalyticsService {
  private dailyMetricsRepo: AppwriteTenantDailyMetricsRepository;
  private productMetricsRepo: AppwriteTenantProductMetricsRepository;
  private productRepo: AppwriteProductRepository;
  private logger: Logger;

  constructor() {
    this.dailyMetricsRepo = new AppwriteTenantDailyMetricsRepository();
    this.productMetricsRepo = new AppwriteTenantProductMetricsRepository();
    this.productRepo = new AppwriteProductRepository();
    this.logger = new Logger();
  }

  /**
   * Get analytics overview for tenant
   */
  async getOverview(
    tenantId: string,
    startDate?: string,
    endDate?: string
  ): Promise<AnalyticsOverview> {
    const today = getDateKey();
    const start = startDate || today;
    const end = endDate || today;

    // Validate date range
    if (new Date(start) > new Date(end)) {
      throw new ValidationError('Start date must be before or equal to end date');
    }

    // Get daily metrics for date range
    const dailyMetrics = await this.dailyMetricsRepo.getByDateRange(tenantId, start, end);

    // Aggregate totals
    const totals = dailyMetrics.reduce(
      (acc, metrics) => {
        acc.ordersCount += metrics.ordersCount;
        acc.revenue += metrics.revenue;
        acc.refunds += metrics.refunds;
        acc.newCustomers += metrics.newCustomers;
        return acc;
      },
      {
        ordersCount: 0,
        revenue: 0,
        refunds: 0,
        newCustomers: 0,
      }
    );

    // Calculate average order value
    const averageOrderValue =
      totals.ordersCount > 0 ? totals.revenue / totals.ordersCount : 0;

    // Get top products
    const topProducts = await this.getTopProducts(tenantId, start, end, 10);

    // Get total customers (simplified - in production, count from customers collection)
    const totalCustomers = totals.newCustomers; // TODO: Get actual total from customers collection

    return {
      dateRange: {
        start,
        end,
      },
      orders: {
        total: totals.ordersCount,
        revenue: totals.revenue,
        averageOrderValue,
      },
      customers: {
        new: totals.newCustomers,
        total: totalCustomers,
      },
      products: {
        topSelling: topProducts,
      },
    };
  }

  /**
   * Get top products by sales
   */
  async getTopProducts(
    tenantId: string,
    startDate: string,
    endDate: string,
    limit: number = 10
  ): Promise<Array<{ productId: string; title: string; sales: number; revenue: number }>> {
    // Get product metrics
    const productMetrics = await this.productMetricsRepo.getTopProducts(
      tenantId,
      startDate,
      endDate,
      limit
    );

    // Aggregate by product (sum across dates)
    const productMap = new Map<
      string,
      { purchases: number; revenue: number }
    >();

    for (const metric of productMetrics) {
      const existing = productMap.get(metric.productId) || { purchases: 0, revenue: 0 };
      productMap.set(metric.productId, {
        purchases: existing.purchases + metric.purchases,
        revenue: existing.revenue + metric.purchases * 0, // TODO: Get actual revenue from orders
      });
    }

    // Get product details
    const topProducts = [];
    for (const [productId, stats] of productMap.entries()) {
      try {
        const product = await this.productRepo.getById(tenantId, productId);
        if (product) {
          topProducts.push({
            productId,
            title: product.title,
            sales: stats.purchases,
            revenue: stats.revenue,
          });
        }
      } catch (error) {
        // Skip if product not found
        this.logger.warn('Product not found for analytics', {
          tenantId,
          productId,
        });
      }
    }

    // Sort by sales descending
    topProducts.sort((a, b) => b.sales - a.sales);

    return topProducts.slice(0, limit);
  }

  /**
   * Get daily metrics for tenant
   */
  async getDailyMetrics(
    tenantId: string,
    startDate: string,
    endDate: string
  ): Promise<TenantDailyMetrics[]> {
    return await this.dailyMetricsRepo.getByDateRange(tenantId, startDate, endDate);
  }
}

