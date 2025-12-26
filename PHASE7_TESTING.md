# Phase 7 Testing Guide

## Test Checklist with Example Payloads

### Test 1: Job Enqueue and Processing

**Setup:**
1. Create tenant and order

**Test:**
```bash
# Enqueue inventory release job
POST /admin/jobs (via JobService.enqueueJob)
Payload:
{
  "jobType": "release_inventory_on_order_cancel",
  "payload": {
    "orderId": "order-123",
    "reason": "order_cancelled",
    "items": [
      { "variantId": "variant-1", "quantity": 2 }
    ]
  },
  "tenantId": "tenant-123",
  "maxAttempts": 3
}
```

**Verify:**
- ✅ Job created with status `pending`
- ✅ Job has `nextRunAt` set to now
- ✅ Job has `attempts` = 0

**Process Job:**
```bash
POST /admin/jobs/process
Headers:
  X-User-Id: system-cron
```

**Verify:**
- ✅ Job status = `completed`
- ✅ Inventory released
- ✅ Job has `completedAt` timestamp

---

### Test 2: Job Retry with Exponential Backoff

**Setup:**
1. Create job that will fail (e.g., invalid order ID)

**Test:**
```bash
# Enqueue job that will fail
POST /admin/jobs (via JobService.enqueueJob)
Payload:
{
  "jobType": "release_inventory_on_order_cancel",
  "payload": {
    "orderId": "invalid-order",
    "reason": "order_cancelled"
  },
  "tenantId": "tenant-123",
  "maxAttempts": 3
}
```

**Process Job (Attempt 1):**
```bash
POST /admin/jobs/process
```

**Expected Result:**
- ✅ Job status = `pending` (not failed yet)
- ✅ Job attempts = 1
- ✅ Job nextRunAt = now + 60 seconds
- ✅ Job lastError = "Order not found"

**Wait 60 seconds, Process Again (Attempt 2):**
```bash
POST /admin/jobs/process
```

**Expected Result:**
- ✅ Job status = `pending`
- ✅ Job attempts = 2
- ✅ Job nextRunAt = now + 120 seconds

**Wait 120 seconds, Process Again (Attempt 3):**
```bash
POST /admin/jobs/process
```

**Expected Result:**
- ✅ Job status = `failed` (max attempts reached)
- ✅ Job attempts = 3
- ✅ Dead letter event created
- ✅ Dead letter contains original payload

---

### Test 3: Webhook Retry

**Setup:**
1. Create order and payment session
2. Simulate webhook failure

**Test:**
```bash
# Send webhook that will fail (e.g., order not found initially)
POST /payments/webhook/razorpay
Headers:
  X-Razorpay-Signature: valid-signature
  X-Tenant-Id: tenant-123

Body: (raw webhook payload)
{
  "event": "payment.captured",
  "payload": {
    "payment": {
      "entity": {
        "id": "pay_xxx",
        "order_id": "order_xxx",
        "status": "captured"
      }
    }
  }
}
```

**Simulate Failure:**
- Order not found (webhook arrives before order created)
- Webhook processing throws error

**Verify:**
- ✅ Webhook logged as `failed`
- ✅ Retry job enqueued
- ✅ Retry job has `jobType` = `retry_failed_webhook`
- ✅ Retry job payload contains original webhook data

**Process Retry Job:**
```bash
POST /admin/jobs/process
```

**Verify:**
- ✅ Webhook processed successfully (order now exists)
- ✅ Payment status updated
- ✅ Order status updated
- ✅ Retry job status = `completed`

---

### Test 4: Inventory Release Job (Idempotent)

**Setup:**
1. Create order with inventory reserved
2. Cancel order

**Test:**
```bash
# Cancel order (triggers inventory release job)
PATCH /admin/orders/order-123/status
Headers:
  X-User-Id: user-staff-1
  X-Tenant-Id: tenant-123

Body:
{
  "status": "cancelled"
}
```

**Verify:**
- ✅ Order status = `cancelled`
- ✅ Inventory release job enqueued
- ✅ Job payload contains order items

**Process Job:**
```bash
POST /admin/jobs/process
```

**Verify:**
- ✅ Inventory released
- ✅ Job status = `completed`

**Retry Job (Idempotent Test):**
```bash
POST /admin/jobs/job-123/retry
```

**Verify:**
- ✅ Job processed again
- ✅ Inventory NOT double-released (idempotent)
- ✅ Job status = `completed`

---

### Test 5: Dead Letter Replay

**Setup:**
1. Create dead letter event (job failed after max attempts)

**Test:**
```bash
# List dead letter events
GET /admin/dead-letter
Headers:
  X-User-Id: platform-admin-1
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "$id": "dead-letter-123",
      "tenantId": "tenant-123",
      "source": "webhook",
      "sourceId": "webhook-event-123",
      "payload": {
        "provider": "razorpay",
        "headers": {...},
        "rawBody": "...",
        "tenantId": "tenant-123"
      },
      "error": "Order not found",
      "createdAt": "2024-01-01T10:00:00.000Z"
    }
  ]
}
```

