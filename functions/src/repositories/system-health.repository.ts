/**
 * System health repository - data access layer for system_health collection
 * Tracks service health status
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { SystemHealth } from '../types';

export class AppwriteSystemHealthRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.SYSTEM_HEALTH;

  /**
   * Upsert system health record
   */
  async upsert(data: {
    serviceName: string;
    status: 'healthy' | 'degraded' | 'down';
    meta: Record<string, unknown>;
  }): Promise<SystemHealth> {
    // Check if exists
    try {
      const existing = await this.getByServiceName(data.serviceName);
      if (existing) {
        // Update
        const document = await this.db.updateDocument(
          this.projectId,
          this.collectionId,
          existing.$id,
          {
            status: data.status,
            meta: data.meta,
            checkedAt: new Date().toISOString(),
          }
        );
        return this.mapToSystemHealth(document);
      }
    } catch (error) {
      // Continue to create if not found
    }

    // Create new
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        serviceName: data.serviceName,
        status: data.status,
        meta: data.meta,
        checkedAt: new Date().toISOString(),
      },
      [
        // Platform admin can read/write
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
        // Public read for health checks
        `read("any")`,
      ]
    );

    return this.mapToSystemHealth(document);
  }

  /**
   * Get system health by service name
   */
  async getByServiceName(serviceName: string): Promise<SystemHealth | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('serviceName', serviceName), Query.limit(1)]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToSystemHealth(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * List all system health records
   */
  async listAll(): Promise<SystemHealth[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.orderAsc('serviceName')]
      );

      return result.documents.map((doc) => this.mapToSystemHealth(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to SystemHealth entity
   */
  private mapToSystemHealth(document: any): SystemHealth {
    return {
      $id: document.$id,
      serviceName: document.serviceName,
      status: document.status,
      meta: document.meta || {},
      checkedAt: document.checkedAt,
    };
  }
}

