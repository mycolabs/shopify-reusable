/**
 * Admin action repository - data access layer for admin_actions collection
 * Append-only audit log for platform admin actions
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { AdminAction, AdminActionType } from '../types';

export class AppwriteAdminActionRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.ADMIN_ACTIONS;

  /**
   * Create admin action (append-only)
   */
  async create(data: {
    actorId: string;
    actionType: AdminActionType;
    tenantId: string | null;
    meta: Record<string, unknown>;
  }): Promise<AdminAction> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        actorId: data.actorId,
        actionType: data.actionType,
        tenantId: data.tenantId,
        meta: data.meta,
        createdAt: new Date().toISOString(),
      },
      [
        // Platform admin can read/write
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
        // NO tenant-scoped permissions - admin actions are platform-level
      ]
    );

    return this.mapToAdminAction(document);
  }

  /**
   * Get admin actions with filters
   */
  async list(filters: {
    tenantId?: string | null;
    startDate?: string;
    endDate?: string;
    actionType?: AdminActionType;
    limit?: number;
    offset?: number;
  }): Promise<AdminAction[]> {
    const queries: string[] = [];

    if (filters.tenantId !== undefined) {
      if (filters.tenantId === null) {
        queries.push(Query.isNull('tenantId'));
      } else {
        queries.push(Query.equal('tenantId', filters.tenantId));
      }
    }

    if (filters.actionType) {
      queries.push(Query.equal('actionType', filters.actionType));
    }

    if (filters.startDate) {
      queries.push(Query.greaterThanEqual('createdAt', filters.startDate));
    }

    if (filters.endDate) {
      queries.push(Query.lessThanEqual('createdAt', filters.endDate));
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

      return result.documents.map((doc) => this.mapToAdminAction(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to AdminAction entity
   */
  private mapToAdminAction(document: any): AdminAction {
    return {
      $id: document.$id,
      actorId: document.actorId,
      actionType: document.actionType,
      tenantId: document.tenantId || null,
      meta: document.meta || {},
      createdAt: document.createdAt,
    };
  }
}