**Replay Dead Letter:**
```bash
POST /admin/dead-letter/dead-letter-123/replay
Headers:
  X-User-Id: platform-admin-1
```

**Verify:**
- ✅ Dead letter event replayed
- ✅ Webhook processed successfully (order now exists)
- ✅ Dead letter event NOT removed (append-only)

---

### Test 6: System Health Check

**Test:**
```bash
GET /admin/system/health
Headers:
  X-User-Id: platform-admin-1
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "$id": "health-1",
      "serviceName": "payment",
      "status": "healthy",
      "meta": {
        "lastWebhookProcessed": "2024-01-01T10:00:00.000Z"
      },
      "checkedAt": "2024-01-01T10:00:00.000Z"
    }
  ]
}
```

---

### Test 7: Job Processing with Tenant Suspension

**Setup:**
1. Enqueue job for tenant
2. Suspend tenant

**Test:**
```bash
# Suspend tenant
POST /admin/tenants/tenant-123/suspend
Headers:
  X-User-Id: platform-admin-1

Body:
{
  "reason": "Payment overdue"
}
```

**Process Job:**
```bash
POST /admin/jobs/process
```

**Expected Result:**
- ✅ Job fails with `TENANT_SUSPENDED` error
- ✅ Job status = `failed` (no retry)
- ✅ Job lastError = "Tenant is suspended"
- ✅ Dead letter event created (tenant suspended, don't retry)

---

### Test 8: Duplicate Webhook (Idempotency)

**Test:**
```bash
# Send same webhook twice
POST /payments/webhook/razorpay (first time)
→ Processes successfully

POST /payments/webhook/razorpay (second time, same event ID)
→ Returns success immediately (idempotent)
```

**Verify:**
- ✅ First webhook: Payment status updated
- ✅ Second webhook: Returns success, no duplicate update
- ✅ Webhook log shows both as `processed`
- ✅ Payment event logged twice (append-only)

---

## Integration Test Flow

### Complete Flow: Order Cancellation → Inventory Release → Job Processing

1. **Create Order:**
   ```
   POST /checkout
   → Creates order, reserves inventory
   ```

2. **Cancel Order:**
   ```
   PATCH /admin/orders/:id/status
   Body: { "status": "cancelled" }
   → Enqueues inventory release job
   ```

3. **Process Job:**
   ```
   POST /admin/jobs/process (cron)
   → Processes inventory release job
   → Releases inventory
   → Job status = completed
   ```

4. **Verify:**
   ```
   GET /products/:id/variants/:id
   → Inventory quantity restored
   ```

---

## Chaos Scenarios

### Chaos Test 1: Job Crash Mid-Run

**Scenario:** Job processor crashes while processing.

**Test:**
1. Enqueue job
2. Simulate crash (kill process mid-execution)
3. Job remains in `processing` status

**Recovery:**
1. Implement job timeout (mark as failed if processing > 5 minutes)
2. Retry job: `POST /admin/jobs/:id/retry`

### Chaos Test 2: Payment Provider Downtime

**Scenario:** Payment provider API is down.

**Test:**
1. Send webhook
2. Webhook processing fails (provider API unavailable)
3. Retry job enqueued

**Recovery:**
1. Retry job processes after backoff
2. If still fails after max attempts → Dead letter
3. Replay dead letter when provider recovers

### Chaos Test 3: Tenant Suspension During Job Processing

**Scenario:** Tenant suspended while job is processing.

**Test:**
1. Enqueue job for tenant
2. Suspend tenant
3. Process job

**Expected:**
- ✅ Job fails with `TENANT_SUSPENDED`
- ✅ Job status = `failed` (no retry)
- ✅ Dead letter created

### Chaos Test 4: Duplicate Webhook

**Scenario:** Payment provider sends same webhook twice.

**Test:**
1. Send webhook (first time)
2. Send same webhook (second time)

**Expected:**
- ✅ First webhook: Processes successfully
- ✅ Second webhook: Returns success immediately (idempotent)
- ✅ No duplicate payment updates

---

## Performance Considerations

- **Job Processing:** Process one job per cron execution (prevents overload)
- **Dead Letter Cleanup:** Archive old dead letters (keep last 90 days)
- **Job Cleanup:** Archive completed jobs (keep last 30 days)
- **Health Checks:** Update health status every 5 minutes

---

## Security Test Checklist

- [ ] Jobs are tenant-scoped (cannot access other tenants)
- [ ] Dead letter events are tenant-scoped
- [ ] Job processors validate tenant active
- [ ] Webhook retries preserve raw payload
- [ ] Dead letter replay requires platform admin
- [ ] Job retry requires platform admin
- [ ] System health is public read (for monitoring)

