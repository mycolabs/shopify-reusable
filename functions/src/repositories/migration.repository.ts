/**
 * Migration repository - data access layer for migrations collection
 * Tracks applied database migrations
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Migration } from '../types';

export class AppwriteMigrationRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.MIGRATIONS;

  /**
   * Create migration record
   */
  async create(data: {
    version: string;
    description: string;
  }): Promise<Migration> {
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        version: data.version,
        description: data.description,
        appliedAt: new Date().toISOString(),
      },
      [
        // Platform admin only
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
      ]
    );

    return this.mapToMigration(document);
  }

  /**
   * Get migration by version
   */
  async getByVersion(version: string): Promise<Migration | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.equal('version', version), Query.limit(1)]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToMigration(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * List all migrations
   */
  async listAll(): Promise<Migration[]> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [Query.orderAsc('version')]
      );

      return result.documents.map((doc) => this.mapToMigration(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to Migration entity
   */
  private mapToMigration(document: any): Migration {
    return {
      $id: document.$id,
      version: document.version,
      description: document.description,
      appliedAt: document.appliedAt,
    };
  }
}

