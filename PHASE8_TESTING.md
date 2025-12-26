# Phase 8 Testing Guide

## Test Checklist with Example Payloads

### Test 1: Tenant Isolation - Analytics Queries

**Setup:**
1. Create tenant-1 and tenant-2
2. Create orders for tenant-1

**Test:**
```bash
# Tenant-1 queries analytics
GET /analytics/overview?startDate=2024-01-01&endDate=2024-01-31
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-1

# Tenant-2 queries analytics
GET /analytics/overview?startDate=2024-01-01&endDate=2024-01-31
Headers:
  X-User-Id: user-owner-2
  X-Tenant-Id: tenant-2
```

**Expected:**
- ✅ Tenant-1 sees their orders
- ✅ Tenant-2 sees empty/zero metrics (no cross-tenant data)

---

### Test 2: Daily Metrics Aggregation

**Setup:**
1. Create orders on 2024-01-01
2. Record events: `order.created`, `order.paid`

**Test:**
```bash
# Enqueue aggregation job for 2024-01-01
POST /admin/jobs
Body:
{
  "jobType": "aggregate_analytics",
  "payload": {
    "dateKey": "2024-01-01"
  },
  "tenantId": "tenant-1"
}

# Process job
POST /admin/jobs/process

# Query daily metrics
GET /analytics/overview?startDate=2024-01-01&endDate=2024-01-01
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-1
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": {
    "dateRange": {
      "start": "2024-01-01",
      "end": "2024-01-01"
    },
    "orders": {
      "total": 5,
      "revenue": 500.00,
      "averageOrderValue": 100.00
    },
    "customers": {
      "new": 3,
      "total": 3
    },
    "products": {
      "topSelling": [...]
    }
  }
}
```

**Verify:**
- ✅ Orders count matches
- ✅ Revenue matches
- ✅ Metrics aggregated correctly

---

### Test 3: Late Event Handling

**Setup:**
1. Create order on 2024-01-01
2. Run aggregation job for 2024-01-01
3. Create late event for 2024-01-01 (arrives on 2024-01-02)

**Test:**
```bash
# Day 1: Create order and aggregate
POST /checkout (on 2024-01-01)
→ Records order.created event

POST /admin/jobs/process (aggregate for 2024-01-01)
→ Aggregates metrics

# Day 2: Late event arrives
POST /payments/webhook/razorpay (on 2024-01-02, but for order from 2024-01-01)
→ Records order.paid event with createdAt = 2024-01-01

# Re-run aggregation for 2024-01-01
POST /admin/jobs
Body:
{
  "jobType": "aggregate_analytics",
  "payload": {
    "dateKey": "2024-01-01"
  },
  "tenantId": "tenant-1"
}

POST /admin/jobs/process
```

**Verify:**
- ✅ Late event included in metrics
- ✅ Revenue updated correctly
- ✅ Aggregation is idempotent (safe to re-run)

---

### Test 4: Non-Blocking Event Ingestion

**Setup:**
1. Simulate analytics service failure

**Test:**
```bash
# Create order (analytics service will fail)
POST /checkout
Headers:
  X-User-Id: user-123
  X-Tenant-Id: tenant-1

Body:
{
  "cartId": "cart-123",
  "idempotencyKey": "key-123",
  ...
}
```

**Expected:**
- ✅ Order created successfully
- ✅ Analytics event recording fails silently
- ✅ No error returned to client

**Verify Logs:**
- ✅ Warning logged: "Failed to record analytics event"
- ✅ Order creation succeeds

---

### Test 5: Product Metrics Aggregation

**Setup:**
1. Create product
2. Record product events: `product.viewed`, `product.add_to_cart`, `product.purchased`

**Test:**
```bash
# Record product events (via AnalyticsIngestService)
POST /analytics/events (internal)
Body:
{
  "eventType": "product.viewed",
  "tenantId": "tenant-1",
  "entityType": "product",
  "entityId": "product-123",
  "meta": {}
}

# Run aggregation
POST /admin/jobs/process

# Query product metrics
GET /analytics/products?startDate=2024-01-01&endDate=2024-01-31
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-1
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "productId": "product-123",
      "title": "Product Name",
      "sales": 10,
      "revenue": 1000.00
    }
  ]
}
```

