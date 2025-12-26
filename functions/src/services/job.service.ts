/**
 * Job Service - manages background jobs with retry logic
 */

import { Job, JobType, EnqueueJobInput, ProcessJobResult } from '../types';
import { AppwriteJobRepository } from '../repositories/job.repository';
import { AppwriteDeadLetterRepository } from '../repositories/dead-letter.repository';
import { calculateNextRunTime } from '../utils/exponential-backoff';
import { Logger } from '../utils/logger';
import { ValidationError } from '../utils/errors';

export type JobProcessor = (job: Job) => Promise<ProcessJobResult>;

export class JobService {
  private jobRepo: AppwriteJobRepository;
  private deadLetterRepo: AppwriteDeadLetterRepository;
  private processors: Map<JobType, JobProcessor>;
  private logger: Logger;

  constructor() {
    this.jobRepo = new AppwriteJobRepository();
    this.deadLetterRepo = new AppwriteDeadLetterRepository();
    this.processors = new Map();
    this.logger = new Logger();
  }

  /**
   * Register job processor
   */
  registerProcessor(jobType: JobType, processor: JobProcessor): void {
    this.processors.set(jobType, processor);
  }

  /**
   * Enqueue a new job
   */
  async enqueueJob(input: EnqueueJobInput): Promise<Job> {
    this.logger.info('Enqueuing job', {
      jobType: input.jobType,
      tenantId: input.tenantId,
    });

    const nextRunAt = input.delaySeconds
      ? new Date(Date.now() + input.delaySeconds * 1000).toISOString()
      : new Date().toISOString();

    const job = await this.jobRepo.create({
      tenantId: input.tenantId || null,
      jobType: input.jobType,
      payload: input.payload,
      maxAttempts: input.maxAttempts || 3,
      nextRunAt,
    });

    this.logger.info('Job enqueued', {
      jobId: job.$id,
      jobType: input.jobType,
    });

    return job;
  }

  /**
   * Process next pending job
   * 
   * This should be called by a cron job or scheduled function
   */
  async processNextJob(): Promise<Job | null> {
    // Get next pending job
    const job = await this.jobRepo.getNextPendingJob();
    if (!job) {
      return null;
    }

    // Check if max attempts reached
    if (job.attempts >= job.maxAttempts) {
      this.logger.error('Job exceeded max attempts', {
        jobId: job.$id,
        jobType: job.jobType,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
      });

      // Move to dead letter queue
      await this.deadLetterRepo.create({
        tenantId: job.tenantId,
        source: 'job',
        sourceId: job.$id,
        payload: job.payload,
        error: job.lastError || 'Max attempts exceeded',
      });

      // Mark job as failed
      await this.jobRepo.markFailed(job.$id, 'Max attempts exceeded');

      return job;
    }

    // Mark as processing
    await this.jobRepo.markProcessing(job.$id);

    // Get processor
    const processor = this.processors.get(job.jobType);
    if (!processor) {
      const error = `No processor registered for job type: ${job.jobType}`;
      this.logger.error(error, { jobId: job.$id, jobType: job.jobType });

      // Retry with backoff
      const nextRunAt = calculateNextRunTime(job.attempts + 1);
      await this.jobRepo.incrementAttempts(job.$id, nextRunAt, error);

      return job;
    }

    // Process job
    try {
      this.logger.info('Processing job', {
        jobId: job.$id,
        jobType: job.jobType,
        attempt: job.attempts + 1,
      });

      const result = await processor(job);

      if (result.success) {
        // Mark as completed
        await this.jobRepo.markCompleted(job.$id);
        this.logger.info('Job completed', {
          jobId: job.$id,
          jobType: job.jobType,
        });
      } else if (result.retry) {
        // Retry with backoff
        const nextRunAt = result.retryAfter
          ? new Date(Date.now() + result.retryAfter * 1000).toISOString()
          : calculateNextRunTime(job.attempts + 1);

        await this.jobRepo.incrementAttempts(job.$id, nextRunAt, result.error);
        this.logger.warn('Job will retry', {
          jobId: job.$id,
          jobType: job.jobType,
          nextRunAt,
          attempts: job.attempts + 1,
        });
      } else {
        // Don't retry, move to dead letter
        await this.deadLetterRepo.create({
          tenantId: job.tenantId,
          source: 'job',
          sourceId: job.$id,
          payload: job.payload,
          error: result.error || 'Job processing failed',
        });

        await this.jobRepo.markFailed(job.$id, result.error || 'Job processing failed');
        this.logger.error('Job failed permanently', {
          jobId: job.$id,
          jobType: job.jobType,
          error: result.error,
        });
      }
    } catch (error) {
      // Unexpected error, retry with backoff
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const nextRunAt = calculateNextRunTime(job.attempts + 1);

      await this.jobRepo.incrementAttempts(job.$id, nextRunAt, errorMessage);
      this.logger.error('Job processing error', {
        jobId: job.$id,
        jobType: job.jobType,
        error: errorMessage,
      });
    }

    return job;
  }

  /**
   * Retry a failed job
   */
  async retryJob(jobId: string): Promise<Job> {
    const job = await this.jobRepo.getById(jobId);
    if (!job) {
      throw new ValidationError(`Job ${jobId} not found`);
    }

    if (job.status === 'completed') {
      throw new ValidationError(`Job ${jobId} is already completed`);
    }

    // Reset job to pending
    const nextRunAt = new Date().toISOString();
    await this.jobRepo.incrementAttempts(jobId, nextRunAt);

    // Update status back to pending
    await this.jobRepo.updateStatus(jobId, 'pending');

    this.logger.info('Job retried', {
      jobId,
      jobType: job.jobType,
    });

    return await this.jobRepo.getById(jobId) as Job;
  }

  /**
   * Get job by ID
   */
  async getJob(jobId: string): Promise<Job | null> {
    return await this.jobRepo.getById(jobId);
  }

  /**
   * List jobs
   */
  async listJobs(filters: {
    tenantId?: string | null;
    jobType?: JobType;
    status?: 'pending' | 'processing' | 'completed' | 'failed';
    limit?: number;
    offset?: number;
  }): Promise<Job[]> {
    return await this.jobRepo.list(filters);
  }
}

