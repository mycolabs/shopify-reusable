/**
 * Order event repository - data access layer for order_events collection
 * Append-only audit log for order state changes
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { OrderEvent, OrderEventType } from '../types';

export class AppwriteOrderEventRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.ORDER_EVENTS;

  /**
   * Create order event (append-only)
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    orderId: string;
    eventType: OrderEventType;
    fromStatus: string | null;
    toStatus: string | null;
    actorId: string;
    meta: Record<string, unknown>;
  }): Promise<OrderEvent> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        orderId: data.orderId,
        eventType: data.eventType,
        fromStatus: data.fromStatus,
        toStatus: data.toStatus,
        actorId: data.actorId,
        meta: data.meta,
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Owner/staff can read/write
        `read("role:owner")`,
        `write("role:owner")`,
        `read("role:staff")`,
        `write("role:staff")`,
        // NO public read - order events are private
      ]
    );

    return this.mapToOrderEvent(document);
  }

  /**
   * Get order events by order ID
   * ALWAYS filters by tenantId
   */
  async getByOrderId(tenantId: string, orderId: string): Promise<OrderEvent[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('orderId', orderId),
          Query.orderAsc('createdAt'),
        ]
      );

      return result.documents.map((doc) => this.mapToOrderEvent(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to OrderEvent entity
   */
  private mapToOrderEvent(document: any): OrderEvent {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      orderId: document.orderId,
      eventType: document.eventType,
      fromStatus: document.fromStatus,
      toStatus: document.toStatus,
      actorId: document.actorId,
      meta: document.meta || {},
      createdAt: document.createdAt,
    };
  }
}

