/**
 * Usage counter repository - data access layer for usage_counters collection
 * Server-only writes, enforces tenant isolation
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { UsageCounter } from '../types';

export class AppwriteUsageCounterRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.USAGE_COUNTERS;

  /**
   * Get or create usage counter for tenant and date
   * ALWAYS filters by tenantId
   */
  async getOrCreate(
    tenantId: string,
    dateKey: string
  ): Promise<UsageCounter> {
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
        return this.mapToUsageCounter(result.documents[0]);
      }
    } catch (error) {
      // Continue to create if not found
    }

    // Create new counter
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId,
        dateKey,
        ordersCreated: 0,
        productsActive: 0,
        storageUsedMB: 0,
        updatedAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${tenantId}")`,
        `write("tenant:${tenantId}")`,
        // Platform admin can read/write
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
        // Owner can read their usage
        `read("role:owner")`,
      ]
    );

    return this.mapToUsageCounter(document);
  }

  /**
   * Increment counter field
   */
  async increment(
    tenantId: string,
    dateKey: string,
    field: 'ordersCreated' | 'productsActive' | 'storageUsedMB',
    value: number
  ): Promise<UsageCounter> {
    const counter = await this.getOrCreate(tenantId, dateKey);

    const currentValue = counter[field] || 0;
    const newValue = currentValue + value;

    const updateData: Record<string, unknown> = {
      [field]: newValue,
      updatedAt: new Date().toISOString(),
    };

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      counter.$id,
      updateData
    );

    return this.mapToUsageCounter(document);
  }

  /**
   * Set counter field value
   */
  async set(
    tenantId: string,
    dateKey: string,
    field: 'ordersCreated' | 'productsActive' | 'storageUsedMB',
    value: number
  ): Promise<UsageCounter> {
    const counter = await this.getOrCreate(tenantId, dateKey);

    const updateData: Record<string, unknown> = {
      [field]: value,
      updatedAt: new Date().toISOString(),
    };

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      counter.$id,
      updateData
    );

    return this.mapToUsageCounter(document);
  }

  /**
   * Get usage counter for tenant and date
   */
  async get(tenantId: string, dateKey: string): Promise<UsageCounter | null> {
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

      return this.mapToUsageCounter(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to UsageCounter entity
   */
  private mapToUsageCounter(document: any): UsageCounter {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      dateKey: document.dateKey,
      ordersCreated: document.ordersCreated || 0,
      productsActive: document.productsActive || 0,
      storageUsedMB: document.storageUsedMB || 0,
      updatedAt: document.updatedAt,
    };
  }
}

