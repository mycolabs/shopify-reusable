/**
 * Payment repository - data access layer for payments collection
 * Enforces tenant isolation at the repository level
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Payment, PaymentStatus, PaymentProvider } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwritePaymentRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.PAYMENTS;

  /**
   * Create a new payment record
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    orderId: string;
    provider: PaymentProvider;
    providerPaymentId: string;
    providerOrderId: string;
    amount: number;
    currency: string;
    status: PaymentStatus;
  }): Promise<Payment> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        orderId: data.orderId,
        provider: data.provider,
        providerPaymentId: data.providerPaymentId,
        providerOrderId: data.providerOrderId,
        amount: data.amount,
        currency: data.currency,
        status: data.status,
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
        // NO public read - payments are private
      ]
    );

    return this.mapToPayment(document);
  }

  /**
   * Get payment by ID
   * ALWAYS filters by tenantId for security
   */
  async getById(tenantId: string, paymentId: string): Promise<Payment | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('$id', paymentId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToPayment(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get payment by order ID
   * ALWAYS filters by tenantId
   */
  async getByOrderId(tenantId: string, orderId: string): Promise<Payment | null> {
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

      return this.mapToPayment(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get payment by provider order ID
   * Used for webhook processing
   */
  async getByProviderOrderId(
    tenantId: string,
    provider: PaymentProvider,
    providerOrderId: string
  ): Promise<Payment | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('provider', provider),
          Query.equal('providerOrderId', providerOrderId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToPayment(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get payment by provider payment ID
   * Used for webhook processing
   */
  async getByProviderPaymentId(
    tenantId: string,
    provider: PaymentProvider,
    providerPaymentId: string
  ): Promise<Payment | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('provider', provider),
          Query.equal('providerPaymentId', providerPaymentId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToPayment(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Update payment status
   * ALWAYS validates tenantId matches
   */
  async updateStatus(
    tenantId: string,
    paymentId: string,
    status: PaymentStatus
  ): Promise<Payment> {
    const payment = await this.getById(tenantId, paymentId);
    if (!payment) {
      throw new NotFoundError(`Payment ${paymentId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      payment.$id,
      {
        status,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToPayment(document);
  }

  /**
   * Map Appwrite document to Payment entity
   */
  private mapToPayment(document: any): Payment {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      orderId: document.orderId,
      provider: document.provider,
      providerPaymentId: document.providerPaymentId,
      providerOrderId: document.providerOrderId,
      amount: document.amount,
      currency: document.currency,
      status: document.status,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

