# Analytics Flow Diagram

## Event Ingestion Flow

```
┌─────────────────┐
│  Core Operation │
│  (Checkout/     │
│   Payment/      │
│   Refund)       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Record Event    │
│ (non-blocking)  │
│ AnalyticsIngest │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Event Stream   │
│  (append-only)  │
└─────────────────┘
```

## Aggregation Flow

```
┌─────────────────┐
│  Daily Cron     │
│  (2:00 AM)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Enqueue Job     │
│ aggregate_      │
│ analytics       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Process Job     │
│ (Background)    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Get Events      │
│ for Yesterday   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Aggregate by    │
│ Tenant          │
└────────┬────────┘
         │
         ├─────────────────┬─────────────────┐
         ▼                 ▼                 ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ Tenant Daily │  │ Tenant       │  │ Platform     │
│ Metrics      │  │ Product      │  │ Daily        │
│              │  │ Metrics      │  │ Metrics      │
└──────────────┘  └──────────────┘  └──────────────┘
```

## Query Flow

```
┌─────────────────┐
│  Analytics      │
│  Query          │
│  (Dashboard)    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Pre-computed   │
│  Metrics        │
│  (Fast Query)   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Response       │
│  (< 100ms)      │
└─────────────────┘
```

## Late Event Handling Flow

```
┌─────────────────┐
│  Event Arrives   │
│  Late            │
│  (Next Day)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Event Stream   │
│  (with old      │
│   dateKey)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Re-run         │
│  Aggregation    │
│  for Old Date   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Update Metrics │
│  (Idempotent)   │
└─────────────────┘
```

## Sample Dashboard Queries

### Query 1: Daily Revenue Trend

```typescript
// Get daily metrics for last 30 days
const metrics = await tenantDailyMetricsRepo.getByDateRange(
  tenantId,
  startDate, // 30 days ago
  endDate    // today
);

// Response format:
[
  { dateKey: '2024-01-01', revenue: 1000.00, ordersCount: 10 },
  { dateKey: '2024-01-02', revenue: 1500.00, ordersCount: 15 },
  ...
]
```

### Query 2: Top Products

```typescript
// Get top products for date range
const topProducts = await tenantProductMetricsRepo.getTopProducts(
  tenantId,
  startDate,
  endDate,
  10 // limit
);

// Response format:
[
  { productId: 'product-1', purchases: 100, revenue: 10000.00 },
  { productId: 'product-2', purchases: 80, revenue: 8000.00 },
  ...
]
```

### Query 3: Platform MRR

```typescript
// Get platform metrics
const metrics = await platformAnalyticsService.getPlatformMetrics(
  startDate,
  endDate
);

// Response includes:
{
  mrr: 50000.00,
  churnRate: 2.5,
  tenants: {
    total: 100,
    active: 85,
    new: 10
  }
}
```

## Event → Metric Mapping

### Order Events

| Event Type | Metric Field | Value |
|------------|--------------|-------|
| `order.created` | `ordersCount` | +1 |
| `order.paid` | `revenue` | +amount |
| `order.refunded` | `refunds` | +amount |

### Product Events

| Event Type | Metric Field | Value |
|------------|--------------|-------|
| `product.viewed` | `views` | +1 |
| `product.add_to_cart` | `addToCart` | +1 |
| `product.purchased` | `purchases` | +1 |

### Customer Events

| Event Type | Metric Field | Value |
|------------|--------------|-------|
| `customer.created` | `newCustomers` | +1 |

## Aggregation Strategy

### Tenant Daily Metrics

```
For each tenant:
  For each day:
    Sum ordersCount from order.created events
    Sum revenue from order.paid events
    Sum refunds from order.refunded events
    Count newCustomers from customer.created events
```

### Tenant Product Metrics

```
For each tenant:
  For each product:
    For each day:
      Count views from product.viewed events
      Count addToCart from product.add_to_cart events
      Count purchases from product.purchased events
```

### Platform Daily Metrics

```
For each day:
  Count totalTenants (from tenants collection)
  Count activeTenants (status = 'active')
  Sum totalOrders (from all tenant_daily_metrics)
  Sum totalRevenue (from all tenant_daily_metrics)
```

