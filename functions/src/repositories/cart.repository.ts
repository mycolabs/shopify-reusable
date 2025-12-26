/**
 * Cart repository - data access layer for carts collection
 * Enforces tenant isolation at the repository level
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Cart, CartStatus } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteCartRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.CARTS;

  /**
   * Create a new cart
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    userId: string | null;
    status?: CartStatus;
  }): Promise<Cart> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        userId: data.userId,
        status: data.status || 'active',
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Public read/write for guest carts (session-based)
        // Note: In production, you might want more restrictive permissions
        `read("any")`,
        `write("any")`,
        // Owner/staff can read/write
        `read("role:owner")`,
        `write("role:owner")`,
        `read("role:staff")`,
        `write("role:staff")`,
      ]
    );

    return this.mapToCart(document);
  }

  /**
   * Get cart by ID
   * ALWAYS filters by tenantId for security
   */
  async getById(tenantId: string, cartId: string): Promise<Cart | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('$id', cartId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToCart(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get active cart for user (or guest)
   * ALWAYS filters by tenantId
   */
  async getActiveCartByUser(
    tenantId: string,
    userId: string | null
  ): Promise<Cart | null> {
    try {
      const queries: string[] = [
        Query.equal('tenantId', tenantId),
        Query.equal('status', 'active'),
      ];

      if (userId === null) {
        // Guest cart: userId is null
        queries.push(Query.isNull('userId'));
      } else {
        // User cart: userId matches
        queries.push(Query.equal('userId', userId));
      }

      queries.push(Query.limit(1));
      queries.push(Query.orderDesc('createdAt')); // Get most recent

      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        queries
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToCart(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Update cart status
   * ALWAYS validates tenantId matches
   */
  async updateStatus(
    tenantId: string,
    cartId: string,
    status: CartStatus
  ): Promise<Cart> {
    const cart = await this.getById(tenantId, cartId);
    if (!cart) {
      throw new NotFoundError(`Cart ${cartId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      cart.$id,
      {
        status,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToCart(document);
  }

  /**
   * Update cart userId (for guest → user merge)
   * ALWAYS validates tenantId matches
   */
  async updateUserId(
    tenantId: string,
    cartId: string,
    userId: string
  ): Promise<Cart> {
    const cart = await this.getById(tenantId, cartId);
    if (!cart) {
      throw new NotFoundError(`Cart ${cartId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      cart.$id,
      {
        userId,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToCart(document);
  }

  /**
   * Map Appwrite document to Cart entity
   */
  private mapToCart(document: any): Cart {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      userId: document.userId || null,
      status: document.status,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

