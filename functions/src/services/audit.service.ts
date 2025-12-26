/**
 * Audit Service - append-only audit logging
 */

import { AuditEvent } from '../types';
import { AppwriteAdminActionRepository } from '../repositories/admin-action.repository';
import { Logger } from '../utils/logger';

export class AuditService {
  private adminActionRepo: AppwriteAdminActionRepository;
  private logger: Logger;

  constructor() {
    this.adminActionRepo = new AppwriteAdminActionRepository();
    this.logger = new Logger();
  }

  /**
   * Write audit event (append-only)
   * 
   * Logs all critical actions for compliance and debugging
   */
  async writeAuditEvent(data: {
    tenantId: string | null;
    actorId: string;
    action: string;
    entityType: string;
    entityId: string | null;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    meta?: Record<string, unknown>;
    correlationId: string;
    requestId: string;
  }): Promise<void> {
    // Log to structured logger (for observability)
    this.logger.info('Audit event', {
      tenantId: data.tenantId,
      actorId: data.actorId,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      correlationId: data.correlationId,
      requestId: data.requestId,
    });

    // If admin action, also log to admin_actions collection
    if (this.isAdminAction(data.action)) {
      await this.adminActionRepo.create({
        actorId: data.actorId,
        actionType: data.action as any,
        tenantId: data.tenantId,
        meta: {
          ...data.meta,
          entityType: data.entityType,
          entityId: data.entityId,
          before: data.before,
          after: data.after,
          correlationId: data.correlationId,
          requestId: data.requestId,
        },
      });
    }
  }

  /**
   * Check if action is an admin action
   */
  private isAdminAction(action: string): boolean {
    const adminActions = [
      'set_plan',
      'suspend_tenant',
      'reactivate_tenant',
      'refund_override',
      'update_limits',
      'update_features',
    ];
    return adminActions.includes(action);
  }

  /**
   * Get audit events (admin only)
   */
  async getAuditEvents(filters: {
    tenantId?: string | null;
    startDate?: string;
    endDate?: string;
    actionType?: string;
    limit?: number;
    offset?: number;
  }) {
    return await this.adminActionRepo.list(filters);
  }
}

