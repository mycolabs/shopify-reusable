/**
 * Product variant repository - data access layer for product_variants collection
 * Enforces tenant isolation at the repository level
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { ProductVariant } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteVariantRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.PRODUCT_VARIANTS;

  /**
   * Create a new variant
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    productId: string;
    sku: string;
    price: number;
    inventoryQty: number;
    attributes: Record<string, string>;
  }): Promise<ProductVariant> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        productId: data.productId,
        sku: data.sku,
        price: data.price,
        inventoryQty: data.inventoryQty,
        attributes: data.attributes,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Public read for active variants (storefront)
        `read("any")`,
        // Owner/staff can read/write
        `read("role:owner")`,
        `write("role:owner")`,
        `read("role:staff")`,
        `write("role:staff")`,
      ]
    );

    return this.mapToVariant(document);
  }

  /**
   * Get variant by ID
   * ALWAYS filters by tenantId for security
   */
  async getById(tenantId: string, variantId: string): Promise<ProductVariant | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('$id', variantId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToVariant(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get variants by product ID
   * ALWAYS filters by tenantId
   */
  async getByProductId(tenantId: string, productId: string): Promise<ProductVariant[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('productId', productId),
        ]
      );

      return result.documents.map((doc) => this.mapToVariant(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Get active variants by product ID (for public catalog)
   * ALWAYS filters by tenantId
   */
  async getActiveByProductId(tenantId: string, productId: string): Promise<ProductVariant[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('productId', productId),
          Query.equal('isActive', true),
        ]
      );

      return result.documents.map((doc) => this.mapToVariant(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Update variant
   * ALWAYS validates tenantId matches
   */
  async update(
    tenantId: string,
    variantId: string,
    updates: Partial<{
      sku: string;
      price: number;
      inventoryQty: number;
      attributes: Record<string, string>;
      isActive: boolean;
    }>
  ): Promise<ProductVariant> {
    const variant = await this.getById(tenantId, variantId);
    if (!variant) {
      throw new NotFoundError(`Variant ${variantId} not found`);
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    if (updates.sku !== undefined) updateData.sku = updates.sku;
    if (updates.price !== undefined) updateData.price = updates.price;
    if (updates.inventoryQty !== undefined) updateData.inventoryQty = updates.inventoryQty;
    if (updates.attributes !== undefined) updateData.attributes = updates.attributes;
    if (updates.isActive !== undefined) updateData.isActive = updates.isActive;

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      variant.$id,
      updateData
    );

    return this.mapToVariant(document);
  }

  /**
   * Check if SKU is available for tenant
   */
  async isSkuAvailable(tenantId: string, sku: string, excludeVariantId?: string): Promise<boolean> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('sku', sku),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return true;
      }

      // If excluding a variant ID (for updates), allow if it's the same variant
      if (excludeVariantId && result.documents[0].$id === excludeVariantId) {
        return true;
      }

      return false;
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return true;
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to ProductVariant entity
   */
  private mapToVariant(document: any): ProductVariant {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      productId: document.productId,
      sku: document.sku,
      price: document.price,
      inventoryQty: document.inventoryQty,
      attributes: document.attributes || {},
      isActive: document.isActive !== false,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

