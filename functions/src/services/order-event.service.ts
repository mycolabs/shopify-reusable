/**
 * Order Event Service - append-only audit logging for orders
 */

import { OrderEvent, OrderEventType } from '../types';
import { AppwriteOrderEventRepository } from '../repositories/order-event.repository';
import { Logger } from '../utils/logger';

export class OrderEventService {
  private eventRepo: AppwriteOrderEventRepository;
  private logger: Logger;

  constructor() {
    this.eventRepo = new AppwriteOrderEventRepository();
    this.logger = new Logger();
  }

  /**
   * Append order event (append-only)
   */
  async appendEvent(data: {
    tenantId: string;
    orderId: string;
    eventType: OrderEventType;
    fromStatus: string | null;
    toStatus: string | null;
    actorId: string;
    meta?: Record<string, unknown>;
  }): Promise<OrderEvent> {
    const event = await this.eventRepo.create({
      tenantId: data.tenantId,
      orderId: data.orderId,
      eventType: data.eventType,
      fromStatus: data.fromStatus,
      toStatus: data.toStatus,
      actorId: data.actorId,
      meta: data.meta || {},
    });

    this.logger.info('Order event appended', {
      tenantId: data.tenantId,
      orderId: data.orderId,
      eventType: data.eventType,
      fromStatus: data.fromStatus,
      toStatus: data.toStatus,
    });

    return event;
  }

  /**
   * Get order events (audit trail)
   */
  async getOrderEvents(tenantId: string, orderId: string): Promise<OrderEvent[]> {
    return await this.eventRepo.getByOrderId(tenantId, orderId);
  }
}

