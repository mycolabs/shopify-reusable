/**
 * Dead letter repository - data access layer for dead_letter_events collection
 * Append-only events that failed after max retries
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { DeadLetterEvent, DeadLetterSource } from '../types';

export class AppwriteDeadLetterRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.DEAD_LETTER_EVENTS;

  /**
   * Create dead letter event (append-only)
   */
  async create(data: {
    tenantId: string | null;
    source: DeadLetterSource;
    sourceId: string;
    payload: Record<string, unknown>;
    error: string;
  }): Promise<DeadLetterEvent> {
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
        source: data.source,
        sourceId: data.sourceId,
        payload: data.payload,
        error: data.error,
        createdAt: new Date().toISOString(),
      },
      permissions
    );

    return this.mapToDeadLetterEvent(document);
  }

  /**
   * Get dead letter event by ID
   */
  async getById(deadLetterId: string): Promise<DeadLetterEvent | null> {
    try {
      const document = await this.db.getDocument(
        this.projectId,
        this.collectionId,
        deadLetterId
      );
      return this.mapToDeadLetterEvent(document);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * List dead letter events with filters
   */
  async list(filters: {
    tenantId?: string | null;
    source?: DeadLetterSource;
    limit?: number;
    offset?: number;
  }): Promise<DeadLetterEvent[]> {
    const queries: string[] = [];

    if (filters.tenantId !== undefined) {
      if (filters.tenantId === null) {
        queries.push(Query.isNull('tenantId'));
      } else {
        queries.push(Query.equal('tenantId', filters.tenantId));
      }
    }

    if (filters.source) {
      queries.push(Query.equal('source', filters.source));
    }

    if (filters.limit) {
      queries.push(Query.limit(filters.limit));
    }

    if (filters.offset) {
      queries.push(Query.offset(filters.offset));
    }

    queries.push(Query.orderDesc('createdAt'));

    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        queries
      );

      return result.documents.map((doc) => this.mapToDeadLetterEvent(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to DeadLetterEvent entity
   */
  private mapToDeadLetterEvent(document: any): DeadLetterEvent {
    return {
      $id: document.$id,
      tenantId: document.tenantId || null,
      source: document.source,
      sourceId: document.sourceId,
      payload: document.payload || {},
      error: document.error,
      createdAt: document.createdAt,
    };
  }
}

