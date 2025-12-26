/**
 * Cart item repository - data access layer for cart_items collection
 * Enforces tenant isolation at the repository level
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { CartItem } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteCartItemRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.CART_ITEMS;

  /**
   * Create a new cart item
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    cartId: string;
    productId: string;
    variantId: string | null;
    quantity: number;
    unitPrice: number;
  }): Promise<CartItem> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        cartId: data.cartId,
        productId: data.productId,
        variantId: data.variantId,
        quantity: data.quantity,
        unitPrice: data.unitPrice,
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Public read/write for guest carts
        `read("any")`,
        `write("any")`,
        // Owner/staff can read/write
        `read("role:owner")`,
        `write("role:owner")`,
        `read("role:staff")`,
        `write("role:staff")`,
      ]
    );

    return this.mapToCartItem(document);
  }

  /**
   * Get cart item by ID
   * ALWAYS filters by tenantId for security
   */
  async getById(tenantId: string, itemId: string): Promise<CartItem | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('$id', itemId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToCartItem(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get cart items by cart ID
   * ALWAYS filters by tenantId
   */
  async getByCartId(tenantId: string, cartId: string): Promise<CartItem[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('cartId', cartId),
        ]
      );

      return result.documents.map((doc) => this.mapToCartItem(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Get cart item by cart and product/variant
   * Used to check if item already exists in cart
   */
  async getByCartAndProduct(
    tenantId: string,
    cartId: string,
    productId: string,
    variantId: string | null
  ): Promise<CartItem | null> {
    try {
      const queries: string[] = [
        Query.equal('tenantId', tenantId),
        Query.equal('cartId', cartId),
        Query.equal('productId', productId),
      ];

      if (variantId === null) {
        queries.push(Query.isNull('variantId'));
      } else {
        queries.push(Query.equal('variantId', variantId));
      }

      queries.push(Query.limit(1));

      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        queries
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToCartItem(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Update cart item quantity
   * ALWAYS validates tenantId matches
   */
  async updateQuantity(
    tenantId: string,
    itemId: string,
    quantity: number
  ): Promise<CartItem> {
    const item = await this.getById(tenantId, itemId);
    if (!item) {
      throw new NotFoundError(`Cart item ${itemId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      item.$id,
      {
        quantity,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToCartItem(document);
  }

  /**
   * Delete cart item
   * ALWAYS validates tenantId matches
   */
  async delete(tenantId: string, itemId: string): Promise<void> {
    const item = await this.getById(tenantId, itemId);
    if (!item) {
      throw new NotFoundError(`Cart item ${itemId} not found`);
    }

    await this.db.deleteDocument(
      this.projectId,
      this.collectionId,
      item.$id
    );
  }

  /**
   * Delete all items in a cart
   * ALWAYS validates tenantId matches
   */
  async deleteByCartId(tenantId: string, cartId: string): Promise<void> {
    const items = await this.getByCartId(tenantId, cartId);
    
    // Delete each item
    await Promise.all(
      items.map((item) =>
        this.db.deleteDocument(this.projectId, this.collectionId, item.$id)
      )
    );
  }

  /**
   * Map Appwrite document to CartItem entity
   */
  private mapToCartItem(document: any): CartItem {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      cartId: document.cartId,
      productId: document.productId,
      variantId: document.variantId || null,
      quantity: document.quantity,
      unitPrice: document.unitPrice,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

