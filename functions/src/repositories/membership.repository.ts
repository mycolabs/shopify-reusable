/**
 * Membership repository - data access layer for memberships collection
 * Manages user-tenant relationships with strict tenant isolation
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Membership, TenantRole } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteMembershipRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.MEMBERSHIPS;

  /**
   * Create a new membership (user-tenant relationship)
   */
  async create(data: {
    tenantId: string;
    userId: string;
    role: TenantRole;
  }): Promise<Membership> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        userId: data.userId,
        role: data.role,
        status: 'active',
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Owner can read/write all memberships in their tenant
        `read("role:owner")`,
        `write("role:owner")`,
      ]
    );

    return this.mapToMembership(document);
  }

  /**
   * Get membership by tenantId and userId
   * ALWAYS filters by both tenantId and userId
   */
  async getByTenantAndUser(tenantId: string, userId: string): Promise<Membership | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('userId', userId),
          Query.equal('status', 'active'),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToMembership(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get all memberships for a user (user can belong to multiple tenants)
   * Used when user logs in and needs to select which store to access
   */
  async getByUserId(userId: string): Promise<Membership[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('userId', userId), Query.equal('status', 'active')]
      );

      return result.documents.map((doc) => this.mapToMembership(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Get all memberships for a tenant
   * ALWAYS filters by tenantId
   * Used by tenant admins to list all members
   */
  async getByTenantId(tenantId: string): Promise<Membership[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('tenantId', tenantId), Query.equal('status', 'active')]
      );

      return result.documents.map((doc) => this.mapToMembership(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Update membership role
   * ALWAYS validates tenantId matches
   */
  async updateRole(tenantId: string, userId: string, role: TenantRole): Promise<Membership> {
    const membership = await this.getByTenantAndUser(tenantId, userId);
    if (!membership) {
      throw new NotFoundError(`Membership not found for tenant ${tenantId} and user ${userId}`);
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      membership.$id,
      {
        role,
        updatedAt: new Date().toISOString(),
      }
    );

    return this.mapToMembership(document);
  }

  /**
   * Deactivate membership (soft delete)
   * ALWAYS validates tenantId matches
   */
  async deactivate(tenantId: string, userId: string): Promise<void> {
    const membership = await this.getByTenantAndUser(tenantId, userId);
    if (!membership) {
      throw new NotFoundError(`Membership not found for tenant ${tenantId} and user ${userId}`);
    }

    await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      membership.$id,
      {
        status: 'inactive',
        updatedAt: new Date().toISOString(),
      }
    );
  }

  /**
   * Map Appwrite document to Membership entity
   */
  private mapToMembership(document: any): Membership {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      userId: document.userId,
      role: document.role,
      status: document.status,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

