# Appwrite Collections Schema

This document defines the collection schemas for Phase 1 of the multi-tenant backend.

## Collection: `tenants`

**Purpose:** Stores core tenant (store) information. Each document represents one store.

**Why this collection exists:**
- Central tenant registry
- Enables tenant lookup by slug (for storefront URLs)
- Stores tenant metadata (name, slug, status)
- Foundation for all tenant-scoped operations

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Unique tenant identifier (used for filtering) |
| `name` | string | Yes | Display name of the store (e.g., "My Awesome Store") |
| `slug` | string | Yes | URL-friendly identifier (e.g., "my-awesome-store") - MUST be unique |
| `status` | enum | Yes | Tenant status: `active`, `suspended`, `trial`, `cancelled` |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Unique index on `tenantId`**
   - Purpose: Fast lookup by tenantId
   - Type: Unique

2. **Unique index on `slug`**
   - Purpose: Fast lookup by slug (for storefront URLs)
   - Type: Unique

3. **Index on `status`**
   - Purpose: Filter active tenants
   - Type: Key

### Permissions

**Document-level permissions (set on creation):**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("role:owner")
write("role:owner")
```

**Why these permissions:**
- `read("tenant:{tenantId}")`: Only users with membership in this tenant can read
- `write("tenant:{tenantId}")`: Only users with membership in this tenant can write
- `read("role:owner")`: Owners can read tenant data
- `write("role:owner")`: Owners can update tenant data

**Security:**
- Even if a user knows another tenant's `tenantId`, they cannot read it without membership
- Appwrite enforces these permissions at the database level

---

## Collection: `memberships`

**Purpose:** Manages user-tenant relationships. Each document represents one user's membership in one tenant.

**Why this collection exists:**
- Enables multi-tenancy: users can belong to multiple tenants
- Stores role assignments (owner, staff)
- Enables tenant context resolution (userId → membership → tenantId)
- Foundation for access control

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (foreign key to tenants) |
| `userId` | string (UUID) | Yes | Appwrite user ID (foreign key to Appwrite Users) |
| `role` | enum | Yes | User role: `owner`, `staff`, `customer`, `platform_admin` |
| `status` | enum | Yes | Membership status: `active`, `inactive` (soft delete) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite unique index on `tenantId` + `userId`**
   - Purpose: Ensure one membership per user per tenant
   - Type: Unique

2. **Index on `userId`**
   - Purpose: Fast lookup of all tenants a user belongs to
   - Type: Key

3. **Index on `tenantId`**
   - Purpose: Fast lookup of all members of a tenant
   - Type: Key

4. **Index on `status`**
   - Purpose: Filter active memberships
   - Type: Key

### Permissions

**Document-level permissions (set on creation):**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("role:owner")
write("role:owner")
```

**Why these permissions:**
- `read("tenant:{tenantId}")`: Only users with membership in this tenant can read memberships
- `write("tenant:{tenantId}")`: Only users with membership in this tenant can write memberships
- `read("role:owner")`: Owners can read all memberships in their tenant
- `write("role:owner")`: Owners can add/remove members

**Security:**
- Users cannot see memberships for tenants they don't belong to
- Even if a user knows another tenant's `tenantId`, they cannot query its memberships

---

## Collection: `users` (Optional Mapping Layer)

**Note:** This collection is **optional**. Appwrite already has a Users collection. This would only be needed if you want to store additional metadata or a default tenant preference.

**Purpose (if implemented):** Store user preferences or default tenant selection.

**Why this collection might exist:**
- Store user's default tenant (for admin portal when user belongs to multiple tenants)
- Store user preferences
- Store user metadata not available in Appwrite Users

### Schema (if implemented)

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID (or use userId as $id) |
| `userId` | string (UUID) | Yes | Appwrite user ID (unique, matches Appwrite Users) |
| `defaultTenantId` | string (UUID) | No | User's default tenant (for admin portal) |
| `preferences` | object | No | User preferences JSON |

### Indexes

1. **Unique index on `userId`**
   - Purpose: One record per user
   - Type: Unique

### Permissions

**Document-level permissions:**
```
read("user:{userId}")
write("user:{userId}")
```

**Why these permissions:**
- Users can only read/write their own user record

---

## Security Strategy Summary

### Tenant Isolation Enforcement

1. **Application Level (Code):**
   - Every repository method filters by `tenantId`
   - Tenant Context validation ensures user has membership
   - Services enforce role-based access control

2. **Database Level (Permissions):**
   - Document-level permissions use `tenant:{tenantId}` pattern
   - Appwrite SDK automatically filters queries by user permissions
   - Even if code has bugs, database prevents cross-tenant access

3. **Query Level:**
   - All queries MUST include `tenantId` filter
   - Never query by document ID alone without `tenantId` validation

### Why This Works

**Defense in Depth:**
- Multiple layers of security (code + database + queries)
- If one layer fails, others prevent unauthorized access

**Appwrite Permission System:**
- Appwrite enforces permissions at the SDK level
- Users cannot query collections they don't have permission for
- Even if a user knows a document ID, they cannot access it without proper permissions

**Example Attack Prevention:**

**Attack:** User tries to access tenant `tenant-123` by guessing document ID.

**Prevention:**
1. User must provide `X-Tenant-Id: tenant-123` header
2. Function validates user has membership for `tenant-123`
3. Query filters by `tenantId = tenant-123`
4. Document permissions require `read("tenant:tenant-123")`
5. If user doesn't have membership, Appwrite SDK rejects query

**Result:** Attack fails at multiple layers.

---

## Collection Creation Checklist

When creating collections in Appwrite:

- [ ] Create `tenants` collection
- [ ] Create `memberships` collection
- [ ] Set up indexes (see above)
- [ ] Configure collection-level permissions (if any)
- [ ] Test document creation with proper permissions
- [ ] Verify queries are filtered by `tenantId`
- [ ] Test cross-tenant access is blocked

---

## Migration Notes

If you need to add collections later:

1. **Always include `tenantId`** on every document
2. **Set document-level permissions** using `tenant:{tenantId}` pattern
3. **Create indexes** on `tenantId` for performance
4. **Update repositories** to filter by `tenantId`
5. **Update services** to validate tenant context

