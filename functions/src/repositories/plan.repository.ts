/**
 * Plan repository - data access layer for plans collection
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Plan, PlanCode } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwritePlanRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.PLANS;

  /**
   * Create a plan
   */
  async create(data: {
    code: PlanCode;
    name: string;
    limits: Record<string, unknown>;
    features: Record<string, unknown>;
  }): Promise<Plan> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        code: data.code,
        name: data.name,
        limits: data.limits,
        features: data.features,
        createdAt: new Date().toISOString(),
      },
      [
        // Platform admin can read/write
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
        // Public read (tenants can see available plans)
        `read("any")`,
      ]
    );

    return this.mapToPlan(document);
  }

  /**
   * Get plan by code
   */
  async getByCode(code: PlanCode): Promise<Plan | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('code', code), Query.limit(1)]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToPlan(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * List all plans
   */
  async listAll(): Promise<Plan[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.orderAsc('code')]
      );

      return result.documents.map((doc) => this.mapToPlan(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to Plan entity
   */
  private mapToPlan(document: any): Plan {
    return {
      $id: document.$id,
      code: document.code,
      name: document.name,
      limits: document.limits || {},
      features: document.features || {},
      createdAt: document.createdAt,
    };
  }
}

