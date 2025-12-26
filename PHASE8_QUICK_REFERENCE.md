# Phase 8 Quick Reference

## Folder Structure Changes

```
functions/src/
├── repositories/
│   ├── tenant-daily-metrics.repository.ts    ✅ NEW
│   ├── tenant-product-metrics.repository.ts  ✅ NEW
│   ├── platform-daily-metrics.repository.ts ✅ NEW
│   └── event-stream.repository.ts           ✅ NEW
├── services/
│   ├── analytics-ingest.service.ts           ✅ NEW
│   ├── tenant-analytics.service.ts          ✅ NEW
│   └── platform-analytics.service.ts         ✅ NEW
├── processors/
│   └── analytics-aggregation.processor.ts    ✅ NEW
└── routes/
    └── analytics.routes.ts                  ✅ NEW
```

## Collections

1. **`tenant_daily_metrics`** - Daily metrics per tenant
2. **`tenant_product_metrics`** - Product metrics per tenant
3. **`platform_daily_metrics`** - Platform-wide metrics
4. **`event_stream`** - Append-only event log

## Key Endpoints

### Tenant Analytics
- `GET /analytics/overview` - Get analytics overview
- `GET /analytics/products` - Get top products

### Platform Analytics (Admin)
- `GET /admin/analytics/platform` - Get platform metrics
- `GET /admin/analytics/tenants` - Get tenant summary

## Event Types

- `order.created` - Order created
- `order.paid` - Order paid
- `order.refunded` - Order refunded
- `product.viewed` - Product viewed
- `product.add_to_cart` - Product added to cart
- `product.purchased` - Product purchased
- `customer.created` - Customer created
- `cart.abandoned` - Cart abandoned

## Analytics Flow

```
Core Operation
    ↓
Record Event (non-blocking)
    ↓
Event Stream
    ↓
Daily Aggregation Job
    ↓
Daily Metrics (pre-computed)
    ↓
Analytics Query (fast)
```

## Service Usage

### Record Event
```typescript
const analyticsIngest = new AnalyticsIngestService();

await analyticsIngest.recordEvent({
  eventType: 'order.paid',
  tenantId: 'tenant-123',
  entityType: 'order',
  entityId: 'order-123',
  meta: {
    amount: 100.00,
    currency: 'USD',
  },
});
```

### Get Tenant Analytics
```typescript
const tenantAnalytics = new TenantAnalyticsService();

const overview = await tenantAnalytics.getOverview(
  'tenant-123',
  '2024-01-01',
  '2024-01-31'
);
```

### Get Platform Analytics
```typescript
const platformAnalytics = new PlatformAnalyticsService();

const metrics = await platformAnalytics.getPlatformMetrics(
  '2024-01-01',
  '2024-01-31'
);
```

## Aggregation Job

### Enqueue Aggregation Job
```typescript
const jobService = new JobService();

await jobService.enqueueJob({
  jobType: 'aggregate_analytics',
  payload: {
    dateKey: '2024-01-01',
  },
  tenantId: 'tenant-123', // Optional, null for platform-wide
});
```

### Daily Cron Setup
```
Function: POST /admin/jobs/process
Schedule: Daily at 2:00 AM
Payload: Process aggregate_analytics jobs
```

## Event Ingestion Points

1. **Checkout:** `order.created`
2. **Payment Webhook:** `order.paid`
3. **Refund:** `order.refunded`
4. **Product View:** TODO (frontend)
5. **Add to Cart:** TODO (frontend)

## Metrics Computed

### Tenant Daily Metrics
- `ordersCount` - Number of orders
- `revenue` - Total revenue
- `refunds` - Total refunds
- `newCustomers` - New customers

### Tenant Product Metrics
- `views` - Product views
- `addToCart` - Add to cart count
- `purchases` - Purchase count

### Platform Daily Metrics
- `totalTenants` - Total tenants
- `activeTenants` - Active tenants
- `totalOrders` - Total orders
- `totalRevenue` - Total revenue

## Testing Checklist

- [ ] Tenant isolation (no cross-tenant data)
- [ ] Daily rollups (metrics aggregated correctly)
- [ ] Late event handling (events arriving late)
- [ ] Non-blocking ingestion (doesn't fail core operations)
- [ ] Platform analytics (admin only)
- [ ] Date range queries (correct aggregation)

## Performance Notes

- **Event Ingestion:** Non-blocking (fire-and-forget)
- **Aggregation:** Background jobs (doesn't block core flows)
- **Queries:** Pre-computed metrics (< 100ms response time)
- **Late Events:** Reprocessable (idempotent aggregation)

