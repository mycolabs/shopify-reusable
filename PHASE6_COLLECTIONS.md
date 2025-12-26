# Phase 6 Collections Schema

This document defines the collection schemas for Phase 6 (Admin + Plans + Limits + Rate Limiting + Audit).

## Collection: `plans`

**Purpose:** Stores available subscription plans with limits and features.

**Why this collection exists:**
- Central plan definitions
- Plan limits (maxProducts, maxOrdersPerDay, etc.)
- Feature flags per plan
- Enables plan management without code changes

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `code` | enum | Yes | Plan code: `free`, `starter`, `growth`, `pro` |
| `name` | string | Yes | Plan display name |
| `limits` | object | Yes | Plan limits (JSON): `{ maxProducts: 10, maxOrdersPerDay: 50, ... }` |
| `features` | object | Yes | Feature flags (JSON): `{ enableCOD: true, enableRefunds: false, ... }` |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |

### Indexes

1. **Unique index on `code`**
   - Purpose: Ensure unique plan codes
   - Type: Unique

### Permissions

**Document-level permissions:**
```
read("role:platform_admin")
write("role:platform_admin")
read("any")                    // Public read (tenants can see available plans)
```

**Why these permissions:**
- Platform admin can manage plans
- Public read allows tenants to see available plans
- NO tenant-scoped permissions (plans are global)

---

## Collection: `tenant_plans`

**Purpose:** Stores tenant plan assignments and subscription status.

**Why this collection exists:**
- Links tenants to plans
- Tracks subscription status (active, past_due, suspended)
- Stores billing metadata
- Enables plan-based limit enforcement

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `planCode` | enum | Yes | Plan code: `free`, `starter`, `growth`, `pro` |
| `status` | enum | Yes | Subscription status: `active`, `past_due`, `suspended` |
| `startedAt` | datetime | Yes | When plan started |
| `renewAt` | datetime | Yes | When plan renews |
| `metadata` | object | Yes | Additional metadata (JSON) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite index on `tenantId`**
   - Purpose: Fast lookup of tenant plan
   - Type: Key

2. **Composite index on `tenantId` + `status`**
   - Purpose: Filter active subscriptions
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("role:platform_admin")
write("role:platform_admin")
read("role:owner")              // Owner can read their plan
```

**Why these permissions:**
- Server-only writes (Functions only)
- Owner can read their plan
- Platform admin can manage all plans

---

## Collection: `usage_counters`

**Purpose:** Rolling counters for plan limit enforcement (per day/period).

**Why this collection exists:**
- Tracks usage per tenant per day
- Enables `maxOrdersPerDay` enforcement
- Tracks `productsActive` count
- Tracks `storageUsedMB` (optional)

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `dateKey` | string | Yes | Date key (YYYY-MM-DD) or period key |
| `ordersCreated` | number | Yes | Orders created today (default: 0) |
| `productsActive` | number | Yes | Active products count (default: 0) |
| `storageUsedMB` | number | No | Storage used in MB (default: 0) |
| `updatedAt` | datetime | Yes | ISO 8601 timestamp of last update |

### Indexes

1. **Composite unique index on `tenantId` + `dateKey`**
   - Purpose: One counter per tenant per day
   - Type: Unique

2. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("role:platform_admin")
write("role:platform_admin")
read("role:owner")              // Owner can read their usage
```

**Why these permissions:**
- Server-only writes (Functions only)
- Owner can read their usage
- Platform admin can read all usage

---

## Collection: `feature_overrides`

**Purpose:** Optional feature overrides per tenant (merges with plan features).

**Why this collection exists:**
- Allows platform admin to enable/disable features per tenant
- Useful for beta testing or custom enterprise features
- Merges with plan features to get effective features

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `overrides` | object | Yes | Feature overrides (JSON): `{ enableCOD: true, ... }` |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Unique index on `tenantId`**
   - Purpose: One override record per tenant
   - Type: Unique

### Permissions

