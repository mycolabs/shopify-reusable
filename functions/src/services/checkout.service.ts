/**
 * Checkout Service - orchestrates cart to order conversion
 * Handles idempotency, inventory protection, and order creation
 */

import {
  Order,
  OrderWithItems,
  CheckoutInput,
  CartWithItems,
  PaymentIntent,
} from '../types';
import { AppwriteCartRepository } from '../repositories/cart.repository';
import { AppwriteOrderRepository } from '../repositories/order.repository';
import { AppwriteOrderItemRepository } from '../repositories/order-item.repository';
import { AppwritePaymentIntentRepository } from '../repositories/payment-intent.repository';
import { PricingService } from './pricing.service';
import { InventoryProtectionService } from './inventory-protection.service';
import { OrderEventService } from './order-event.service';
import { CartService } from './cart.service';
import { UsageService } from './usage.service';
import { AnalyticsIngestService } from './analytics-ingest.service';
import { TenantContext } from '../types';
import { ValidationError, NotFoundError, ConflictError } from '../utils/errors';
import { Logger } from '../utils/logger';
import { generateOrderNumber } from '../utils/order-number';

export class CheckoutService {
  private cartRepo: AppwriteCartRepository;
  private orderRepo: AppwriteOrderRepository;
  private orderItemRepo: AppwriteOrderItemRepository;
  private paymentIntentRepo: AppwritePaymentIntentRepository;
  private pricingService: PricingService;
  private inventoryService: InventoryProtectionService;
  private eventService: OrderEventService;
  private cartService: CartService;
  private usageService: UsageService;
  private analyticsIngest: AnalyticsIngestService;
  private logger: Logger;

  constructor() {
    this.cartRepo = new AppwriteCartRepository();
    this.orderRepo = new AppwriteOrderRepository();
    this.orderItemRepo = new AppwriteOrderItemRepository();
    this.paymentIntentRepo = new AppwritePaymentIntentRepository();
    this.pricingService = new PricingService();
    this.inventoryService = new InventoryProtectionService();
    this.eventService = new OrderEventService();
    this.cartService = new CartService();
    this.usageService = new UsageService();
    this.analyticsIngest = new AnalyticsIngestService();
    this.logger = new Logger();
  }

  /**
   * Checkout from cart (idempotent)
   * 
   * Flow:
   * 1. Check idempotency (if payment intent exists, return existing order)
   * 2. Validate cart
   * 3. Reserve inventory
   * 4. Create order
   * 5. Create order items
   * 6. Create payment intent
   * 7. Mark cart as converted
   * 8. Log events
   * 
   * @throws ValidationError if cart invalid or inventory insufficient
   * @throws ConflictError if idempotency key already used
   */
  async checkoutFromCart(
    input: CheckoutInput,
    context: TenantContext
  ): Promise<OrderWithItems> {
    this.logger.info('Starting checkout', {
      tenantId: context.tenantId,
      userId: context.userId,
      cartId: input.cartId,
      idempotencyKey: input.idempotencyKey,
    });

    // Idempotency check: Look for existing payment intent
    const existingPaymentIntent = await this.paymentIntentRepo.getByIdempotencyKey(
      context.tenantId,
      input.idempotencyKey
    );

    if (existingPaymentIntent) {
      // Return existing order (idempotent)
      this.logger.info('Idempotent checkout - returning existing order', {
        tenantId: context.tenantId,
        orderId: existingPaymentIntent.orderId,
        idempotencyKey: input.idempotencyKey,
      });

      const order = await this.orderRepo.getById(
        context.tenantId,
        existingPaymentIntent.orderId
      );
      if (!order) {
        throw new NotFoundError('Order not found for existing payment intent');
      }

      const items = await this.orderItemRepo.getByOrderId(
        context.tenantId,
        order.$id
      );

      return {
        order,
        items,
        paymentIntent: existingPaymentIntent,
      };
    }

    // Validate cart exists and belongs to tenant/user
    const cartWithItems = await this.cartService.getCartWithItems(
      input.cartId,
      context
    );

    if (!cartWithItems || cartWithItems.items.length === 0) {
      throw new ValidationError('Cart is empty or not found');
    }

    // Validate cart is active
    if (cartWithItems.cart.status !== 'active') {
      throw new ValidationError(`Cart is not active (status: ${cartWithItems.cart.status})`);
    }

    // Validate user matches (if authenticated)
    if (context.userId && cartWithItems.cart.userId !== context.userId) {
      throw new ValidationError('Cart does not belong to user');
    }

    // Snapshot line items
    const orderItems = await this.pricingService.snapshotLineItems(
      context.tenantId,
      cartWithItems.items
    );

    // Compute totals
    const totals = this.pricingService.computeTotals(cartWithItems.items, {
      shippingFee: input.shippingFee,
      tax: input.tax,
      discountTotal: input.discountTotal,
    });

    // Enforce plan limit: maxOrdersPerDay
    const currentUsage = await this.usageService.getCurrentUsage(context.tenantId);
    const { enforcePlanLimit } = await import('../middleware/enforcement');
    await enforcePlanLimit(
      context.tenantId,
      'maxOrdersPerDay',
      currentUsage.ordersCreated,
      1
    );

    // Reserve inventory (atomic operation)
    try {
      await this.inventoryService.reserveOrDeductInventory(
        context.tenantId,
        orderItems,
        context.userId || 'system',
        '' // orderId not yet created
      );
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error; // Re-throw inventory errors
      }
      throw error;
    }

