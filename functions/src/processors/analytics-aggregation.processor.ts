/**
 * Analytics Aggregation Processor
 * Aggregates events into daily metrics (background job)
 * 
 * IMPORTANT: Must be idempotent - safe to retry
 */

import { Job, ProcessJobResult } from '../types';
import { AppwriteEventStreamRepository } from '../repositories/event-stream.repository';
import { AppwriteTenantDailyMetricsRepository } from '../repositories/tenant-daily-metrics.repository';
import { AppwriteTenantProductMetricsRepository } from '../repositories/tenant-product-metrics.repository';
import { AppwritePlatformDailyMetricsRepository } from '../repositories/platform-daily-metrics.repository';
import { TenantLifecycleService } from '../services/tenant-lifecycle.service';
import { getDateKey } from '../utils/rate-limit';
import { Logger } from '../utils/logger';
import { ValidationError } from '../utils/errors';

const eventStreamRepo = new AppwriteEventStreamRepository();
const tenantDailyMetricsRepo = new AppwriteTenantDailyMetricsRepository();
const tenantProductMetricsRepo = new AppwriteTenantProductMetricsRepository();
const platformMetricsRepo = new AppwritePlatformDailyMetricsRepository();
const tenantLifecycleService = new TenantLifecycleService();
const logger = new Logger();

/**
 * Process analytics aggregation job
 * 
 * Payload:
 * {
 *   "dateKey": "2024-01-01" (optional, defaults to yesterday)
 * }
 */
export async function processAnalyticsAggregation(job: Job): Promise<ProcessJobResult> {
  try {
    const { dateKey } = job.payload as {
      dateKey?: string;
    };

    // Default to yesterday if not provided
    const targetDate = dateKey || getDateKey();

    logger.info('Aggregating analytics', {
      jobId: job.$id,
      dateKey: targetDate,
    });

    // Get all events for the date
    const startOfDay = `${targetDate}T00:00:00.000Z`;
    const endOfDay = `${targetDate}T23:59:59.999Z`;

    // Aggregate tenant metrics
    if (job.tenantId) {
      await aggregateTenantMetrics(job.tenantId, targetDate, startOfDay, endOfDay);
    } else {
      // Aggregate all tenants
      // TODO: Get list of all tenants and aggregate each
      // For now, this is a placeholder
      logger.info('Platform-wide aggregation not yet implemented', {
        jobId: job.$id,
      });
    }

    logger.info('Analytics aggregation completed', {
      jobId: job.$id,
      dateKey: targetDate,
    });

    return {
      success: true,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    // If tenant is suspended, don't retry
    if (error instanceof ValidationError && error.code === 'TENANT_SUSPENDED') {
      logger.warn('Cannot aggregate analytics - tenant suspended', {
        jobId: job.$id,
        tenantId: job.tenantId,
      });

      return {
        success: false,
        error: errorMessage,
        retry: false,
      };
    }

    // Retry on other errors
    logger.error('Analytics aggregation failed', {
      jobId: job.$id,
      error: errorMessage,
    });

    return {
      success: false,
      error: errorMessage,
      retry: true,
    };
  }
}

/**
 * Aggregate tenant metrics for a specific date
 */
async function aggregateTenantMetrics(
  tenantId: string,
  dateKey: string,
  startOfDay: string,
  endOfDay: string
): Promise<void> {
  // Validate tenant is active
  await tenantLifecycleService.ensureTenantActive(tenantId);

  // Get all events for tenant and date
  const events = await eventStreamRepo.getByTenantAndDateRange(
    tenantId,
    startOfDay,
    endOfDay
  );

  // Aggregate events into metrics
  let ordersCount = 0;
  let revenue = 0;
  let refunds = 0;
  let newCustomers = 0;

  const productMetrics = new Map<string, { views: number; addToCart: number; purchases: number }>();

  for (const event of events) {
    switch (event.eventType) {
      case 'order.paid':
        ordersCount++;
        revenue += (event.meta.amount as number) || 0;
        break;
      case 'order.refunded':
        refunds += (event.meta.amount as number) || 0;
        break;
      case 'customer.created':
        newCustomers++;
        break;
      case 'product.viewed':
        if (event.entityId) {
          const existing = productMetrics.get(event.entityId) || { views: 0, addToCart: 0, purchases: 0 };
          productMetrics.set(event.entityId, { ...existing, views: existing.views + 1 });
        }
        break;
      case 'product.add_to_cart':
        if (event.entityId) {
          const existing = productMetrics.get(event.entityId) || { views: 0, addToCart: 0, purchases: 0 };
          productMetrics.set(event.entityId, { ...existing, addToCart: existing.addToCart + 1 });
        }
        break;
      case 'product.purchased':
        if (event.entityId) {
          const existing = productMetrics.get(event.entityId) || { views: 0, addToCart: 0, purchases: 0 };
          productMetrics.set(event.entityId, { ...existing, purchases: existing.purchases + 1 });
        }
        break;
    }
  }

  // Update tenant daily metrics
  if (ordersCount > 0 || revenue > 0 || refunds > 0 || newCustomers > 0) {
    const metrics = await tenantDailyMetricsRepo.getOrCreate(tenantId, dateKey);
    
    await tenantDailyMetricsRepo.increment(tenantId, dateKey, 'ordersCount', ordersCount - metrics.ordersCount);
    await tenantDailyMetricsRepo.addAmount(tenantId, dateKey, 'revenue', revenue - metrics.revenue);
    await tenantDailyMetricsRepo.addAmount(tenantId, dateKey, 'refunds', refunds - metrics.refunds);
    await tenantDailyMetricsRepo.increment(tenantId, dateKey, 'newCustomers', newCustomers - metrics.newCustomers);
  }

  // Update product metrics
  for (const [productId, metrics] of productMetrics.entries()) {
    await tenantProductMetricsRepo.increment(tenantId, productId, dateKey, 'views', metrics.views);
    await tenantProductMetricsRepo.increment(tenantId, productId, dateKey, 'addToCart', metrics.addToCart);
    await tenantProductMetricsRepo.increment(tenantId, productId, dateKey, 'purchases', metrics.purchases);
  }

  logger.info('Tenant metrics aggregated', {
    tenantId,
    dateKey,
    ordersCount,
    revenue,
    refunds,
    newCustomers,
  });
}

