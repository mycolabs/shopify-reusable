/**
 * Order item repository - data access layer for order_items collection
 * Enforces tenant isolation at the repository level
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { OrderItem } from '../types';

export class AppwriteOrderItemRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.ORDER_ITEMS;

  /**
   * Create order items (batch)
   * ALWAYS sets tenantId from context
   */
  async createMany(items: {
    tenantId: string;
    orderId: string;
    productId: string;
    variantId: string | null;
    titleSnapshot: string;
    skuSnapshot: string;
    unitPriceSnapshot: number;
    quantity: number;
    lineTotal: number;
  }[]): Promise<OrderItem[]> {
    const createdItems: OrderItem[] = [];

    for (const item of items) {
      const document = await this.db.createDocument(
        this.projectId,
        this.collectionId,
        'unique()',
        {
          tenantId: item.tenantId,
          orderId: item.orderId,
          productId: item.productId,
          variantId: item.variantId,
          titleSnapshot: item.titleSnapshot,
          skuSnapshot: item.skuSnapshot,
          unitPriceSnapshot: item.unitPriceSnapshot,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          createdAt: new Date().toISOString(),
        },
        [
          // Tenant-scoped permissions
          `read("tenant:${item.tenantId}")`,
          `write("tenant:${item.tenantId}")`,
          // Owner/staff can read/write
          `read("role:owner")`,
          `write("role:owner")`,
          `read("role:staff")`,
          `write("role:staff")`,
        ]
      );

      createdItems.push(this.mapToOrderItem(document));
    }

    return createdItems;
  }

  /**
   * Get order items by order ID
   * ALWAYS filters by tenantId
   */
  async getByOrderId(tenantId: string, orderId: string): Promise<OrderItem[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('orderId', orderId),
        ]
      );

      return result.documents.map((doc) => this.mapToOrderItem(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to OrderItem entity
   */
  private mapToOrderItem(document: any): OrderItem {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      orderId: document.orderId,
      productId: document.productId,
      variantId: document.variantId || null,
      titleSnapshot: document.titleSnapshot,
      skuSnapshot: document.skuSnapshot,
      unitPriceSnapshot: document.unitPriceSnapshot,
      quantity: document.quantity,
      lineTotal: document.lineTotal,
      createdAt: document.createdAt,
    };
  }
}

