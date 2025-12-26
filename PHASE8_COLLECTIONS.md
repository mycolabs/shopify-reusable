# Phase 8 Collections Schema

This document defines the collection schemas for Phase 8 (Analytics & Platform Intelligence).

## Collection: `tenant_daily_metrics`

**Purpose:** Stores aggregated daily metrics per tenant for fast analytics queries.

**Why this collection exists:**
- Pre-computed metrics for fast dashboard queries
- Avoids heavy joins on hot paths
- Enables time-series analysis
- Tenant-isolated by default

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `dateKey` | string | Yes | Date key (YYYY-MM-DD) |
| `ordersCount` | number | Yes | Number of orders (default: 0) |
| `revenue` | number | Yes | Total revenue (default: 0) |
| `refunds` | number | Yes | Total refunds (default: 0) |
| `newCustomers` | number | Yes | New customers (default: 0) |
| `updatedAt` | datetime | Yes | ISO 8601 timestamp of last update |

### Indexes

1. **Composite unique index on `tenantId` + `dateKey`**
   - Purpose: One metric record per tenant per day
   - Type: Unique

2. **Composite index on `tenantId` + `dateKey`**
   - Purpose: Fast date range queries
   - Type: Key

3. **Index on `dateKey`**
   - Purpose: Fast filtering by date
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("role:platform_admin")
write("role:platform_admin")
read("role:owner")              // Owner can read their metrics
```

**Why these permissions:**
- Server-only writes (Functions only)
- Owner can read their metrics
- Platform admin can read all metrics

---

## Collection: `tenant_product_metrics`

**Purpose:** Stores aggregated product metrics per tenant for product analytics.

**Why this collection exists:**
- Tracks product performance (views, add-to-cart, purchases)
- Enables top products queries
- Tenant-isolated by default

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `productId` | string (UUID) | Yes | Product identifier |
| `dateKey` | string | Yes | Date key (YYYY-MM-DD) |
| `views` | number | Yes | Product views (default: 0) |
| `addToCart` | number | Yes | Add to cart count (default: 0) |
| `purchases` | number | Yes | Purchase count (default: 0) |
| `updatedAt` | datetime | Yes | ISO 8601 timestamp of last update |

### Indexes

1. **Composite unique index on `tenantId` + `productId` + `dateKey`**
   - Purpose: One metric record per product per day
   - Type: Unique

2. **Composite index on `tenantId` + `dateKey`**
   - Purpose: Fast date range queries
   - Type: Key

3. **Composite index on `tenantId` + `purchases`**
   - Purpose: Fast top products queries
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("role:platform_admin")
write("role:platform_admin")
read("role:owner")              // Owner can read their metrics
```

**Why these permissions:**
- Server-only writes (Functions only)
- Owner can read their metrics
- Platform admin can read all metrics

---

## Collection: `platform_daily_metrics`

**Purpose:** Stores aggregated platform-wide metrics for admin analytics.

**Why this collection exists:**
- Platform-level insights
- MRR calculation
- Churn rate tracking
- Platform growth metrics

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `dateKey` | string | Yes | Date key (YYYY-MM-DD) |
| `totalTenants` | number | Yes | Total tenants (default: 0) |
| `activeTenants` | number | Yes | Active tenants (default: 0) |
| `totalOrders` | number | Yes | Total orders (default: 0) |
| `totalRevenue` | number | Yes | Total revenue (default: 0) |
| `updatedAt` | datetime | Yes | ISO 8601 timestamp of last update |

### Indexes

1. **Unique index on `dateKey`**
   - Purpose: One metric record per day
   - Type: Unique

2. **Index on `dateKey`**
   - Purpose: Fast date range queries
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("role:platform_admin")
write("role:platform_admin")
```

**Why these permissions:**
- Platform admin only
- NO tenant-scoped permissions (platform-level)

---

## Collection: `event_stream`

**Purpose:** Append-only event log for analytics (raw events before aggregation).

**Why this collection exists (APPEND-ONLY):**
1. **Raw Event Log:** Complete history of all events
2. **Late Event Handling:** Can reprocess events that arrive late
3. **Debugging:** Can trace analytics calculations
4. **BI Export:** Can export raw events to BI tools
5. **Never Lose Data:** Events are preserved

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | No | Tenant identifier (null for platform events) |
| `eventType` | enum | Yes | Event type: `order.paid`, `order.refunded`, `order.created`, `product.viewed`, `product.add_to_cart`, `product.purchased`, `customer.created`, `cart.abandoned` |
| `entityType` | string | Yes | Entity type (e.g., "order", "product") |
| `entityId` | string (UUID) | No | Entity identifier |
| `meta` | object | Yes | Event metadata (JSON) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp (immutable) |

### Indexes

1. **Composite index on `tenantId` + `eventType` + `createdAt`**
   - Purpose: Fast filtering by tenant, event type, and time
   - Type: Key

2. **Composite index on `tenantId` + `createdAt`**
   - Purpose: Fast date range queries per tenant
   - Type: Key

3. **Index on `eventType`**
   - Purpose: Filter by event type
   - Type: Key

4. **Index on `createdAt`**
   - Purpose: Sort by time (for event replay)
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("role:platform_admin")
write("role:platform_admin")
read("tenant:{tenantId}")      // If tenantId exists
write("tenant:{tenantId}")     // If tenantId exists
```

**Why these permissions:**
- Server-only writes (Functions only)
- Tenant can read their own events
- Platform admin can read all events
- Append-only: No update or delete operations

---

## Collection Creation Checklist

When creating collections in Appwrite:

- [ ] Create `tenant_daily_metrics` collection
- [ ] Create `tenant_product_metrics` collection
- [ ] Create `platform_daily_metrics` collection
- [ ] Create `event_stream` collection
- [ ] Set up indexes (see above)
- [ ] Configure document-level permissions
- [ ] Test event ingestion
- [ ] Test metrics aggregation
- [ ] Test analytics queries

---

## Summary

**Tenant Daily Metrics Collection:**
- Pre-computed daily metrics per tenant
- Fast dashboard queries
- Tenant-isolated

**Tenant Product Metrics Collection:**
- Product performance metrics
- Top products queries
- Tenant-isolated

**Platform Daily Metrics Collection:**
- Platform-wide metrics
- MRR and churn tracking
- Platform admin only

**Event Stream Collection:**
- Append-only raw event log
- Late event handling
- BI export ready

