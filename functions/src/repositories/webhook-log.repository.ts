/**
 * Webhook log repository - data access layer for webhooks_log collection
 * Handles idempotency for webhook processing
 */

import { Query } from 'node-appwrite';
import { getDatabases } from './appwrite-client';
import { COLLECTIONS } from '../config/appwrite';
import { WebhookLog, PaymentProvider, WebhookProcessStatus } from '../types';

export class AppwriteWebhookLogRepository {
  private readonly db = getDatabases();
  private readonly projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID!;
  private readonly collectionId = COLLECTIONS.WEBHOOKS_LOG;

  /**
   * Check if webhook event already processed (idempotency check)
   */
  async isProcessed(
    tenantId: string,
    provider: PaymentProvider,
    providerEventId: string
  ): Promise<WebhookLog | null> {
    try {
      const result = await this.db.listDocuments(
        this.projectId,
        this.collectionId,
        [
          Query.equal('tenantId', tenantId),
          Query.equal('provider', provider),
          Query.equal('providerEventId', providerEventId),
          Query.limit(1),
        ]
      );

      if (result.documents.length === 0) {
        return null;
      }

      return this.mapToWebhookLog(result.documents[0]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Log webhook processing
   */
  async log(data: {
    tenantId: string;
    provider: PaymentProvider;
    providerEventId: string;
    status: WebhookProcessStatus;
    error?: string | null;
  }): Promise<WebhookLog> {
    // Check if already exists (shouldn't happen, but handle gracefully)
    const existing = await this.isProcessed(
      data.tenantId,
      data.provider,
      data.providerEventId
    );

    if (existing) {
      // Update existing log
      const document = await this.db.updateDocument(
        this.projectId,
        this.collectionId,
        existing.$id,
        {
          status: data.status,
          error: data.error || null,
          processedAt: new Date().toISOString(),
        }
      );

      return this.mapToWebhookLog(document);
    }

    // Create new log
    const document = await this.db.createDocument(
      this.projectId,
      this.collectionId,
      'unique()',
      {
        tenantId: data.tenantId,
        provider: data.provider,
        providerEventId: data.providerEventId,
        status: data.status,
        error: data.error || null,
        processedAt: new Date().toISOString(),
      },
      [
        // Tenant-scoped permissions
        `read("tenant:${data.tenantId}")`,
        `write("tenant:${data.tenantId}")`,
        // Owner/staff can read/write
        `read("role:owner")`,
        `write("role:owner")`,
        `read("role:staff")`,
        `write("role:staff")`,
        // NO public read - webhook logs are private
      ]
    );

    return this.mapToWebhookLog(document);
  }

  /**
   * Map Appwrite document to WebhookLog entity
   */
  private mapToWebhookLog(document: any): WebhookLog {
    return {
      $id: document.$id,
      tenantId: document.tenantId,
      provider: document.provider,
      providerEventId: document.providerEventId,
      processedAt: document.processedAt,
      status: document.status,
      error: document.error || null,
    };
  }
}

