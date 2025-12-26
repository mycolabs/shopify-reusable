/**
 * Pricing Service - calculates order totals and snapshots line items
 */

import { CartItem, OrderItem, Product, ProductVariant } from '../types';
import { AppwriteProductRepository } from '../repositories/product.repository';
import { AppwriteVariantRepository } from '../repositories/variant.repository';
import { NotFoundError } from '../utils/errors';

export interface PricingInputs {
  shippingFee?: number;
  tax?: number;
  discountTotal?: number;
}

export interface OrderTotals {
  subtotal: number;
  tax: number;
  shippingFee: number;
  discountTotal: number;
  grandTotal: number;
}

export class PricingService {
  private productRepo: AppwriteProductRepository;
  private variantRepo: AppwriteVariantRepository;

  constructor() {
    this.productRepo = new AppwriteProductRepository();
    this.variantRepo = new AppwriteVariantRepository();
  }

  /**
   * Compute order totals from cart items
   */
  computeTotals(
    cartItems: CartItem[],
    inputs: PricingInputs = {}
  ): OrderTotals {
    // Calculate subtotal from cart items
    const subtotal = cartItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );

    const shippingFee = inputs.shippingFee || 0;
    const tax = inputs.tax || 0;
    const discountTotal = inputs.discountTotal || 0;

    // Calculate grand total
    const grandTotal = subtotal + shippingFee + tax - discountTotal;

    return {
      subtotal,
      tax,
      shippingFee,
      discountTotal,
      grandTotal: Math.max(0, grandTotal), // Ensure non-negative
    };
  }

  /**
   * Snapshot line items from cart items
   * Fetches current product/variant data and creates order items
   */
  async snapshotLineItems(
    tenantId: string,
    cartItems: CartItem[]
  ): Promise<OrderItem[]> {
    const orderItems: OrderItem[] = [];

    for (const cartItem of cartItems) {
      // Get product for title snapshot
      const product = await this.productRepo.getById(tenantId, cartItem.productId);
      if (!product) {
        throw new NotFoundError(`Product ${cartItem.productId} not found`);
      }

      let skuSnapshot = '';
      let titleSnapshot = product.title;

      // Get variant for SKU snapshot if variant exists
      if (cartItem.variantId) {
        const variant = await this.variantRepo.getById(tenantId, cartItem.variantId);
        if (!variant) {
          throw new NotFoundError(`Variant ${cartItem.variantId} not found`);
        }
        skuSnapshot = variant.sku;
        // Optionally append variant attributes to title
        const attributes = Object.entries(variant.attributes)
          .map(([key, value]) => `${key}: ${value}`)
          .join(', ');
        if (attributes) {
          titleSnapshot = `${product.title} (${attributes})`;
        }
      }

      // Calculate line total
      const lineTotal = cartItem.unitPrice * cartItem.quantity;

      orderItems.push({
        $id: '', // Will be set by repository
        tenantId,
        orderId: '', // Will be set by repository
        productId: cartItem.productId,
        variantId: cartItem.variantId,
        titleSnapshot,
        skuSnapshot: skuSnapshot || 'N/A',
        unitPriceSnapshot: cartItem.unitPrice,
        quantity: cartItem.quantity,
        lineTotal,
        createdAt: new Date().toISOString(),
      });
    }

    return orderItems;
  }
}

