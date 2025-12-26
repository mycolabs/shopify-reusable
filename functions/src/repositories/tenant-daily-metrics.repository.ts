/**
 * Tenant daily metrics repository - data access layer for tenant_daily_metrics collection
 * Stores aggregated daily metrics per tenant
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { TenantDailyMetrics } from '../types';

export class AppwriteTenantDailyMetricsRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.TENANT_DAILY_METRICS;

  /**
   * Get or create daily metrics for tenant and date
   */
  async getOrCreate(tenantId: string, dateKey: string): Promise<TenantDailyMetrics> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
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
        dateKey,
        ordersCount: 0,
        revenue: 0,
        refunds: 0,
        newCustomers: 0,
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
    dateKey: string,
    field: 'ordersCount' | 'newCustomers',
    value: number = 1
  ): Promise<TenantDailyMetrics> {
    const metrics = await this.getOrCreate(tenantId, dateKey);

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
   * Add to revenue or refunds
   */
  async addAmount(
    tenantId: string,
    dateKey: string,
    field: 'revenue' | 'refunds',
    amount: number
  ): Promise<TenantDailyMetrics> {
    const metrics = await this.getOrCreate(tenantId, dateKey);

    const currentValue = metrics[field] || 0;
    const newValue = currentValue + amount;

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
   * Get metrics for date range
   */
  async getByDateRange(
    tenantId: string,
    startDate: string,
    endDate: string
  ): Promise<TenantDailyMetrics[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.greaterThanEqual('dateKey', startDate),
          Query.lessThanEqual('dateKey', endDate),
          Query.orderAsc('dateKey'),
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
   * Get metrics for specific date
   */
  async getByDate(tenantId: string, dateKey: string): Promise<TenantDailyMetrics | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('dateKey', dateKey),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToMetrics(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to TenantDailyMetrics entity
   */
  private mapToMetrics(document: any): TenantDailyMetrics {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      dateKey: document.dateKey,
      ordersCount: document.ordersCount || 0,
      revenue: document.revenue || 0,
      refunds: document.refunds || 0,
      newCustomers: document.newCustomers || 0,
      updatedAt: document.updatedAt,
    };
  }
}

