/**
 * Job repository - data access layer for jobs collection
 * Server-only writes, enforces tenant isolation
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { Job, JobType, JobStatus } from '../types';
import { NotFoundError } from '../utils/errors';

export class AppwriteJobRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.JOBS;

  /**
   * Create a new job
   */
  async create(data: {
    tenantId: string | null;
    jobType: JobType;
    payload: Record<string, unknown>;
    maxAttempts: number;
    nextRunAt: string;
  }): Promise<Job> {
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
        jobType: data.jobType,
        payload: data.payload,
        status: 'pending',
        attempts: 0,
        maxAttempts: data.maxAttempts,
        lastError: null,
        nextRunAt: data.nextRunAt,
        createdAt: new Date().toISOString(),
      },
      permissions
    );

    return this.mapToJob(document);
  }

  /**
   * Get next pending job (FIFO)
   */
  async getNextPendingJob(): Promise<Job | null> {
    try {
      const now = new Date().toISOString();
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('status', 'pending'),
          Query.lessThanEqual('nextRunAt', now),
          Query.orderAsc('createdAt'),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToJob(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get job by ID
   */
  async getById(jobId: string): Promise<Job | null> {
    try {
      const document = await this.db.getDocument(
        this.projectId,
        this.collectionId,
        jobId
      );
      return this.mapToJob(document);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Update job status
   */
  async updateStatus(
    jobId: string,
    status: JobStatus,
    error?: string
  ): Promise<Job> {
    const updateData: Record<string, unknown> = {
      status,
      updatedAt: new Date().toISOString(),
    };

    if (error) {
      updateData.lastError = error;
    }

    if (status === 'completed') {
      updateData.completedAt = new Date().toISOString();
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      jobId,
      updateData
    );

    return this.mapToJob(document);
  }

  /**
   * Increment attempts and update next run time
   */
  async incrementAttempts(
    jobId: string,
    nextRunAt: string,
    error?: string
  ): Promise<Job> {
    const job = await this.getById(jobId);
    if (!job) {
      throw new NotFoundError(`Job ${jobId} not found`);
    }

    const updateData: Record<string, unknown> = {
      attempts: job.attempts + 1,
      nextRunAt,
      updatedAt: new Date().toISOString(),
    };

    if (error) {
      updateData.lastError = error;
    }

    const document = await this.db.updateDocument(
      this.projectId,
      this.collectionId,
      jobId,
      updateData
    );

    return this.mapToJob(document);
  }

  /**
   * Mark job as processing
   */
  async markProcessing(jobId: string): Promise<Job> {
    return await this.updateStatus(jobId, 'processing');
  }

  /**
   * Mark job as completed
   */
  async markCompleted(jobId: string): Promise<Job> {
    return await this.updateStatus(jobId, 'completed');
  }

  /**
   * Mark job as failed
   */
  async markFailed(jobId: string, error: string): Promise<Job> {
    return await this.updateStatus(jobId, 'failed', error);
  }

  /**
   * List jobs with filters
   */
  async list(filters: {
    tenantId?: string | null;
    jobType?: JobType;
    status?: JobStatus;
    limit?: number;
    offset?: number;
  }): Promise<Job[]> {
    const queries: string[] = [];

    if (filters.tenantId !== undefined) {
      if (filters.tenantId === null) {
        queries.push(Query.isNull('tenantId'));
      } else {
        queries.push(Query.equal('tenantId', filters.tenantId));
      }
    }

    if (filters.jobType) {
      queries.push(Query.equal('jobType', filters.jobType));
    }

    if (filters.status) {
      queries.push(Query.equal('status', filters.status));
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

      return result.documents.map((doc) => this.mapToJob(doc));
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Map Appwrite document to Job entity
   */
  private mapToJob(document: any): Job {
    return {
      $id: document.$id,
      tenantId: document.tenantId || null,
      jobType: document.jobType,
      payload: document.payload || {},
      status: document.status,
      attempts: document.attempts || 0,
      maxAttempts: document.maxAttempts || 3,
      lastError: document.lastError || null,
      nextRunAt: document.nextRunAt,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
      completedAt: document.completedAt,
    };
  }
}

