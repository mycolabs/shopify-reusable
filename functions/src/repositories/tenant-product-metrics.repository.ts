/**
 * Tenant product metrics repository - data access layer for tenant_product_metrics collection
 * Stores aggregated product metrics per tenant
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { TenantProductMetrics } from '../types';

export class AppwriteTenantProductMetricsRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.TENANT_PRODUCT_METRICS;

  /**
   * Get or create product metrics for tenant, product, and date
   */
  async getOrCreate(
    tenantId: string,
    productId: string,
    dateKey: string
  ): Promise<TenantProductMetrics> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('productId', productId),
          Query.equal('dateKey', dateKey),
          Query.limit(1),
        ]
      );

      if (result.documents.length > 0) {
        return this.mapToMetrics(result.documents[0]);
      }
    } catch (error) {
      // Continue to create if not found
    }

    // Create new metrics
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId,
        productId,
        dateKey,
        views: 0,
        addToCart: 0,
        purchases: 0,
        updatedAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${tenantId}")`,
        `write("tenant:${tenantId}")`,
        // Platform admin can read/write
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
        // Owner can read their metrics
        `read("role:owner")`,
      ]
    );

    return this.mapToMetrics(document);
  }

  /**
   * Increment metric field
   */
  async increment(
    tenantId: string,
    productId: string,
    dateKey: string,
    field: 'views' | 'addToCart' | 'purchases',
    value: number = 1
  ): Promise<TenantProductMetrics> {
    const metrics = await this.getOrCreate(tenantId, productId, dateKey);

    const currentValue = metrics[field] || 0;
    const newValue = currentValue + value;

    const updateData: Record<string, unknown> = {
      [field]: newValue,
      updatedAt: new Date().toISOString(),
    };

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      metrics.$id,
      updateData
    );

    return this.mapToMetrics(document);
  }

  /**
   * Get top products by purchases for date range
   */
  async getTopProducts(
    tenantId: string,
    startDate: string,
    endDate: string,
    limit: number = 10
  ): Promise<TenantProductMetrics[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.greaterThanEqual('dateKey', startDate),
          Query.lessThanEqual('dateKey', endDate),
          Query.orderDesc('purchases'),
          Query.limit(limit),
        ]
      );

      return result.documents.map((doc) => this.mapToMetrics(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to TenantProductMetrics entity
   */
  private mapToMetrics(document: any): TenantProductMetrics {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      productId: document.productId,
      dateKey: document.dateKey,
      views: document.views || 0,
      addToCart: document.addToCart || 0,
      purchases: document.purchases || 0,
      updatedAt: document.updatedAt,
    };
  }
}