---

### Test 6: Platform Analytics

**Setup:**
1. Platform admin user

**Test:**
```bash
GET /admin/analytics/platform?startDate=2024-01-01&endDate=2024-01-31
Headers:
  X-User-Id: platform-admin-1
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": {
    "dateRange": {
      "start": "2024-01-01",
      "end": "2024-01-31"
    },
    "tenants": {
      "total": 100,
      "active": 85,
      "new": 10
    },
    "orders": {
      "total": 10000,
      "revenue": 1000000.00
    },
    "mrr": 50000.00,
    "churnRate": 2.5
  }
}
```

**Verify:**
- ✅ Platform metrics aggregated
- ✅ No tenant-specific data exposed
- ✅ MRR and churn calculated

---

### Test 7: Date Range Queries

**Test:**
```bash
GET /analytics/overview?startDate=2024-01-01&endDate=2024-01-31
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-1
```

**Expected:**
- ✅ Returns metrics for entire date range
- ✅ Aggregates across all days
- ✅ Calculates totals correctly

---

### Test 8: Empty Date Range

**Test:**
```bash
GET /analytics/overview?startDate=2024-12-01&endDate=2024-12-31
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-1
```

**Expected:**
- ✅ Returns zero metrics (no data for date range)
- ✅ No errors
- ✅ Empty arrays for top products

---

## Integration Test Flow

### Complete Flow: Order Creation → Event Recording → Aggregation → Query

1. **Create Order:**
   ```
   POST /checkout
   → Creates order
   → Records order.created event (non-blocking)
   ```

2. **Payment Webhook:**
   ```
   POST /payments/webhook/razorpay
   → Processes payment
   → Records order.paid event (non-blocking)
   ```

3. **Aggregate Metrics:**
   ```
   POST /admin/jobs/process (cron, daily at 2 AM)
   → Aggregates events for yesterday
   → Updates daily metrics
   ```

4. **Query Analytics:**
   ```
   GET /analytics/overview
   → Returns pre-computed metrics
   → Fast response (< 100ms)
   ```

---

## Edge Cases

### Edge Case 1: Multiple Events Same Order

**Scenario:** Order created, paid, refunded on same day.

**Test:**
```
1. Create order → order.created event
2. Pay order → order.paid event
3. Refund order → order.refunded event
4. Aggregate metrics
```

**Expected:**
- ✅ Orders count = 1 (not 3)
- ✅ Revenue = order amount
- ✅ Refunds = refund amount
- ✅ Net revenue = revenue - refunds

### Edge Case 2: Event Arrives Before Order

**Scenario:** Payment webhook arrives before order is fully created.

**Test:**
```
1. Payment webhook arrives (order not found yet)
2. Order created later
3. Aggregate metrics
```

**Expected:**
- ✅ Event recorded (orderId = null initially)
- ✅ Aggregation handles missing order gracefully
- ✅ Late aggregation includes event when order exists

### Edge Case 3: Tenant Suspended During Aggregation

**Scenario:** Tenant suspended while aggregation job runs.

**Test:**
```
1. Enqueue aggregation job
2. Suspend tenant
3. Process aggregation job
```

**Expected:**
- ✅ Job fails with TENANT_SUSPENDED
- ✅ Job marked as failed (no retry)
- ✅ Dead letter created

---

## Performance Test

### Test: Query Performance

**Setup:**
1. Create 1000 orders over 30 days
2. Aggregate all metrics

**Test:**
```bash
GET /analytics/overview?startDate=2024-01-01&endDate=2024-01-31
```

**Expected:**
- ✅ Response time < 100ms
- ✅ No heavy joins (pre-computed metrics)
- ✅ Fast dashboard load

---

## Security Test Checklist

- [ ] Tenant-1 cannot see Tenant-2's analytics
- [ ] Non-admin cannot access platform analytics
- [ ] Event ingestion doesn't expose sensitive data
- [ ] Metrics queries are tenant-scoped
- [ ] Platform metrics don't impact tenant performance

