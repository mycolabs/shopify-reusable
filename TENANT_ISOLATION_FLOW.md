# Tenant Isolation Flow - Detailed Explanation

This document explains how tenant isolation is enforced throughout the system, from request to database.

## Overview

Tenant isolation is enforced at **three layers**:
1. **Application Layer** (Code validation)
2. **Database Layer** (Appwrite permissions)
3. **Query Layer** (tenantId filtering)

## Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT REQUEST                           │
│  Headers: X-User-Id, X-Tenant-Id (or X-Tenant-Slug)            │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    TENANT CONTEXT RESOLUTION                      │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ 1. Extract userId, tenantId, tenantSlug from headers   │  │
│  │ 2. Check if user is platform admin                      │  │
│  │ 3. Resolve tenantId:                                     │  │
│  │    - If tenantSlug → query tenants by slug              │  │
│  │    - If tenantId → validate user has membership        │  │
│  │    - If only userId → get first membership              │  │
│  │ 4. Build TenantContext object                           │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                      SERVICE LAYER VALIDATION                     │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ 1. Validate context.tenantId matches requested tenantId│  │
│  │ 2. Validate user has required role (owner/staff)        │  │
│  │ 3. Enforce business rules                                │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    REPOSITORY LAYER QUERY                        │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ 1. ALWAYS filter by tenantId in query                    │  │
│  │ 2. Never query by document ID alone                      │  │
│  │ 3. Validate tenantId matches after fetch                 │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    APPWRITE PERMISSION CHECK                     │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ 1. Appwrite SDK checks document permissions             │  │
│  │ 2. User must have read("tenant:{tenantId}") permission │  │
│  │ 3. If no permission → query returns empty/error        │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                         DATABASE                                 │
│  Returns only documents user has permission to read             │
└─────────────────────────────────────────────────────────────────┘
```

## Detailed Flow: Store Admin Request

### Scenario: Store owner lists members of their tenant

**Step 1: Client Request**
```
GET /tenants/tenant-123/members
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-123
```

**Step 2: Tenant Context Resolution** (`src/context/tenant-context.ts`)

```typescript
// Extract from headers
userId = "user-owner-1"
tenantId = "tenant-123"

// Check platform admin (no)

// Validate membership exists
membership = await membershipRepo.getByTenantAndUser("tenant-123", "user-owner-1")
// Returns: { tenantId: "tenant-123", userId: "user-owner-1", role: "owner" }

// Build context
context = {
  requestId: "req_123",
  tenantId: "tenant-123",
  userId: "user-owner-1",
  role: "owner",
  isPlatformAdmin: false
}
```

**Step 3: Service Layer Validation** (`src/services/membership.service.ts`)

```typescript
// Validate context matches requested tenant
if (context.tenantId !== requestedTenantId && !context.isPlatformAdmin) {
  throw ForbiddenError // ✅ Passes: context.tenantId === "tenant-123"
}

// Validate role
if (context.role !== "owner" && !context.isPlatformAdmin) {
  throw ForbiddenError // ✅ Passes: context.role === "owner"
}
```

**Step 4: Repository Query** (`src/repositories/membership.repository.ts`)

```typescript
// Query with tenantId filter
result = await db.listDocuments(
  collectionId,
  [
    Query.equal('tenantId', 'tenant-123'), // ✅ ALWAYS filter by tenantId
    Query.equal('status', 'active')
  ]
)
```

**Step 5: Appwrite Permission Check**

Appwrite SDK checks:
- User has `read("tenant:tenant-123")` permission? ✅ Yes (has membership)
- Document has `read("tenant:tenant-123")` permission? ✅ Yes (set on creation)

**Result:** Query succeeds, returns memberships for tenant-123 only.

---

## Detailed Flow: Cross-Tenant Attack Prevention

### Scenario: Malicious user tries to access another tenant's data

**Step 1: Malicious Request**
```
GET /tenants/tenant-456/members
Headers:
  X-User-Id: user-owner-1  (belongs to tenant-123)
  X-Tenant-Id: tenant-456  (trying to access tenant-456)
```

**Step 2: Tenant Context Resolution**

```typescript
userId = "user-owner-1"
tenantId = "tenant-456"

// Validate membership
membership = await membershipRepo.getByTenantAndUser("tenant-456", "user-owner-1")
// Returns: null (user has no membership in tenant-456)

// ❌ THROWS UnauthorizedError
throw new UnauthorizedError("User user-owner-1 does not have access to tenant tenant-456")
```

**Attack Blocked at Step 2:** User cannot even proceed to service layer.

**Alternative Attack:** What if attacker provides `X-Tenant-Id: tenant-123` but requests `tenant-456`?

**Step 3: Service Layer Validation**

```typescript
// Extract tenantId from URL path
requestedTenantId = "tenant-456"  // from URL

// Validate context matches requested tenant
if (context.tenantId !== requestedTenantId && !context.isPlatformAdmin) {
  // context.tenantId = "tenant-123"
  // requestedTenantId = "tenant-456"
  // ❌ THROWS ForbiddenError
  throw new ForbiddenError("Cannot access members outside your tenant")
}
```

**Attack Blocked at Step 3:** Service layer validates URL matches context.

**Alternative Attack:** What if attacker bypasses code and queries database directly?

**Step 4: Database Permission Check**

Even if attacker bypasses code, Appwrite SDK enforces permissions:

```typescript
// Attacker tries direct query
result = await db.listDocuments(
  collectionId,
  [Query.equal('tenantId', 'tenant-456')]
)

