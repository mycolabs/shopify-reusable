# Phase 7 Collections Schema

This document defines the collection schemas for Phase 7 (System Hardening & Operations).

## Collection: `jobs`

**Purpose:** Background job queue for async operations with retry logic.

**Why this collection exists:**
- Enables async processing of time-consuming operations
- Provides retry mechanism with exponential backoff
- Ensures idempotent job processing
- Tracks job status and attempts

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | No | Tenant identifier (null for platform jobs) |
| `jobType` | enum | Yes | Job type: `release_inventory_on_order_cancel`, `retry_failed_webhook`, `reconcile_payment_status`, `expire_abandoned_cart`, `sync_usage_counters`, `cleanup_old_rate_limits` |
| `payload` | object | Yes | Job payload (JSON) |
| `status` | enum | Yes | Job status: `pending`, `processing`, `completed`, `failed` |
| `attempts` | number | Yes | Number of attempts (default: 0) |
| `maxAttempts` | number | Yes | Maximum attempts before failure (default: 3) |
| `lastError` | string | No | Last error message (if failed) |
| `nextRunAt` | datetime | Yes | When to run next (for retries) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |
| `completedAt` | datetime | No | ISO 8601 timestamp of completion |

### Indexes

1. **Composite index on `status` + `nextRunAt`**
   - Purpose: Fast lookup of pending jobs ready to run
   - Type: Key

2. **Composite index on `tenantId` + `status`**
   - Purpose: Filter jobs by tenant
   - Type: Key

3. **Index on `jobType`**
   - Purpose: Filter by job type
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("role:platform_admin")
write("role:platform_admin")
read("tenant:{tenantId}")      // If tenantId exists
write("tenant:{tenantId}")      // If tenantId exists
```

**Why these permissions:**
- Server-only writes (Functions only)
- Platform admin can view/manage all jobs
- Tenant-scoped jobs can be read by tenant owner

---

## Collection: `dead_letter_events`

**Purpose:** Append-only log of events that failed after max retries.

**Why this collection exists (APPEND-ONLY):**
1. **Audit Trail:** Complete history of failed events
2. **Manual Recovery:** Admin can replay failed events
3. **Debugging:** Investigate why events failed
4. **Compliance:** Required for financial audit trails
5. **Never Lose Data:** Failed events are preserved

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | No | Tenant identifier (null for platform events) |
| `source` | enum | Yes | Event source: `webhook`, `job`, `payment`, `order` |
| `sourceId` | string | Yes | Source identifier (webhook event ID, job ID, etc.) |
| `payload` | object | Yes | Original payload (JSON, preserved for replay) |
| `error` | string | Yes | Error message |
| `createdAt` | datetime | Yes | ISO 8601 timestamp (immutable) |

### Indexes

1. **Composite index on `tenantId` + `source`**
   - Purpose: Fast lookup by tenant and source
   - Type: Key

2. **Index on `source`**
   - Purpose: Filter by source type
   - Type: Key

3. **Index on `createdAt`**
   - Purpose: Sort by time (for audit trail)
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
- **NO public read** - Dead letter events are private
- Only platform admin can read/write
- Append-only: No update or delete operations

---

## Collection: `migrations`

**Purpose:** Tracks applied database migrations (forward-only).

**Why this collection exists:**
- Prevents duplicate migration execution
- Tracks migration history
- Enables safe migration rollback (via documentation)
- Ensures consistent schema across environments

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `version` | string | Yes | Migration version (e.g., "001", "002") |
| `description` | string | Yes | Migration description |
| `appliedAt` | datetime | Yes | ISO 8601 timestamp of application |

### Indexes

1. **Unique index on `version`**
   - Purpose: Ensure unique migration versions
   - Type: Unique

2. **Index on `appliedAt`**
   - Purpose: Sort by application time
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("role:platform_admin")
write("role:platform_admin")
```

**Why these permissions:**
- Platform admin only
- Migrations are system-level operations

---

## Collection: `system_health`

**Purpose:** Tracks service health status for monitoring.

**Why this collection exists:**
- Monitor service availability
- Track system degradation
- Enable health check endpoints
- Alert on service failures

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `serviceName` | string | Yes | Service name (e.g., "payment", "inventory", "webhook") |
| `status` | enum | Yes | Health status: `healthy`, `degraded`, `down` |
| `meta` | object | Yes | Additional metadata (JSON) |
| `checkedAt` | datetime | Yes | ISO 8601 timestamp of last check |

### Indexes

1. **Unique index on `serviceName`**
   - Purpose: One health record per service
   - Type: Unique

2. **Index on `status`**
   - Purpose: Filter by health status
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("role:platform_admin")
write("role:platform_admin")
read("any")                    // Public read for health checks
```

**Why these permissions:**
- Platform admin can read/write
- Public read enables health check endpoints
- Used by monitoring systems

---

## Collection Creation Checklist

When creating collections in Appwrite:

- [ ] Create `jobs` collection
- [ ] Create `dead_letter_events` collection
- [ ] Create `migrations` collection
- [ ] Create `system_health` collection
- [ ] Set up indexes (see above)
- [ ] Configure document-level permissions
- [ ] Test job enqueueing
- [ ] Test job processing
- [ ] Test dead letter handling
- [ ] Test migration runner

---

## Summary

**Jobs Collection:**
- Background job queue
- Retry logic with exponential backoff
- Tenant-scoped or platform-level

**Dead Letter Events Collection:**
- Append-only failed event log
- Manual recovery support
- Complete audit trail

**Migrations Collection:**
- Forward-only migration tracking
- Prevents duplicate execution
- Migration history

**System Health Collection:**
- Service health monitoring
- Public health check endpoint
- Status tracking