**Document-level permissions:**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("role:platform_admin")
write("role:platform_admin")
```

**Why these permissions:**
- Server-only writes (Functions only)
- Platform admin can manage overrides
- NO public read (overrides are private)

---

## Collection: `admin_actions`

**Purpose:** Append-only audit log for platform admin actions.

**Why this collection exists (APPEND-ONLY):**
1. **Audit Trail:** Complete history of admin actions
2. **Compliance:** Required for regulatory compliance
3. **Security:** Track who did what and when
4. **Debugging:** Can trace admin operations
5. **Accountability:** Prevents tampering with admin history

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `actorId` | string (UUID) | Yes | Platform admin user ID |
| `actionType` | enum | Yes | Action type: `set_plan`, `suspend_tenant`, `reactivate_tenant`, `refund_override`, `update_limits`, `update_features` |
| `tenantId` | string (UUID) | No | Tenant ID (null for global actions) |
| `meta` | object | Yes | Additional metadata (JSON) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp (immutable) |

### Indexes

1. **Composite index on `tenantId` + `createdAt`**
   - Purpose: Fast lookup of tenant admin actions
   - Type: Key

2. **Index on `actionType`**
   - Purpose: Filter by action type
   - Type: Key

3. **Index on `createdAt`**
   - Purpose: Sort by time (for audit trail)
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("role:platform_admin")
write("role:platform_admin")
```

**Why these permissions:**
- **NO tenant-scoped permissions** - Admin actions are platform-level
- Only platform admin can read/write
- Append-only: No update or delete operations

---

## Collection: `rate_limit_buckets`

**Purpose:** Rate limiting buckets (sliding window counters).

**Why this collection exists:**
- Implements rate limiting without Redis
- Tracks request counts per scope (tenant/user/IP)
- Window-based expiration (auto-reset)

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `scope` | enum | Yes | Scope: `tenant`, `user`, `ip` |
| `scopeId` | string | Yes | Scope identifier (tenantId, userId, or IP) |
| `windowKey` | string | Yes | Window key (e.g., "2024-01-01T10:00") |
| `count` | number | Yes | Request count in window (default: 0) |
| `resetAt` | datetime | Yes | When window resets |

### Indexes

1. **Composite unique index on `scope` + `scopeId` + `windowKey`**
   - Purpose: One bucket per scope per window
   - Type: Unique

2. **Composite index on `scope` + `scopeId`**
   - Purpose: Fast lookup by scope
   - Type: Key

### Permissions

**Document-level permissions:**
```
read("role:platform_admin")
write("role:platform_admin")
```

**Why these permissions:**
- **Server-only** - No client access
- Only platform admin can read (for debugging)
- Functions write buckets

---

## Permission Strategy Summary

### Plans
- **Read:** Public (any), Platform admin
- **Write:** Platform admin only
- **Rationale:** Tenants need to see available plans

### Tenant Plans
- **Read:** Tenant owner, Platform admin
- **Write:** Server-only (Functions)
- **Rationale:** Owner can see their plan, admin manages

### Usage Counters
- **Read:** Tenant owner, Platform admin
- **Write:** Server-only (Functions)
- **Rationale:** Owner can see usage, Functions track usage

### Feature Overrides
- **Read:** Platform admin
- **Write:** Server-only (Functions)
- **Rationale:** Admin-only feature management

### Admin Actions
- **Read:** Platform admin
- **Write:** Server-only (Functions)
- **Rationale:** Admin audit log, append-only

### Rate Limit Buckets
- **Read:** Platform admin
- **Write:** Server-only (Functions)
- **Rationale:** Internal rate limiting, no client access

---

## Collection Creation Checklist

When creating collections in Appwrite:

- [ ] Create `plans` collection
- [ ] Create `tenant_plans` collection
- [ ] Create `usage_counters` collection
- [ ] Create `feature_overrides` collection (optional)
- [ ] Create `admin_actions` collection
- [ ] Create `rate_limit_buckets` collection
- [ ] Set up indexes (see above)
- [ ] Configure document-level permissions
- [ ] Seed default plans (free, starter, growth, pro)
- [ ] Test plan assignment
- [ ] Test limit enforcement
- [ ] Test rate limiting
- [ ] Test audit logging

