/**
 * Audit Middleware
 * Wraps operations with audit logging
 */

import { TenantContext } from '../types';
import { AuditService } from '../services/audit.service';
import { getCorrelationId, getRequestId } from '../utils/correlation';
import { Logger } from '../utils/logger';

const auditService = new AuditService();
const logger = new Logger();

export interface AuditOptions {
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  meta?: Record<string, unknown>;
}

/**
 * Audit wrapper - wraps async function with audit logging
 */
export async function withAudit<T>(
  req: any,
  context: TenantContext,
  options: AuditOptions,
  fn: () => Promise<T>
): Promise<T> {
  const correlationId = getCorrelationId(req);
  const requestId = getRequestId(req);

  const before = options.before || null;
  let after: Record<string, unknown> | null = null;
  let error: Error | null = null;

  try {
    const result = await fn();
    
    // Capture after state if result is an object
    if (result && typeof result === 'object' && '$id' in result) {
      after = result as Record<string, unknown>;
    }

    return result;
  } catch (err) {
    error = err instanceof Error ? err : new Error('Unknown error');
    throw err;
  } finally {
    // Always log audit event
    try {
      await auditService.writeAuditEvent({
        tenantId: context.tenantId,
        actorId: context.userId || 'system',
        action: options.action,
        entityType: options.entityType,
        entityId: options.entityId || (after && '$id' in after ? String(after.$id) : null),
        before,
        after,
        meta: {
          ...options.meta,
          error: error ? error.message : undefined,
          success: !error,
        },
        correlationId,
        requestId,
      });
    } catch (auditError) {
      // Don't fail operation if audit fails
      logger.error('Failed to write audit event', auditError instanceof Error ? auditError : new Error('Unknown audit error'));
    }
  }
}

