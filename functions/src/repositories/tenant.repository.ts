/**
 * Tenant repository - data access layer for tenants collection
 * Enforces tenant isolation at the repository level
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Tenant, TenantStatus } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteTenantRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.TENANTS;

  /**
   * Create a new tenant
   * NOTE: This does NOT set tenantId filter because we're creating a new tenant
   */
  async create(data: {
    tenantId: string;
    name: string;
    slug: string;
    status: TenantStatus;
  }): Promise<Tenant> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()', // Appwrite auto-generates ID
      {
        tenantId: data.tenantId,
        name: data.name,
        slug: data.slug,
        status: data.status,
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Owner can read/write
        `read("role:owner")`,
        `write("role:owner")`,
      ]
    );

    return this.mapToTenant(document);
  }

  /**
   * Get tenant by tenantId
   * ALWAYS filters by tenantId for security
   */
  async getByTenantId(tenantId: string): Promise<Tenant | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('tenantId', tenantId), Query.limit(1)]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToTenant(result.documents[0]);
    } catch (error) {
      // If document not found, return null
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get tenant by slug
   * Used for storefront customer access (public read)
   * NOTE: Slug must be unique across all tenants
   */
  async getBySlug(slug: string): Promise<Tenant | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('slug', slug), Query.limit(1)]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToTenant(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Update tenant status
   * ALWAYS filters by tenantId
   */
  async updateStatus(tenantId: string, status: TenantStatus): Promise<Tenant> {
    const tenant = await this.getByTenantId(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant ${tenantId} not found`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      tenant.$id,
      {
        status,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToTenant(document);
  }

  /**
   * Check if slug is available
   */
  async isSlugAvailable(slug: string): Promise<boolean> {
    const existing = await this.getBySlug(slug);
    return existing === null;
  }

  /**
   * Map Appwrite document to Tenant entity
   */
  private mapToTenant(document: any): Tenant {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      name: document.name,
      slug: document.slug,
      status: document.status,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

