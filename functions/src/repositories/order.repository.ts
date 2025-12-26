/**
 * Order repository - data access layer for orders collection
 * Enforces tenant isolation at the repository level
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Order, OrderStatus } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteOrderRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.ORDERS;

  /**
   * Create a new order
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    orderNumber: string;
    userId: string;
    status: OrderStatus;
    currency: string;
    subtotal: number;
    tax: number;
    shippingFee: number;
    discountTotal: number;
    grandTotal: number;
    paymentStatus: string;
    fulfillmentStatus: string;
    shippingAddress: any;
    billingAddress: any;
  }): Promise<Order> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        orderNumber: data.orderNumber,
        userId: data.userId,
        status: data.status,
        currency: data.currency,
        subtotal: data.subtotal,
        tax: data.tax,
        shippingFee: data.shippingFee,
        discountTotal: data.discountTotal,
        grandTotal: data.grandTotal,
        paymentStatus: data.paymentStatus,
        fulfillmentStatus: data.fulfillmentStatus,
        shippingAddress: data.shippingAddress,
        billingAddress: data.billingAddress,
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Customer can read their own orders
        `read("user:${data.userId}")`,
        // Owner/staff can read/write
        `read("role:owner")`,
        `write("role:owner")`,
        `read("role:staff")`,
        `write("role:staff")`,
      ]
    );

    return this.mapToOrder(document);
  }

  /**
   * Get order by ID
   * ALWAYS filters by tenantId for security
   */
  async getById(tenantId: string, orderId: string): Promise<Order | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('$id', orderId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToOrder(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get order by order number
   * ALWAYS filters by tenantId
   */
  async getByOrderNumber(tenantId: string, orderNumber: string): Promise<Order | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('orderNumber', orderNumber),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToOrder(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get orders for customer (by userId)
   * ALWAYS filters by tenantId and userId
   */
  async getByCustomer(
    tenantId: string,
    userId: string,
    options: {
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<Order[]> {
    const queries: string[] = [
      Query.equal('tenantId', tenantId),
      Query.equal('userId', userId),
    ];

    if (options.limit) {
      queries.push(Query.limit(options.limit));
    }

    if (options.offset) {
      queries.push(Query.offset(options.offset));
    }

    queries.push(Query.orderDesc('createdAt'));

    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        queries
      );

      return result.documents.map((doc) => this.mapToOrder(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Get orders for staff (all tenant orders)
   * ALWAYS filters by tenantId
   */
  async getByTenant(
    tenantId: string,
    options: {
      status?: OrderStatus;
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<Order[]> {
    const queries: string[] = [Query.equal('tenantId', tenantId)];

    if (options.status) {
      queries.push(Query.equal('status', options.status));
    }

    if (options.limit) {
      queries.push(Query.limit(options.limit));
    }

    if (options.offset) {
      queries.push(Query.offset(options.offset));
    }

    queries.push(Query.orderDesc('createdAt'));

    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        queries
      );

      return result.documents.map((doc) => this.mapToOrder(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Update order status
   * ALWAYS validates tenantId matches
   */
  async updateStatus(
    tenantId: string,
    orderId: string,
    status: OrderStatus
  ): Promise<Order> {
    const order = await this.getById(tenantId, orderId);
    if (!order) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      order.$id,
      {
        status,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToOrder(document);
  }

  /**
   * Update payment status
   */
  async updatePaymentStatus(
    tenantId: string,
    orderId: string,
    paymentStatus: string
  ): Promise<Order> {
    const order = await this.getById(tenantId, orderId);
    if (!order) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      order.$id,
      {
        paymentStatus,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToOrder(document);
  }

  /**
   * Update fulfillment status
   */
  async updateFulfillmentStatus(
    tenantId: string,
    orderId: string,
    fulfillmentStatus: string
  ): Promise<Order> {
    const order = await this.getById(tenantId, orderId);
    if (!order) {
      throw new NotFoundError(`Order ${orderId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      order.$id,
      {
        fulfillmentStatus,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToOrder(document);
  }

  /**
   * Map Appwrite document to Order entity
   */
  private mapToOrder(document: any): Order {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      orderNumber: document.orderNumber,
      userId: document.userId,
      status: document.status,
      currency: document.currency,
      subtotal: document.subtotal,
      tax: document.tax,
      shippingFee: document.shippingFee,
      discountTotal: document.discountTotal,
      grandTotal: document.grandTotal,
      paymentStatus: document.paymentStatus,
      fulfillmentStatus: document.fulfillmentStatus,
      shippingAddress: document.shippingAddress,
      billingAddress: document.billingAddress,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

