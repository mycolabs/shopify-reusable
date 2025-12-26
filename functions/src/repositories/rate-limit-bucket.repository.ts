/**
 * Rate limit bucket repository - data access layer for rate_limit_buckets collection
 * Server-only writes, used for rate limiting
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { RateLimitBucket } from '../types';

export class AppwriteRateLimitBucketRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.RATE_LIMIT_BUCKETS;

  /**
   * Get or create rate limit bucket
   */
  async getOrCreate(data: {
    scope: 'tenant' | 'user' | 'ip';
    scopeId: string;
    windowKey: string;
    resetAt: string;
  }): Promise<RateLimitBucket> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('scope', data.scope),
          Query.equal('scopeId', data.scopeId),
          Query.equal('windowKey', data.windowKey),
          Query.limit(1),
        ]
      );

      if (result.documents.length > 0) {
        const bucket = this.mapToRateLimitBucket(result.documents[0]);
        // Check if bucket expired
        if (new Date(bucket.resetAt) < new Date()) {
          // Reset bucket
          const document = await this.db.updateDocument(
            this.projectId,
            this.collectionId,
            bucket.$id,
            {
              count: 0,
              resetAt: data.resetAt,
            }
          );
          return this.mapToRateLimitBucket(document);
        }
        return bucket;
      }
    } catch (error) {
      // Continue to create if not found
    }

    // Create new bucket
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        scope: data.scope,
        scopeId: data.scopeId,
        windowKey: data.windowKey,
        count: 0,
        resetAt: data.resetAt,
      },
      [
        // Server-only - no client access
        `read("role:platform_admin")`,
        `write("role:platform_admin")`,
      ]
    );

    return this.mapToRateLimitBucket(document);
  }

  /**
   * Increment bucket count
   */
  async increment(
    scope: 'tenant' | 'user' | 'ip',
    scopeId: string,
    windowKey: string,
    resetAt: string
  ): Promise<RateLimitBucket> {
    const bucket = await this.getOrCreate({ scope, scopeId, windowKey, resetAt });

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      bucket.$id,
      {
        count: bucket.count + 1,
      }
    );

    return this.mapToRateLimitBucket(document);
  }

  /**
   * Get current count
   */
  async getCount(
    scope: 'tenant' | 'user' | 'ip',
    scopeId: string,
    windowKey: string
  ): Promise<number> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('scope', scope),
          Query.equal('scopeId', scopeId),
          Query.equal('windowKey', windowKey),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return 0;
      }

      const bucket = this.mapToRateLimitBucket(result.documents[0]);
      // Check if expired
      if (new Date(bucket.resetAt) < new Date()) {
        return 0;
      }
      return bucket.count;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Map Appwrite document to RateLimitBucket entity
   */
  private mapToRateLimitBucket(document: any): RateLimitBucket {
    return {
      $id: document.$id,
      scope: document.scope,
      scopeId: document.scopeId,
      windowKey: document.windowKey,
      count: document.count || 0,
      resetAt: document.resetAt,
    };
  }
}

