# Testing Guide - Phase 1

This document provides example function calls, payloads, and edge case scenarios for testing Phase 1 implementation.

## Prerequisites

1. Appwrite project set up with collections (`tenants`, `memberships`)
2. Appwrite Functions deployed
3. Test users created in Appwrite Auth
4. Environment variables configured (`PLATFORM_ADMIN_IDS`, etc.)

## Test Users Setup

Create these test users in Appwrite Auth:

- `user-owner-1`: Will be owner of `tenant-1`
- `user-staff-1`: Will be staff member of `tenant-1`
- `user-owner-2`: Will be owner of `tenant-2`
- `user-platform-admin`: Platform admin (add to `PLATFORM_ADMIN_IDS`)

## Example Function Calls

### 1. Create Tenant

**Endpoint:** `POST /tenants`

**Headers:**
```
X-User-Id: user-owner-1
Content-Type: application/json
```

**Body:**
```json
{
  "name": "My Awesome Store",
  "slug": "my-awesome-store",
  "ownerUserId": "user-owner-1"
}
```

**Expected Response (201):**
```json
{
  "success": true,
  "data": {
    "$id": "doc-123",
    "tenantId": "uuid-generated",
    "name": "My Awesome Store",
    "slug": "my-awesome-store",
    "status": "active",
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

**Test Cases:**
- ✅ Valid request creates tenant and owner membership
- ✅ Duplicate slug returns 409 Conflict
- ✅ Invalid slug format returns 400 Validation Error
- ✅ Missing ownerUserId returns 400 Validation Error

---

### 2. Get Tenant by Slug (Public Storefront)

**Endpoint:** `GET /tenants/by-slug/my-awesome-store`

**Headers (optional):**
```
X-User-Id: (none - public access)
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": {
    "$id": "doc-123",
    "tenantId": "uuid-generated",
    "name": "My Awesome Store",
    "slug": "my-awesome-store",
    "status": "active",
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

**Test Cases:**
- ✅ Valid slug returns tenant
- ✅ Invalid slug returns 404 Not Found
- ✅ Suspended tenant returns 404 (hidden from public)
- ✅ Works without authentication (public storefront)

---

### 3. Get Tenant by Slug (Authenticated)

**Endpoint:** `GET /tenants/by-slug/my-awesome-store`

