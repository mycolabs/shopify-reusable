/**
 * Platform daily metrics repository - data access layer for platform_daily_metrics collection
 * Stores aggregated platform-wide metrics
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { PlatformDailyMetrics } from '../types';

export class AppwritePlatformDailyMetricsRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.PLATFORM_DAILY_METRICS;

  /**
   * Get or create platform metrics for date
   */
  async getOrCreate(dateKey: string): Promise<PlatformDailyMetrics> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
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
        dateKey,
        totalTenants: 0,
        activeTenants: 0,
        totalOrders: 0,
        totalRevenue: 0,
        updatedAt: new Date().toISOString(),
      },
      [
        // Platform admin only
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
      ]
    );

    return this.mapToMetrics(document);
  }

  /**
   * Update platform metrics
   */
  async update(
    dateKey: string,
    updates: {
      totalTenants?: number;
      activeTenants?: number;
      totalOrders?: number;
      totalRevenue?: number;
    }
  ): Promise<PlatformDailyMetrics> {
    const metrics = await this.getOrCreate(dateKey);

    const updateData: Record<string, unknown> = {
      ...updates,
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
    startDate: string,
    endDate: string
  ): Promise<PlatformDailyMetrics[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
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
   * Map Appwrite document to PlatformDailyMetrics entity
   */
  private mapToMetrics(document: any): PlatformDailyMetrics {
    return {
      $id: document.$id,
      dateKey: document.dateKey,
      totalTenants: document.totalTenants || 0,
      activeTenants: document.activeTenants || 0,
      totalOrders: document.totalOrders || 0,
      totalRevenue: document.totalRevenue || 0,
      updatedAt: document.updatedAt,
    };
  }
}