// Appwrite checks: Does user have read("tenant:tenant-456") permission?
// ❌ NO - User only has read("tenant:tenant-123")
// Result: Empty array or permission denied error
```

**Attack Blocked at Step 4:** Database-level permissions prevent access.

---

## Detailed Flow: Storefront Customer Request

### Scenario: Customer browses storefront (public access)

**Step 1: Client Request**
```
GET /tenants/by-slug/my-store
Headers: (none - public access)
```

**Step 2: Tenant Context Resolution**

```typescript
userId = undefined
tenantSlug = "my-store"  // from URL

// Resolve tenantId from slug
tenant = await tenantRepo.getBySlug("my-store")
// Returns: { tenantId: "tenant-123", slug: "my-store", status: "active" }

// Build public context (no userId)
context = {
  requestId: "req_123",
  tenantId: "tenant-123",
  userId: "",  // Empty - no authenticated user
  role: "customer",
  isPlatformAdmin: false
}
```

**Step 3: Service Layer**

```typescript
// Get tenant by slug (public read)
tenant = await tenantService.getTenantBySlug("my-store")
// Only returns if status === "active"
```

**Step 4: Repository Query**

```typescript
// Query by slug (public read)
result = await db.listDocuments(
  collectionId,
  [Query.equal('slug', 'my-store')]
)
```

**Step 5: Appwrite Permission Check**

For public reads, documents must have `read("any")` permission:
- Published products: `read("any")` ✅
- Tenant data: `read("tenant:tenant-123")` ❌ (not public)

**Result:** Only public data (published products) is accessible. Tenant admin data is protected.

---

## Security Guarantees

### Guarantee 1: No Cross-Tenant Reads

**Enforced by:**
1. ✅ Context resolution validates membership
2. ✅ Service layer validates context matches request
3. ✅ Repository always filters by tenantId
4. ✅ Database permissions require `read("tenant:{tenantId}")`

**Attack Vector:** User tries to read tenant-456's data
**Result:** Blocked at multiple layers

---

### Guarantee 2: No Cross-Tenant Writes

**Enforced by:**
1. ✅ Context resolution validates membership
2. ✅ Service layer validates context matches request
3. ✅ Repository always filters by tenantId
4. ✅ Database permissions require `write("tenant:{tenantId}")`

**Attack Vector:** User tries to create order in tenant-456
**Result:** Blocked at context resolution (no membership)

---

### Guarantee 3: Role-Based Access Control

**Enforced by:**
1. ✅ Context includes role from membership
2. ✅ Service layer validates role before operations
3. ✅ Staff cannot add members (only owners)

**Attack Vector:** Staff member tries to add another staff member
**Result:** Blocked at service layer (403 Forbidden)

---

### Guarantee 4: Public Storefront Isolation

**Enforced by:**
1. ✅ Public requests resolve tenantId from slug
2. ✅ Only active tenants are accessible
3. ✅ Public data has `read("any")` permission
4. ✅ Private data has `read("tenant:{tenantId}")` permission

**Attack Vector:** Public user tries to access tenant admin data
**Result:** Blocked at database level (no permission)

---

## Why This Works

### Defense in Depth

Multiple layers of security mean that if one layer fails, others prevent unauthorized access:

1. **Code Layer:** Validates membership and roles
2. **Query Layer:** Filters by tenantId
3. **Permission Layer:** Appwrite enforces document permissions

### Appwrite Permission System

Appwrite's permission system is **enforced at the SDK level**:

- Users cannot query collections they don't have permission for
- Even if code has bugs, Appwrite SDK prevents unauthorized access
- Permissions are checked **before** data is returned

### Immutable tenantId

- `tenantId` is set once on document creation
- Never updated (immutable)
- Always used for filtering and permissions

---

## Testing Tenant Isolation

### Test 1: Cross-Tenant Read Attempt

```bash
# User from tenant-123 tries to read tenant-456
curl -X GET /tenants/tenant-456/members \
  -H "X-User-Id: user-owner-1" \
  -H "X-Tenant-Id: tenant-456"

# Expected: 401 Unauthorized
# Reason: No membership in tenant-456
```

### Test 2: Cross-Tenant Write Attempt

```bash
# User from tenant-123 tries to add member to tenant-456
curl -X POST /tenants/tenant-456/members \
  -H "X-User-Id: user-owner-1" \
  -H "X-Tenant-Id: tenant-456" \
  -d '{"userId": "user-staff-1", "role": "staff"}'

# Expected: 401 Unauthorized
# Reason: No membership in tenant-456
```

### Test 3: Direct Database Query (Should Fail)

```typescript
// Even if attacker bypasses code
const result = await db.listDocuments('memberships', [
  Query.equal('tenantId', 'tenant-456')
]);

// Expected: Empty array or permission error
// Reason: User doesn't have read("tenant:tenant-456") permission
```

---

## Summary

Tenant isolation is enforced through:

1. **Tenant Context Resolution:** Validates user has membership
2. **Service Layer:** Validates context matches request
3. **Repository Layer:** Always filters by tenantId
4. **Database Layer:** Appwrite permissions prevent unauthorized access

**Result:** Even if one layer fails, others prevent cross-tenant access. This is **defense in depth** security.

