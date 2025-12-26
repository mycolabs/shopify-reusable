/**
 * Order Service - business logic for order operations
 * Enforces business rules and tenant isolation
 */

import {
  Order,
  OrderWithItems,
  UpdateOrderStatusInput,
  OrderStatus,
} from '../types';
import { AppwriteOrderRepository } from '../repositories/order.repository';
import { AppwriteOrderItemRepository } from '../repositories/order-item.repository';
import { AppwritePaymentIntentRepository } from '../repositories/payment-intent.repository';
import { InventoryProtectionService } from './inventory-protection.service';
import { OrderEventService } from './order-event.service';
import { JobService } from './job.service';
import { OrderStateMachine, TransitionActor } from '../utils/state-machine';
import { TenantContext } from '../types';
import { ValidationError, NotFoundError, ForbiddenError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class OrderService {
  private orderRepo: AppwriteOrderRepository;
  private orderItemRepo: AppwriteOrderItemRepository;
  private paymentIntentRepo: AppwritePaymentIntentRepository;
  private inventoryService: InventoryProtectionService;
  private eventService: OrderEventService;
  private jobService: JobService;
  private logger: Logger;

  constructor() {
    this.orderRepo = new AppwriteOrderRepository();
    this.orderItemRepo = new AppwriteOrderItemRepository();
    this.paymentIntentRepo = new AppwritePaymentIntentRepository();
    this.inventoryService = new InventoryProtectionService();
    this.eventService = new OrderEventService();
    this.jobService = new JobService();
    this.logger = new Logger();
  }

  /**
   * Get order for customer
   * 
   * Business rules:
   * - Customer can only read their own orders
   * - Validates userId matches
   */
  async getOrderForCustomer(
    orderId: string,
    context: TenantContext
  ): Promise<OrderWithItems> {
    if (!context.userId) {
      throw new ForbiddenError('Authentication required to view orders');
    }

    const order = await this.orderRepo.getById(context.tenantId, orderId);
    if (!order) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }

    // Validate order belongs to user
    if (order.userId !== context.userId) {
      throw new ForbiddenError('Order does not belong to user');
    }

    // Get order items
    const items = await this.orderItemRepo.getByOrderId(
      context.tenantId,
      orderId
    );

    // Get payment intent
    const paymentIntent = await this.paymentIntentRepo.getByOrderId(
      context.tenantId,
      orderId
    );

    return {
      order,
      items,
      paymentIntent: paymentIntent || undefined,
    };
  }

  /**
   * List orders for customer
   * 
   * Business rules:
   * - Customer can only see their own orders
   */
  async listOrdersForCustomer(
    context: TenantContext,
    options: {
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<Order[]> {
    if (!context.userId) {
      throw new ForbiddenError('Authentication required to list orders');
    }

    return await this.orderRepo.getByCustomer(
      context.tenantId,
      context.userId,
      options
    );
  }

  /**
   * List orders for staff
   * 
   * Business rules:
   * - Only owner/staff can list tenant orders
   */
  async listOrdersForStaff(
    context: TenantContext,
    options: {
      status?: OrderStatus;
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<Order[]> {
    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can list orders');
    }

    return await this.orderRepo.getByTenant(context.tenantId, options);
  }

  /**
   * Update order status
   * 
   * Business rules:
   * - Validates state transition
   * - Only staff can update status (except customer-initiated transitions)
   * - Logs event
   * - Handles inventory release for cancellations
   */
  async updateOrderStatus(
    orderId: string,
    input: UpdateOrderStatusInput,
    context: TenantContext
  ): Promise<Order> {
    this.logger.info('Updating order status', {
      tenantId: context.tenantId,
      orderId,
      newStatus: input.status,
      userId: context.userId,
    });

    // Get existing order
    const order = await this.orderRepo.getById(context.tenantId, orderId);
    if (!order) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }

    // Determine actor
    const actor: TransitionActor =
      context.role === 'owner' || context.role === 'staff' || context.isPlatformAdmin
        ? 'staff'
        : 'customer';

    // Validate state transition
    OrderStateMachine.validateTransition(order.status, input.status, actor);

    // Handle cancellations: enqueue inventory release job (safer than direct release)
    if (input.status === 'cancelled' && order.status !== 'cancelled') {
      const items = await this.orderItemRepo.getByOrderId(
        context.tenantId,
        orderId
      );

      // Only release if order was paid/confirmed (inventory was reserved)
      if (order.status === 'paid' || order.status === 'confirmed') {
        // Enqueue inventory release job (idempotent, retry-safe)
        await this.jobService.enqueueJob({
          jobType: 'release_inventory_on_order_cancel',
          payload: {
            orderId,
            reason: 'order_cancelled',
            items: items.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
            })),
          },
          tenantId: context.tenantId,
          maxAttempts: 3,
        });

        this.logger.info('Inventory release job enqueued', {
          tenantId: context.tenantId,
          orderId,
        });
      }
    }

    // Update order status
    const updatedOrder = await this.orderRepo.updateStatus(
      context.tenantId,
      orderId,
      input.status
    );

    // Log event
    await this.eventService.appendEvent({
      tenantId: context.tenantId,
      orderId,
      eventType: 'status_changed',
      fromStatus: order.status,
      toStatus: input.status,
      actorId: context.userId || 'system',
      meta: {
        reason: input.reason,
      },
    });

    this.logger.info('Order status updated', {
      tenantId: context.tenantId,
      orderId,
      fromStatus: order.status,
      toStatus: input.status,
    });

    return updatedOrder;
  }
}

