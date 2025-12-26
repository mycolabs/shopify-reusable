/**
 * Payment event repository - data access layer for payment_events collection
 * Append-only audit log for payment events
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { PaymentEvent, PaymentProvider } from '../types';

export class AppwritePaymentEventRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.PAYMENT_EVENTS;

  /**
   * Create payment event (append-only)
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    provider: PaymentProvider;
    providerEventId: string;
    orderId: string | null;
    paymentId: string | null;
    eventType: string;
    rawPayload: Record<string, unknown>;
    signatureValid: boolean;
  }): Promise<PaymentEvent> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        provider: data.provider,
        providerEventId: data.providerEventId,
        orderId: data.orderId,
        paymentId: data.paymentId,
        eventType: data.eventType,
        rawPayload: data.rawPayload,
        signatureValid: data.signatureValid,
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
        // NO public read - payment events are private
      ]
    );

    return this.mapToPaymentEvent(document);
  }

  /**
   * Get payment events by order ID
   * ALWAYS filters by tenantId
   */
  async getByOrderId(tenantId: string, orderId: string): Promise<PaymentEvent[]> {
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

      return result.documents.map((doc) => this.mapToPaymentEvent(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to PaymentEvent entity
   */
  private mapToPaymentEvent(document: any): PaymentEvent {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      provider: document.provider,
      providerEventId: document.providerEventId,
      orderId: document.orderId || null,
      paymentId: document.paymentId || null,
      eventType: document.eventType,
      rawPayload: document.rawPayload || {},
      signatureValid: document.signatureValid !== false,
      createdAt: document.createdAt,
    };
  }
}

