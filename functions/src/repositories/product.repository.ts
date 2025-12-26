/**
 * Product repository - data access layer for products collection
 * Enforces tenant isolation at the repository level
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Product, ProductStatus } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteProductRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.PRODUCTS;

  /**
   * Create a new product
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    title: string;
    description: string;
    slug: string;
    basePrice: number;
    currency: string;
    costPrice?: number;
    internalNotes?: string;
    status: ProductStatus;
  }): Promise<Product> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        title: data.title,
        description: data.description,
        slug: data.slug,
        status: data.status,
        hasVariants: false, // Will be updated when variants are added
        basePrice: data.basePrice,
        currency: data.currency,
        costPrice: data.costPrice,
        internalNotes: data.internalNotes,
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Public read for active products (storefront)
        `read("any")`,
        // Owner/staff can read/write
        `read("role:owner")`,
        `write("role:owner")`,
        `read("role:staff")`,
        `write("role:staff")`,
      ]
    );

    return this.mapToProduct(document);
  }

  /**
   * Get product by ID
   * ALWAYS filters by tenantId for security
   */
  async getById(tenantId: string, productId: string): Promise<Product | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('$id', productId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToProduct(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get product by slug
   * Used for public storefront access
   * ALWAYS filters by tenantId
   */
  async getBySlug(tenantId: string, slug: string): Promise<Product | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('slug', slug),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToProduct(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * List products for a tenant
   * ALWAYS filters by tenantId
   * Optionally filters by status
   */
  async listByTenant(
    tenantId: string,
    options: {
      status?: ProductStatus;
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<Product[]> {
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

      return result.documents.map((doc) => this.mapToProduct(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Update product
   * ALWAYS validates tenantId matches
   */
  async update(
    tenantId: string,
    productId: string,
    updates: Partial<{
      title: string;
      description: string;
      slug: string;
      basePrice: number;
      currency: string;
      costPrice: number;
      internalNotes: string;
      status: ProductStatus;
      hasVariants: boolean;
    }>
  ): Promise<Product> {
    const product = await this.getById(tenantId, productId);
    if (!product) {
      throw new NotFoundError(`Product ${productId} not found`);
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    if (updates.title !== undefined) updateData.title = updates.title;
    if (updates.description !== undefined) updateData.description = updates.description;
    if (updates.slug !== undefined) updateData.slug = updates.slug;
    if (updates.basePrice !== undefined) updateData.basePrice = updates.basePrice;
    if (updates.currency !== undefined) updateData.currency = updates.currency;
    if (updates.costPrice !== undefined) updateData.costPrice = updates.costPrice;
    if (updates.internalNotes !== undefined) updateData.internalNotes = updates.internalNotes;
    if (updates.status !== undefined) updateData.status = updates.status;
    if (updates.hasVariants !== undefined) updateData.hasVariants = updates.hasVariants;

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      product.$id,
      updateData
    );

    return this.mapToProduct(document);
  }

  /**
   * Archive product (soft delete)
   * ALWAYS validates tenantId matches
   */
  async archive(tenantId: string, productId: string): Promise<Product> {
    return this.update(tenantId, productId, { status: 'archived' });
  }

  /**
   * Check if slug is available for tenant
   */
  async isSlugAvailable(tenantId: string, slug: string, excludeProductId?: string): Promise<boolean> {
    const existing = await this.getBySlug(tenantId, slug);
    if (!existing) {
      return true;
    }
    // If excluding a product ID (for updates), allow if it's the same product
    if (excludeProductId && existing.$id === excludeProductId) {
      return true;
    }
    return false;
  }

  /**
   * Map Appwrite document to Product entity
   */
  private mapToProduct(document: any): Product {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      title: document.title,
      description: document.description || '',
      slug: document.slug,
      status: document.status,
      hasVariants: document.hasVariants || false,
      basePrice: document.basePrice,
      currency: document.currency,
      costPrice: document.costPrice,
      internalNotes: document.internalNotes,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

