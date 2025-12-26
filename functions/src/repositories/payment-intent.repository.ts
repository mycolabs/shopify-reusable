/**
 * Payment intent repository - data access layer for payment_intents collection
 * Handles idempotency for payment processing
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { PaymentIntent, PaymentIntentStatus } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwritePaymentIntentRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.PAYMENT_INTENTS;

  /**
   * Create payment intent
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    orderId: string;
    provider: string | null;
    amount: number;
    currency: string;
    status: PaymentIntentStatus;
    idempotencyKey: string;
  }): Promise<PaymentIntent> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        orderId: data.orderId,
        provider: data.provider,
        amount: data.amount,
        currency: data.currency,
        status: data.status,
        idempotencyKey: data.idempotencyKey,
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
        // NO public read - payment intents are private
      ]
    );

    return this.mapToPaymentIntent(document);
  }

  /**
   * Get payment intent by idempotency key
   * Used for idempotency check
   */
  async getByIdempotencyKey(
    tenantId: string,
    idempotencyKey: string
  ): Promise<PaymentIntent | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('idempotencyKey', idempotencyKey),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToPaymentIntent(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get payment intent by order ID
   */
  async getByOrderId(tenantId: string, orderId: string): Promise<PaymentIntent | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('orderId', orderId),
          Query.limit(1),
          Query.orderDesc('createdAt'),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToPaymentIntent(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Update payment intent status
   */
  async updateStatus(
    tenantId: string,
    paymentIntentId: string,
    status: PaymentIntentStatus
  ): Promise<PaymentIntent> {
    const paymentIntent = await this.getById(tenantId, paymentIntentId);
    if (!paymentIntent) {
      throw new NotFoundError(`Payment intent ${paymentIntentId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      paymentIntent.$id,
      {
        status,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToPaymentIntent(document);
  }

  /**
   * Get payment intent by ID
   */
  private async getById(tenantId: string, paymentIntentId: string): Promise<PaymentIntent | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('$id', paymentIntentId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToPaymentIntent(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to PaymentIntent entity
   */
  private mapToPaymentIntent(document: any): PaymentIntent {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      orderId: document.orderId,
      provider: document.provider,
      amount: document.amount,
      currency: document.currency,
      status: document.status,
      idempotencyKey: document.idempotencyKey,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

