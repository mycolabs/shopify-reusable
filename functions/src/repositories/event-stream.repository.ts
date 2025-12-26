/**
 * Event stream repository - data access layer for event_stream collection
 * Append-only event log for analytics
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { EventStream, AnalyticsEventType } from '../types';

export class AppwriteEventStreamRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.EVENT_STREAM;

  /**
   * Create event (append-only)
   */
  async create(data: {
    tenantId: string | null;
    eventType: AnalyticsEventType;
    entityType: string;
    entityId: string | null;
    meta: Record<string, unknown>;
  }): Promise<EventStream> {
    const permissions: string[] = [
      // Platform admin can read/write
      `read("role:platform_admin")`,
      `write("role:platform_admin")`,
    ];

    // Add tenant-scoped permissions if tenantId exists
    if (data.tenantId) {
      permissions.push(`read("tenant:${data.tenantId}")`);
      permissions.push(`write("tenant:${data.tenantId}")`);
    }

    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        eventType: data.eventType,
        entityType: data.entityType,
        entityId: data.entityId,
        meta: data.meta,
        createdAt: new Date().toISOString(),
      },
      permissions
    );

    return this.mapToEvent(document);
  }

  /**
   * Get events for tenant and date range
   */
  async getByTenantAndDateRange(
    tenantId: string,
    startDate: string,
    endDate: string,
    eventType?: AnalyticsEventType
  ): Promise<EventStream[]> {
    const queries: string[] = [
      Query.equal('tenantId', tenantId),
      Query.greaterThanEqual('createdAt', startDate),
      Query.lessThanEqual('createdAt', endDate),
    ];

    if (eventType) {
      queries.push(Query.equal('eventType', eventType));
    }

    queries.push(Query.orderAsc('createdAt'));

    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        queries
      );

      return result.documents.map((doc) => this.mapToEvent(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to EventStream entity
   */
  private mapToEvent(document: any): EventStream {
    return {
      $id: document.$id,
      tenantId: document.tenantId || null,
      eventType: document.eventType,
      entityType: document.entityType,
      entityId: document.entityId || null,
      meta: document.meta || {},
      createdAt: document.createdAt,
    };
  }
}

