/**
 * Feature override repository - data access layer for feature_overrides collection
 * Server-only writes, enforces tenant isolation
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { FeatureOverride, PlanFeatures } from '../types';

export class AppwriteFeatureOverrideRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.FEATURE_OVERRIDES;

  /**
   * Get or create feature override for tenant
   * ALWAYS filters by tenantId
   */
  async getOrCreate(tenantId: string): Promise<FeatureOverride> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('tenantId', tenantId), Query.limit(1)]
      );

      if (result.documents.length > 0) {
        return this.mapToFeatureOverride(result.documents[0]);
      }
    } catch (error) {
      // Continue to create if not found
    }

    // Create new override
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId,
        overrides: {},
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${tenantId}")`,
        `write("tenant:${tenantId}")`,
        // Platform admin can read/write
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
      ]
    );

    return this.mapToFeatureOverride(document);
  }

  /**
   * Update feature overrides
   */
  async update(tenantId: string, overrides: PlanFeatures): Promise<FeatureOverride> {
    const existing = await this.getOrCreate(tenantId);

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      existing.$id,
      {
        overrides: { ...existing.overrides, ...overrides },
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToFeatureOverride(document);
  }

  /**
   * Get feature override for tenant
   */
  async get(tenantId: string): Promise<FeatureOverride | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('tenantId', tenantId), Query.limit(1)]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToFeatureOverride(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to FeatureOverride entity
   */
  private mapToFeatureOverride(document: any): FeatureOverride {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      overrides: document.overrides || {},
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