    // Generate order number
    const orderNumber = generateOrderNumber(context.tenantId);

    // Create order
    const order = await this.orderRepo.create({
      tenantId: context.tenantId,
      orderNumber,
      userId: cartWithItems.cart.userId || context.userId || '',
      status: 'created',
      currency: 'USD', // TODO: Get from tenant settings
      subtotal: totals.subtotal,
      tax: totals.tax,
      shippingFee: totals.shippingFee,
      discountTotal: totals.discountTotal,
      grandTotal: totals.grandTotal,
      paymentStatus: 'unpaid',
      fulfillmentStatus: 'unfulfilled',
      shippingAddress: input.shippingAddress,
      billingAddress: input.billingAddress,
    });

    // Create order items
    const createdItems = await this.orderItemRepo.createMany(
      orderItems.map((item) => ({
        ...item,
        orderId: order.$id,
      }))
    );

    // Create payment intent
    const paymentIntent = await this.paymentIntentRepo.create({
      tenantId: context.tenantId,
      orderId: order.$id,
      provider: null, // Phase 4: No payment provider yet
      amount: totals.grandTotal,
      currency: 'USD',
      status: 'created',
      idempotencyKey: input.idempotencyKey,
    });

    // Mark cart as converted
    await this.cartRepo.updateStatus(
      context.tenantId,
      input.cartId,
      'converted'
    );

    // Increment usage counter
    await this.usageService.incrementCounter(context.tenantId, 'ordersCreated', 1);

    // Log order creation event
    await this.eventService.appendEvent({
      tenantId: context.tenantId,
      orderId: order.$id,
      eventType: 'order_created',
      fromStatus: null,
      toStatus: 'created',
      actorId: context.userId || 'system',
      meta: {
        cartId: input.cartId,
        orderNumber,
      },
    });

    // Record analytics event (non-blocking)
    this.analyticsIngest.recordEvent({
      eventType: 'order.created',
      tenantId: context.tenantId,
      entityType: 'order',
      entityId: order.$id,
      meta: {
        orderNumber,
        amount: totals.grandTotal,
        currency: order.currency,
        itemCount: createdItems.length,
      },
    }).catch((error) => {
      // Don't fail checkout if analytics fails
      this.logger.warn('Failed to record analytics event', {
        error: error instanceof Error ? error.message : 'Unknown error',
        orderId: order.$id,
      });
    });

    this.logger.info('Checkout completed', {
      tenantId: context.tenantId,
      orderId: order.$id,
      orderNumber,
      userId: context.userId,
    });

    return {
      order,
      items: createdItems,
      paymentIntent,
    };
  }
}

