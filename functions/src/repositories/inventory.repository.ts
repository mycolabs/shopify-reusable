/**
 * Inventory log repository - data access layer for inventory_log collection
 * This is an append-only audit log for inventory changes
 * 
 * WHY APPEND-ONLY:
 * 1. Audit trail: Never lose history of inventory changes
 * 2. Compliance: Required for financial/accounting records
 * 3. Debugging: Can trace inventory discrepancies
 * 4. Analytics: Historical inventory trends
 * 5. Security: Prevents tampering with inventory history
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { InventoryLog } from '../types';

export class AppwriteInventoryRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.INVENTORY_LOG;

  /**
   * Create inventory log entry
   * This is append-only - no updates or deletes allowed
   */
  async log(data: {
    tenantId: string;
    entityType: 'product' | 'variant';
    entityId: string;
    delta: number;
    reason: string;
    actorId: string;
  }): Promise<InventoryLog> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        entityType: data.entityType,
        entityId: data.entityId,
        delta: data.delta,
        reason: data.reason,
        actorId: data.actorId,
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
        // NO public read - inventory logs are private
      ]
    );

    return this.mapToInventoryLog(document);
  }

  /**
   * Get inventory logs for an entity (product or variant)
   * ALWAYS filters by tenantId
   */
  async getByEntity(
    tenantId: string,
    entityType: 'product' | 'variant',
    entityId: string,
    options: {
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<InventoryLog[]> {
    const queries: string[] = [
      Query.equal('tenantId', tenantId),
      Query.equal('entityType', entityType),
      Query.equal('entityId', entityId),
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

      return result.documents.map((doc) => this.mapToInventoryLog(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Get all inventory logs for a tenant
   * ALWAYS filters by tenantId
   */
  async getByTenant(
    tenantId: string,
    options: {
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<InventoryLog[]> {
    const queries: string[] = [Query.equal('tenantId', tenantId)];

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

      return result.documents.map((doc) => this.mapToInventoryLog(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to InventoryLog entity
   */
  private mapToInventoryLog(document: any): InventoryLog {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      entityType: document.entityType,
      entityId: document.entityId,
      delta: document.delta,
      reason: document.reason,
      actorId: document.actorId,
      createdAt: document.createdAt,
    };
  }
}

