/**
 * Operations routes - System operations and admin tools
 */

import { AppwriteResponse, Job, DeadLetterEvent, SystemHealth } from '../types';
import { JobService } from '../services/job.service';
import { AppwriteDeadLetterRepository } from '../repositories/dead-letter.repository';
import { AppwriteSystemHealthRepository } from '../repositories/system-health.repository';
import { AuthService } from '../services/auth.service';
import { PaymentService } from '../services/payment.service';
import { retryJobSchema, replayDeadLetterSchema } from '../schemas/job.schema';
import { ForbiddenError, ValidationError } from '../utils/errors';
import { Logger } from '../utils/logger';

const jobService = new JobService();
const deadLetterRepo = new AppwriteDeadLetterRepository();
const systemHealthRepo = new AppwriteSystemHealthRepository();
const authService = new AuthService();
const paymentService = new PaymentService();
const logger = new Logger();

/**
 * GET /admin/system/health
 * Get system health status (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 */
export async function getSystemHealth(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can view system health');
    }

    // Get all health records
    const healthRecords = await systemHealthRepo.listAll();

    const response: AppwriteResponse<SystemHealth[]> = {
      success: true,
      data: healthRecords,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /admin/jobs
 * List jobs (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 * 
 * Query params:
 * - tenantId: Filter by tenant (optional)
 * - jobType: Filter by job type (optional)
 * - status: Filter by status (optional)
 * - limit: number (optional, default 50)
 * - offset: number (optional, default 0)
 */
export async function listJobs(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can list jobs');
    }

    // Parse query params
    const filters = {
      tenantId: req.variables?.tenantId || undefined,
      jobType: req.variables?.jobType || undefined,
      status: req.variables?.status || undefined,
      limit: req.variables?.limit ? parseInt(req.variables.limit) : 50,
      offset: req.variables?.offset ? parseInt(req.variables.offset) : 0,
    };

    // List jobs
    const jobs = await jobService.listJobs(filters);

    const response: AppwriteResponse<Job[]> = {
      success: true,
      data: jobs,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /admin/jobs/:id/retry
 * Retry a failed job (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 */
export async function retryJob(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can retry jobs');
    }

    // Extract job ID from URL
    const jobId = req.variables?.jobId || req.path?.split('/').pop();
    if (!jobId) {
      throw new ValidationError('Job ID is required');
    }

    // Retry job
    const job = await jobService.retryJob(jobId);

    const response: AppwriteResponse<Job> = {
      success: true,
      data: job,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /admin/dead-letter
 * List dead letter events (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 * 
 * Query params:
 * - tenantId: Filter by tenant (optional)
 * - source: Filter by source (optional)
 * - limit: number (optional, default 50)
 * - offset: number (optional, default 0)
 */
export async function listDeadLetters(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can view dead letter events');
    }

    // Parse query params
    const filters = {
      tenantId: req.variables?.tenantId || undefined,
      source: req.variables?.source || undefined,
      limit: req.variables?.limit ? parseInt(req.variables.limit) : 50,
      offset: req.variables?.offset ? parseInt(req.variables.offset) : 0,
    };

    // List dead letter events
    const events = await deadLetterRepo.list(filters);

    const response: AppwriteResponse<DeadLetterEvent[]> = {
      success: true,
      data: events,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /admin/dead-letter/:id/replay
 * Replay a dead letter event (platform admin only)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin)
 */
export async function replayDeadLetter(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin
    if (!context.isPlatformAdmin) {
      throw new ForbiddenError('Only platform admins can replay dead letter events');
    }

    // Extract dead letter ID from URL
    const deadLetterId = req.variables?.deadLetterId || req.path?.split('/').pop();
    if (!deadLetterId) {
      throw new ValidationError('Dead letter ID is required');
    }

    // Get dead letter event
    const deadLetter = await deadLetterRepo.getById(deadLetterId);
    if (!deadLetter) {
      throw new ValidationError(`Dead letter event ${deadLetterId} not found`);
    }

    // Replay based on source
    if (deadLetter.source === 'webhook') {
      // Replay webhook
      const { provider, headers, rawBody, tenantId } = deadLetter.payload as {
        provider: string;
        headers: Record<string, string>;
        rawBody: string;
        tenantId: string;
      };

      if (provider && headers && rawBody && tenantId) {
        await paymentService.handleWebhook(
          provider as any,
          headers,
          rawBody,
          tenantId
        );
      } else {
        throw new ValidationError('Invalid webhook payload in dead letter event');
      }
    } else if (deadLetter.source === 'job') {
      // Retry job
      await jobService.retryJob(deadLetter.sourceId);
    } else {
      throw new ValidationError(`Cannot replay source type: ${deadLetter.source}`);
    }

    const response: AppwriteResponse<{ message: string }> = {
      success: true,
      data: { message: 'Dead letter event replayed successfully' },
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /admin/jobs/process
 * Process next pending job (platform admin only, or cron)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID (must be platform admin, or system cron)
 */
export async function processNextJob(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Validate platform admin or system cron
    const isCron = req.headers['x-appwrite-trigger'] === 'schedule';
    if (!context.isPlatformAdmin && !isCron) {
      throw new ForbiddenError('Only platform admins or system cron can process jobs');
    }

    // Register processors (if not already registered)
    const { registerJobProcessors } = await import('../processors/index');
    registerJobProcessors(jobService);

    // Process next job
    const job = await jobService.processNextJob();

    if (!job) {
      const response: AppwriteResponse<{ message: string }> = {
        success: true,
        data: { message: 'No pending jobs' },
      };
      res.json(response, 200);
      return;
    }

    const response: AppwriteResponse<Job> = {
      success: true,
      data: job,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * Error handler
 */
function handleError(error: unknown, res: any, logger: Logger): void {
  if (error instanceof ValidationError) {
    logger.warn('Validation error', { error: error.message, details: error.details });
    res.json(
      {
        success: false,
        error: error.message,
        code: error.code,
        details: error.details,
      },
      error.statusCode
    );
    return;
  }

  if (error instanceof ForbiddenError) {
    logger.warn('Access denied', { error: error.message });
    res.json(
      {
        success: false,
        error: error.message,
        code: error.code,
      },
      error.statusCode
    );
    return;
  }

  if (error instanceof Error) {
    logger.error('Unhandled error', error);
    res.json(
      {
        success: false,
        error: error.message || 'Internal server error',
        code: 'INTERNAL_ERROR',
      },
      500
    );
    return;
  }

  logger.error('Unknown error', new Error('Unknown error occurred'));
  res.json(
    {
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    },
    500
  );
}

