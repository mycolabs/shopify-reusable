# Phase 7 Quick Reference

## Folder Structure Changes

```
functions/src/
├── migrations/
│   ├── migration-runner.ts      ✅ NEW
│   ├── 001-initial-schema.ts    ✅ NEW
│   └── index.ts                 ✅ NEW
├── processors/
│   ├── inventory-release.processor.ts ✅ NEW
│   ├── webhook-retry.processor.ts     ✅ NEW
│   ├── payment-reconcile.processor.ts ✅ NEW
│   └── index.ts                       ✅ NEW
├── repositories/
│   ├── job.repository.ts              ✅ NEW
│   ├── dead-letter.repository.ts      ✅ NEW
│   ├── migration.repository.ts        ✅ NEW
│   └── system-health.repository.ts    ✅ NEW
├── services/
│   └── job.service.ts                 ✅ NEW
└── routes/
    └── ops.routes.ts                   ✅ NEW
```

## Collections

1. **`jobs`** - Background job queue
2. **`dead_letter_events`** - Failed event log
3. **`migrations`** - Migration tracking
4. **`system_health`** - Service health status

## Key Endpoints

### Operations (Platform Admin)
- `GET /admin/system/health` - Get system health
- `GET /admin/jobs` - List jobs
- `POST /admin/jobs/:id/retry` - Retry failed job
- `POST /admin/jobs/process` - Process next job (cron)
- `GET /admin/dead-letter` - List dead letter events
- `POST /admin/dead-letter/:id/replay` - Replay dead letter

## Job Types

- `release_inventory_on_order_cancel` - Release inventory on cancellation
- `retry_failed_webhook` - Retry failed webhook
- `reconcile_payment_status` - Reconcile payment with provider
- `expire_abandoned_cart` - Expire abandoned carts (TODO)
- `sync_usage_counters` - Sync usage counters (TODO)
- `cleanup_old_rate_limits` - Cleanup old rate limits (TODO)

## Job Lifecycle

```
pending → processing → completed
                ↓
            failed (max attempts) → dead_letter
                ↓
            retry (with backoff) → pending
```

## Exponential Backoff

- **Attempt 1:** 60 seconds
- **Attempt 2:** 120 seconds
- **Attempt 3:** 240 seconds
- **Max:** 3600 seconds (1 hour)

## Webhook Hardening

### Retry Flow
```
Webhook → Process → Success ✅
              ↓ Failure
         Enqueue Retry Job
              ↓
         Retry (with backoff)
              ↓
         Success ✅ or Dead Letter ❌
```

### Idempotency
- Webhook event ID = idempotency key
- Already processed = return success immediately
- Duplicate webhooks = safe

## Inventory Safety

### Job-Based Release
```
Order Cancelled → Enqueue Job → Process Job → Release Inventory
```

### Benefits
- ✅ Idempotent (safe to retry)
- ✅ Resilient (survives failures)
- ✅ Auditable (job history)
- ✅ Tenant-safe (isolation maintained)

## Dead Letter Queue

### When Events Go to Dead Letter
- Job failed after max attempts
- Webhook failed after max retries
- Invalid signature (no retry)
- Tenant suspended (no retry)

### Replay Dead Letter
```bash
POST /admin/dead-letter/:id/replay
```

## Migration Framework

### Run Migrations
```typescript
import { MigrationRunner } from './migrations/migration-runner';
import { migrations } from './migrations';

const runner = new MigrationRunner();
await runner.runMigrations(migrations);
```

### Migration Structure
```typescript
{
  version: '001',
  description: 'Initial schema',
  up: async () => {
    // Migration logic
  }
}
```

## Service Usage

### Enqueue Job
```typescript
const jobService = new JobService();

await jobService.enqueueJob({
  jobType: 'release_inventory_on_order_cancel',
  payload: {
    orderId: 'order-123',
    reason: 'order_cancelled',
  },
  tenantId: 'tenant-123',
  maxAttempts: 3,
});
```

### Process Next Job
```typescript
const jobService = new JobService();
registerJobProcessors(jobService); // Register processors

const job = await jobService.processNextJob();
```

### Retry Job
```typescript
await jobService.retryJob('job-123');
```

## Error Handling

### Job Failures
- **Retryable:** Enqueue retry with backoff
- **Non-retryable:** Move to dead letter immediately
- **Max attempts:** Move to dead letter

### Webhook Failures
- **Invalid signature:** Dead letter (no retry)
- **Processing error:** Retry job enqueued
- **Max retries:** Dead letter

## Testing Checklist

- [ ] Job enqueue and processing
- [ ] Job retry with exponential backoff
- [ ] Job max attempts → dead letter
- [ ] Webhook retry
- [ ] Inventory release job (idempotent)
- [ ] Dead letter replay
- [ ] System health check
- [ ] Tenant suspension during job processing
- [ ] Duplicate webhook (idempotency)

## Cron Setup

### Appwrite Scheduled Function
```
Function: POST /admin/jobs/process
Schedule: Every 1 minute
Headers: X-User-Id: system-cron
```

## Monitoring

### Key Metrics
- Job success/failure rate
- Dead letter queue size
- Average job processing time
- Webhook retry rate
- System health status

### Alerts
- High job failure rate (> 10%)
- Dead letter queue growing
- System health = `down`
- Jobs stuck in `processing` (> 5 minutes)

