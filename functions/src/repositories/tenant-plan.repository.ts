/**
 * Tenant plan repository - data access layer for tenant_plans collection
 * Server-only writes, enforces tenant isolation
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { TenantPlan, PlanCode, TenantPlanStatus } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteTenantPlanRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.TENANT_PLANS;

  /**
   * Create tenant plan assignment
   * ALWAYS sets tenantId from context
   */
  async create(data: {
    tenantId: string;
    planCode: PlanCode;
    status: TenantPlanStatus;
    startedAt: string;
    renewAt: string;
    metadata?: Record<string, unknown>;
  }): Promise<TenantPlan> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        planCode: data.planCode,
        status: data.status,
        startedAt: data.startedAt,
        renewAt: data.renewAt,
        metadata: data.metadata || {},
        createdAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Platform admin can read/write
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
        // Owner can read their plan
        `read("role:owner")`,
      ]
    );

    return this.mapToTenantPlan(document);
  }

  /**
   * Get tenant plan
   * ALWAYS filters by tenantId
   */
  async getByTenantId(tenantId: string): Promise<TenantPlan | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.limit(1),
          Query.orderDesc('startedAt'),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToTenantPlan(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Update tenant plan status
   */
  async updateStatus(
    tenantId: string,
    status: TenantPlanStatus,
    metadata?: Record<string, unknown>
  ): Promise<TenantPlan> {
    const tenantPlan = await this.getByTenantId(tenantId);
    if (!tenantPlan) {
      throw new NotFoundError(`Tenant plan not found for tenant ${tenantId}`);
    }

    const updateData: Record<string, unknown> = {
      status,
      updatedAt: new Date().toISOString(),
    };

    if (metadata) {
      updateData.metadata = { ...tenantPlan.metadata, ...metadata };
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      tenantPlan.$id,
      updateData
    );

    return this.mapToTenantPlan(document);
  }

  /**
   * Update tenant plan code
   */
  async updatePlanCode(
    tenantId: string,
    planCode: PlanCode,
    renewAt: string,
    metadata?: Record<string, unknown>
  ): Promise<TenantPlan> {
    const tenantPlan = await this.getByTenantId(tenantId);
    if (!tenantPlan) {
      throw new NotFoundError(`Tenant plan not found for tenant ${tenantId}`);
    }

    const updateData: Record<string, unknown> = {
      planCode,
      renewAt,
      updatedAt: new Date().toISOString(),
    };

    if (metadata) {
      updateData.metadata = { ...tenantPlan.metadata, ...metadata };
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      tenantPlan.$id,
      updateData
    );

    return this.mapToTenantPlan(document);
  }

  /**
   * Map Appwrite document to TenantPlan entity
   */
  private mapToTenantPlan(document: any): TenantPlan {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      planCode: document.planCode,
      status: document.status,
      startedAt: document.startedAt,
      renewAt: document.renewAt,
      metadata: document.metadata || {},
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }
}

