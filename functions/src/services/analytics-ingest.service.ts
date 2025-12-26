/**
 * Analytics Ingest Service - records analytics events
 * Non-blocking, async event recording
 */

import { AnalyticsEventType, EventStream } from '../types';
import { AppwriteEventStreamRepository } from '../repositories/event-stream.repository';
import { Logger } from '../utils/logger';

export class AnalyticsIngestService {
  private eventStreamRepo: AppwriteEventStreamRepository;
  private logger: Logger;

  constructor() {
    this.eventStreamRepo = new AppwriteEventStreamRepository();
    this.logger = new Logger();
  }

  /**
   * Record analytics event
   * 
   * This is non-blocking - events are written async
   * Heavy aggregation happens in background jobs
   */
  async recordEvent(data: {
    eventType: AnalyticsEventType;
    tenantId: string | null;
    entityType: string;
    entityId: string | null;
    meta: Record<string, unknown>;
  }): Promise<EventStream> {
    try {
      const event = await this.eventStreamRepo.create({
        tenantId: data.tenantId,
        eventType: data.eventType,
        entityType: data.entityType,
        entityId: data.entityId,
        meta: data.meta,
      });

      this.logger.debug('Analytics event recorded', {
        eventId: event.$id,
        eventType: data.eventType,
        tenantId: data.tenantId,
      });

      return event;
    } catch (error) {
      // Don't fail core operations if analytics fails
      this.logger.error('Failed to record analytics event', {
        error: error instanceof Error ? error.message : 'Unknown error',
        eventType: data.eventType,
        tenantId: data.tenantId,
      });

      // Return a stub event to prevent blocking
      return {
        $id: '',
        tenantId: data.tenantId,
        eventType: data.eventType,
        entityType: data.entityType,
        entityId: data.entityId,
        meta: data.meta,
        createdAt: new Date().toISOString(),
      };
    }
  }
}