**Headers:**
```
X-User-Id: user-owner-1
X-Tenant-Id: tenant-1-uuid
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": {
    "$id": "doc-123",
    "tenantId": "tenant-1-uuid",
    "name": "My Awesome Store",
    "slug": "my-awesome-store",
    "status": "active",
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

**Test Cases:**
- ✅ Authenticated user can access tenant
- ✅ Validates user has membership (if tenantId provided)

---

### 4. Add Member to Tenant

**Endpoint:** `POST /tenants/{tenantId}/members`

**Headers:**
```
X-User-Id: user-owner-1
X-Tenant-Id: tenant-1-uuid
Content-Type: application/json
```

**Body:**
```json
{
  "userId": "user-staff-1",
  "role": "staff"
}
```

**Expected Response (201):**
```json
{
  "success": true,
  "data": {
    "$id": "doc-456",
    "tenantId": "tenant-1-uuid",
    "userId": "user-staff-1",
    "role": "staff",
    "status": "active",
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

**Test Cases:**
- ✅ Owner can add staff member
- ✅ Staff member cannot add members (403 Forbidden)
- ✅ Cannot add duplicate membership (409 Conflict)
- ✅ Cannot add owner role (403 Forbidden - only one owner)
- ✅ Cannot add member to different tenant (403 Forbidden)

---

### 5. List Tenant Members

**Endpoint:** `GET /tenants/{tenantId}/members`

**Headers:**
```
X-User-Id: user-owner-1
X-Tenant-Id: tenant-1-uuid
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "$id": "doc-123",
      "tenantId": "tenant-1-uuid",
      "userId": "user-owner-1",
      "role": "owner",
      "status": "active",
      "createdAt": "2024-01-01T00:00:00.000Z"
    },
    {
      "$id": "doc-456",
      "tenantId": "tenant-1-uuid",
      "userId": "user-staff-1",
      "role": "staff",
      "status": "active",
      "createdAt": "2024-01-01T00:01:00.000Z"
    }
  ]
}
```

**Test Cases:**
- ✅ Owner can list members
- ✅ Staff member cannot list members (403 Forbidden)
- ✅ Returns only active memberships
- ✅ Cannot list members of different tenant (403 Forbidden)

---

## Edge Cases

### Edge Case 1: User Without Membership

**Scenario:** User tries to access tenant they don't belong to.

**Request:**
```
GET /tenants/by-slug/my-awesome-store
Headers: X-User-Id: user-without-membership
```

**Expected Response (401):**
```json
{
  "success": false,
  "error": "User user-without-membership does not have access to tenant tenant-1-uuid",
  "code": "UNAUTHORIZED"
}
```

**Why:** Tenant context resolution validates membership. If user provides `X-Tenant-Id` but has no membership, access is denied.

---

### Edge Case 2: Invalid TenantId

**Scenario:** User provides invalid tenantId in header.

**Request:**
```
POST /tenants/invalid-uuid/members
Headers: X-User-Id: user-owner-1, X-Tenant-Id: invalid-uuid
Body: { "userId": "user-staff-1", "role": "staff" }
```

**Expected Response (400):**
```json
{
  "success": false,
  "error": "Tenant ID must be a valid UUID",
  "code": "VALIDATION_ERROR"
}
```

**Why:** Zod schema validation rejects invalid UUID format.

---

### Edge Case 3: Cross-Tenant Access Attempt

**Scenario:** User from tenant-1 tries to access tenant-2.

**Request:**
```
GET /tenants/tenant-2-uuid/members
Headers: X-User-Id: user-owner-1, X-Tenant-Id: tenant-2-uuid
```

**Expected Response (403):**
```json
{
  "success": false,
  "error": "Cannot access members outside your tenant",
  "code": "FORBIDDEN"
}
```

**Why:** Service layer validates that context.tenantId matches requested tenantId.

---

### Edge Case 4: Platform Admin Access

**Scenario:** Platform admin accesses any tenant.

**Request:**
```
GET /tenants/tenant-2-uuid/members
Headers: X-User-Id: user-platform-admin, X-Tenant-Id: tenant-2-uuid
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": [...]
}
```

**Why:** Platform admins bypass tenant membership checks (but are still audited).

---

### Edge Case 5: Duplicate Slug

**Scenario:** Try to create tenant with existing slug.

**Request:**
```
POST /tenants
Headers: X-User-Id: user-owner-2
Body: { "name": "Another Store", "slug": "my-awesome-store", "ownerUserId": "user-owner-2" }
```

**Expected Response (409):**
```json
{
  "success": false,
  "error": "Slug \"my-awesome-store\" is already taken",
  "code": "CONFLICT"
}
```

**Why:** Service checks slug availability before creation.

---

### Edge Case 6: Missing Headers

**Scenario:** Request without required headers.

**Request:**
```
POST /tenants
Headers: (none)
Body: { "name": "My Store", "slug": "my-store", "ownerUserId": "user-owner-1" }
```

**Expected Response (401):**
```json
{
  "success": false,
  "error": "User ID or tenant slug required",
  "code": "UNAUTHORIZED"
}
```

**Why:** Tenant context resolution requires at least userId or tenantSlug.

---

### Edge Case 7: User Belongs to Multiple Tenants

**Scenario:** User is owner of tenant-1 and staff of tenant-2.

**Request:**
```
GET /tenants/by-slug/my-awesome-store
Headers: X-User-Id: user-multi-tenant
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": {
    "tenantId": "tenant-1-uuid",
    ...
  }
}
```

**Why:** Context resolver returns first membership. Frontend should allow store selection if multiple memberships exist.

**Note:** To access tenant-2, user must provide `X-Tenant-Id: tenant-2-uuid` header.

---

## Integration Test Flow

### Complete Flow: Create Tenant → Add Member → List Members

1. **Create Tenant:**
   ```
   POST /tenants
   Headers: X-User-Id: user-owner-1
   Body: { "name": "Test Store", "slug": "test-store", "ownerUserId": "user-owner-1" }
   ```
   Save `tenantId` from response.

2. **Add Staff Member:**
   ```
   POST /tenants/{tenantId}/members
   Headers: X-User-Id: user-owner-1, X-Tenant-Id: {tenantId}
   Body: { "userId": "user-staff-1", "role": "staff" }
   ```

3. **List Members (as Owner):**
   ```
   GET /tenants/{tenantId}/members
   Headers: X-User-Id: user-owner-1, X-Tenant-Id: {tenantId}
   ```
   Verify both owner and staff are returned.

4. **List Members (as Staff - should fail):**
   ```
   GET /tenants/{tenantId}/members
   Headers: X-User-Id: user-staff-1, X-Tenant-Id: {tenantId}
   ```
   Should return 403 Forbidden.

5. **Access Storefront (public):**
   ```
   GET /tenants/by-slug/test-store
   Headers: (none)
   ```
   Should return tenant data.

---

## Security Test Checklist

- [ ] User cannot access tenant without membership
- [ ] User cannot access different tenant's data
- [ ] Staff cannot add members
- [ ] Staff cannot list members
- [ ] Cannot create duplicate slug
- [ ] Cannot add duplicate membership
- [ ] Platform admin can access any tenant
- [ ] Invalid UUIDs are rejected
- [ ] Missing headers return 401
- [ ] Suspended tenants are hidden from public

---

## Performance Considerations

- **Index Usage:** Verify queries use indexes (check Appwrite logs)
- **Query Efficiency:** All queries filter by `tenantId` first
- **Caching:** Consider caching tenant context (future optimization)

---

## Debugging Tips

1. **Check Logs:** All operations log to console (structured JSON)
2. **Verify Permissions:** Check document permissions in Appwrite console
3. **Test Queries:** Use Appwrite SDK directly to test queries
4. **Validate Context:** Log tenant context in functions to debug resolution

---

## Next Steps

After Phase 1 is tested and working:

1. Implement Products domain
2. Implement Cart domain
3. Implement Orders domain
4. Add more comprehensive error handling
5. Add request rate limiting
6. Add audit logging to database

