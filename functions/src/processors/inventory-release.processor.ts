/**
 * Inventory Release Processor
 * Releases inventory when order is cancelled or payment fails
 * 
 * IMPORTANT: Must be idempotent - safe to retry
 */

import { Job, ProcessJobResult } from '../types';
import { InventoryProtectionService } from '../services/inventory-protection.service';
import { TenantLifecycleService } from '../services/tenant-lifecycle.service';
import { Logger } from '../utils/logger';
import { ValidationError } from '../utils/errors';

const inventoryService = new InventoryProtectionService();
const tenantLifecycleService = new TenantLifecycleService();
const logger = new Logger();

/**
 * Process inventory release job
 * 
 * Payload:
 * {
 *   "orderId": "order-123",
 *   "reason": "order_cancelled" | "payment_failed"
 * }
 */
export async function processInventoryRelease(job: Job): Promise<ProcessJobResult> {
  try {
    // Validate tenant is active
    if (job.tenantId) {
      await tenantLifecycleService.ensureTenantActive(job.tenantId);
    }

    const { orderId, reason, items } = job.payload as {
      orderId: string;
      reason: 'order_cancelled' | 'payment_failed';
      items?: Array<{ variantId: string | null; quantity: number }>;
    };

    if (!orderId || !job.tenantId) {
      return {
        success: false,
        error: 'orderId and tenantId are required',
        retry: false,
      };
    }

    logger.info('Releasing inventory for order', {
      jobId: job.$id,
      orderId,
      reason,
      tenantId: job.tenantId,
    });

    // Get order items if not provided in payload
    let orderItems = items;
    if (!orderItems || orderItems.length === 0) {
      const { AppwriteOrderItemRepository } = await import('../repositories/order-item.repository');
      const orderItemRepo = new AppwriteOrderItemRepository();
      const dbItems = await orderItemRepo.getByOrderId(job.tenantId, orderId);
      orderItems = dbItems.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
      }));
    }

    // Convert to OrderItem format for releaseInventory
    const { OrderItem } = await import('../types');
    const itemsForRelease: OrderItem[] = orderItems.map((item) => ({
      $id: '',
      tenantId: job.tenantId!,
      orderId,
      productId: '',
      variantId: item.variantId,
      titleSnapshot: '',
      skuSnapshot: '',
      unitPriceSnapshot: 0,
      quantity: item.quantity,
      lineTotal: 0,
      createdAt: '',
    }));

    // Release inventory (idempotent operation)
    await inventoryService.releaseInventory(
      job.tenantId,
      itemsForRelease,
      'system',
      orderId,
      reason
    );

    logger.info('Inventory released successfully', {
      jobId: job.$id,
      orderId,
    });

    return {
      success: true,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    // If tenant is suspended, don't retry
    if (error instanceof ValidationError && error.code === 'TENANT_SUSPENDED') {
      logger.warn('Cannot release inventory - tenant suspended', {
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
    logger.error('Failed to release inventory', {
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

