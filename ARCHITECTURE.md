# Multi-Tenant SaaS Backend Architecture Specification
## Shopify-like Platform using Appwrite BaaS + Functions

**Version:** 1.0  
**Date:** 2024  
**Status:** Architecture Design Phase

---

## 1. Why Approach A: Single Backend, Single Appwrite Project

### 1.1 Architectural Decision

We adopt **Approach A** (single backend, single Appwrite project with `tenantId` on every document) over alternatives (separate projects per tenant, separate databases) for the following reasons:

**Operational Efficiency:**
- **Single codebase**: Build once, deploy once, maintain once. All stores share the same backend logic.
- **Resource optimization**: Appwrite project resources (functions, storage, bandwidth) are shared across tenants, reducing infrastructure overhead.
- **Simplified deployments**: Feature rollouts, bug fixes, and security patches apply to all tenants simultaneously.

**Cost Structure:**
- Predictable scaling: Costs scale with aggregate usage, not tenant count.
- No per-tenant infrastructure provisioning overhead.
- Efficient resource utilization through shared compute and storage pools.

**Development Velocity:**
- Feature development is tenant-agnostic: build once, works for all stores.
- Testing and QA cycles are streamlined (test once, validate across tenant scenarios).
- Easier to implement cross-tenant analytics and platform-level features.

**Shopify Validation:**
- Shopify operates millions of stores on a single platform infrastructure.
- Proven pattern for SaaS platforms requiring rapid scaling and feature velocity.

**Trade-offs Accepted:**
- **Data isolation is logical, not physical**: We enforce strict logical isolation through application-level controls.
- **Shared resource limits**: Must implement fair usage policies and rate limiting per tenant.
- **Compliance considerations**: Some regulations may require physical separation; we address this through encryption, access controls, and audit trails.

---

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND LAYER                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐         │
│  │ Store Admin  │  │ Store Staff  │  │  Customer     │         │
│  │   Portal     │  │   Portal     │  │  Storefront   │         │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘         │
│         │                  │                  │                   │
│         └──────────────────┼──────────────────┘                   │
│                            │                                      │
│                    ┌───────▼────────┐                            │
│                    │  API Gateway   │                            │
│                    │  (Appwrite SDK)│                            │
│                    └───────┬────────┘                            │
└────────────────────────────┼────────────────────────────────────┘
                             │
                             │ HTTPS / WebSocket
                             │
┌────────────────────────────▼────────────────────────────────────┐
│                    APPWRITE PLATFORM                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              AUTHENTICATION & AUTHORIZATION               │  │
│  │  • OAuth2 / JWT                                          │  │
│  │  • Session Management                                    │  │
│  │  • Role-Based Access Control (RBAC)                      │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              DATABASES (Collections)                      │  │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────┐        │  │
│  │  │  Tenants   │  │  Products  │  │   Orders   │        │  │
│  │  │  Members   │  │  Inventory │  │  Payments  │        │  │
│  │  │  Plans     │  │  Cart      │  │  Analytics │        │  │
│  │  └────────────┘  └────────────┘  └────────────┘        │  │
│  │                                                           │  │
│  │  Every document MUST contain: tenantId                   │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              APPWRITE FUNCTIONS (Server-Side)             │  │
│  │  ┌────────────────────────────────────────────────────┐  │  │
│  │  │  /functions/tenants/                               │  │  │
│  │  │    - create-tenant                                 │  │  │
│  │  │    - update-tenant                                 │  │  │
│  │  │    - get-tenant-context                            │  │  │
│  │  └────────────────────────────────────────────────────┘  │  │
│  │  ┌────────────────────────────────────────────────────┐  │  │
│  │  │  /functions/products/                              │  │  │
│  │  │    - create-product                                │  │  │
│  │  │    - update-inventory                              │  │  │
│  │  │    - list-products (public)                        │  │  │
│  │  └────────────────────────────────────────────────────┘  │  │
│  │  ┌────────────────────────────────────────────────────┐  │  │
│  │  │  /functions/orders/                                │  │  │
│  │  │    - create-order                                  │  │  │
│  │  │    - update-order-status                           │  │  │
│  │  │    - process-payment                               │  │  │
│  │  └────────────────────────────────────────────────────┘  │  │
│  │  ┌────────────────────────────────────────────────────┐  │  │
│  │  │  /functions/payments/                              │  │  │
│  │  │    - process-payment                               │  │  │
│  │  │    - refund                                        │  │  │
│  │  └────────────────────────────────────────────────────┘  │  │
│  │  ┌────────────────────────────────────────────────────┐  │  │
│  │  │  /functions/auth/                                  │  │  │
│  │  │    - invite-member                                 │  │  │
│  │  │    - revoke-access                                 │  │  │
│  │  └────────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              STORAGE (File Buckets)                      │  │
│  │  • Product Images (tenant-scoped)                        │  │
│  │  • Store Assets (tenant-scoped)                          │  │
│  │  • User Avatars (user-scoped)                            │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              REALTIME (WebSockets)                       │  │
│  │  • Order Updates (tenant-scoped channels)                │  │
│  │  • Inventory Alerts (tenant-scoped channels)            │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                             │
                             │
┌────────────────────────────▼────────────────────────────────────┐
│                    EXTERNAL SERVICES                            │
├─────────────────────────────────────────────────────────────────┤
│  • Payment Gateways (Stripe, PayPal)                            │
│  • Email Service (SendGrid, AWS SES)                            │
│  • Analytics (Mixpanel, Amplitude)                              │
│  • CDN (Cloudflare)                                              │
│  • Monitoring (Sentry, DataDog)                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. Tenant Context Definition

### 3.1 What is Tenant Context?

**Tenant Context** is a security and operational boundary that wraps every request. It contains the minimal set of information required to:
1. Identify which tenant (store) the request belongs to
2. Identify the user making the request
3. Determine what actions the user is permitted to perform
4. Enforce plan limits and feature gates

### 3.2 Tenant Context Structure

```typescript
interface TenantContext {
  // Tenant Identification
  tenantId: string;              // Unique store identifier (UUID)
  tenantSlug?: string;           // Human-readable store identifier (for URLs)
  
  // User Identification
  userId: string;                // Appwrite user ID
  userEmail: string;             // User's email address
  
  // Authorization
  role: TenantRole;              // 'owner' | 'staff' | 'customer' | 'platform_admin'
  permissions: string[];         // Granular permissions array (e.g., ['products:write', 'orders:read'])
  
  // Plan & Limits
  planId: string;                // Current subscription plan ID
  planLimits: {
    maxProducts: number;
    maxStaffMembers: number;
    maxStorageGB: number;
    features: string[];          // Enabled features (e.g., ['analytics', 'custom_domain'])
  };
  
  // Metadata
  tenantStatus: 'active' | 'suspended' | 'trial' | 'cancelled';
  createdAt: Date;               // Tenant creation timestamp
  lastActivityAt: Date;          // Last activity timestamp (for billing/analytics)
}
```

### 3.3 Tenant ID Resolution

Tenant ID resolution varies by user type and request origin:

#### 3.3.1 Store Admin (Owner)

**Resolution Method:**
- Admin users are **explicitly associated** with a tenant during onboarding.
- On login, Appwrite Auth returns `userId`.
- Function `get-tenant-context` queries `members` collection:
  ```sql
  SELECT tenantId, role FROM members 
  WHERE userId = ? AND role = 'owner' AND status = 'active'
  ```
- If user owns multiple stores, frontend must present store selector.
- Selected `tenantId` is passed as header: `X-Tenant-Id: <uuid>`

**Security:**
- Function validates that `userId` actually has `owner` role for claimed `tenantId`.
- No trust: verify every request.

#### 3.3.2 Store Staff

**Resolution Method:**
- Staff members are invited by owner/admin via `invite-member` function.
- Invitation creates record in `members` collection with `tenantId` and `role = 'staff'`.
- On login, same resolution as admin: query `members` collection.
- `tenantId` passed via `X-Tenant-Id` header.

**Security:**
- Function validates `userId` has `staff` or `owner` role for claimed `tenantId`.
- Permissions are role-based: staff may have limited permissions (e.g., `orders:read`, `products:write`, but not `settings:write`).

#### 3.3.3 Customer Storefront

**Resolution Method:**
- Customer storefronts are **public-facing** and identified by **store domain or slug**.
- URL pattern: `https://{store-slug}.platform.com` or `https://platform.com/{store-slug}`
- Frontend extracts `storeSlug` from URL.
- Function `resolve-tenant-from-slug` queries `tenants` collection:
  ```sql
  SELECT tenantId FROM tenants 
  WHERE slug = ? AND status = 'active'
  ```
- Returns `tenantId` for subsequent requests.

**Security:**
- Customers are **not authenticated** for browsing catalog (public read).
- Cart operations use **session-based** temporary `customerId` (not Appwrite user).
- Checkout requires customer email (creates guest order) or account creation.
- Customer accounts are **tenant-scoped**: same email can exist in multiple stores.

#### 3.3.4 Platform Admin

**Resolution Method:**
- Platform admins are **not tenant-scoped**.
- Special `userId` list stored in Appwrite environment variables or `platform_admins` collection.
- Function checks: `if (isPlatformAdmin(userId)) { bypassTenantCheck = true }`
- Platform admins can access any tenant for support/debugging.

**Security:**
- Platform admin access is **heavily audited**.
- All platform admin actions logged to `audit_logs` collection.
- Platform admins cannot bypass payment processing or sensitive operations.

---

## 4. Core Backend Domains

### 4.1 Tenants Domain

**Responsibilities:**
- Store creation and onboarding
- Tenant metadata (name, slug, domain, branding)
- Plan management and subscription status
- Tenant-level settings and configuration
- Tenant suspension/activation

**Key Collections:**
- `tenants`: Core tenant information
- `tenant_settings`: Tenant-specific configuration
- `tenant_plans`: Plan assignments and billing status

**Functions:**
- `create-tenant`: Onboard new store (creates tenant + owner membership)
- `update-tenant`: Update tenant metadata (owner/admin only)
- `get-tenant-context`: Resolve tenant context from request
- `suspend-tenant`: Platform admin action to suspend store

**Security:**
- Tenant creation requires platform admin approval or self-service signup flow.
- Tenant updates require `owner` role.
- Tenant deletion is soft-delete (archived, not destroyed).

---

### 4.2 Auth & Memberships Domain

**Responsibilities:**
- User authentication (via Appwrite Auth)
- Tenant membership management
- Role assignment and permissions
- Invitation system for staff members
- Access revocation

**Key Collections:**
- `members`: Tenant-user relationships (tenantId, userId, role, permissions)
- `invitations`: Pending staff invitations (token, tenantId, email, role, expiresAt)
- `sessions`: Active user sessions (for audit)

**Functions:**
- `invite-member`: Owner/admin invites staff member (sends email with token)
- `accept-invitation`: Staff accepts invitation (creates membership record)
- `revoke-access`: Owner/admin revokes staff access
- `update-member-role`: Change staff member's role/permissions
- `list-members`: List all members for a tenant (owner/admin only)

**Security:**
- Invitations expire after 7 days.
- Only `owner` or `admin` role can invite/revoke.
- Membership changes are audited.
- Staff cannot invite other staff (owner/admin only).

---

### 4.3 Products Domain

**Responsibilities:**
- Product catalog management
- Product variants and options
- Inventory tracking
- Product visibility and publishing
- Product search and filtering

**Key Collections:**
- `products`: Product master data (tenantId, title, description, price, status)
- `product_variants`: Product variants (SKU, price, inventory)
- `inventory`: Inventory levels per variant (quantity, reserved, available)
- `product_images`: Product image references (storage bucket IDs)

**Functions:**
- `create-product`: Create new product (staff/admin only)
- `update-product`: Update product details (staff/admin only)
- `update-inventory`: Adjust inventory levels (staff/admin only)
- `list-products`: Public catalog listing (read-only, tenant-scoped)
- `get-product`: Public product detail (read-only, tenant-scoped)
- `search-products`: Public product search (read-only, tenant-scoped)

**Security:**
- Product creation/updates require `products:write` permission.
- Inventory updates are server-only (no client-side writes).
- Public product reads are tenant-scoped (no cross-tenant leakage).
- Product deletion is soft-delete (archived, not destroyed).

---

### 4.4 Cart Domain

**Responsibilities:**
- Shopping cart management
- Cart persistence (guest and authenticated)
- Cart validation (inventory, pricing)
- Cart-to-order conversion

**Key Collections:**
- `carts`: Shopping carts (tenantId, customerId/sessionId, items, expiresAt)
- `cart_items`: Cart line items (productId, variantId, quantity, priceSnapshot)

**Functions:**
- `add-to-cart`: Add item to cart (public, tenant-scoped)
- `update-cart-item`: Update cart item quantity (public, tenant-scoped)
- `remove-from-cart`: Remove item from cart (public, tenant-scoped)
- `get-cart`: Retrieve cart (public, tenant-scoped)
- `validate-cart`: Validate cart before checkout (inventory, pricing)
- `abandon-cart`: Mark cart as abandoned (for analytics)

**Security:**
- Cart operations are tenant-scoped (no cross-tenant access).
- Cart items must reference valid products from same tenant.
- Cart expiration: 30 days for authenticated, 7 days for guest.
- Cart validation runs server-side before order creation.

---

### 4.5 Orders Domain

**Responsibilities:**
- Order creation and lifecycle
- Order status management
- Order fulfillment tracking
- Order history and search
- Order cancellation and refunds

**Key Collections:**
- `orders`: Order master data (tenantId, customerId, status, totals, timestamps)
- `order_items`: Order line items (productId, variantId, quantity, price, tax)
- `order_status_history`: Order status change audit trail
- `order_fulfillments`: Fulfillment tracking (shipping, tracking numbers)

**Functions:**
- `create-order`: Convert cart to order (public, but server-only)
- `update-order-status`: Change order status (staff/admin only)
- `cancel-order`: Cancel order (customer or staff, with refund logic)
- `get-order`: Retrieve order (customer can see own, staff can see tenant's)
- `list-orders`: List orders (staff/admin: all tenant orders, customer: own orders)
- `fulfill-order`: Mark order as fulfilled (staff/admin only)

**Security:**
- Order creation is **server-only** (never client-side).
- Order status changes require `orders:write` permission.
- Customers can only view their own orders (filtered by `customerId`).
- Order cancellation triggers refund flow (if payment processed).

---

### 4.6 Payments Domain

**Responsibilities:**
- Payment processing (gateway integration)
- Payment method management
- Refund processing
- Payment reconciliation
- Subscription billing (for tenant plans)

**Key Collections:**
- `payments`: Payment records (tenantId, orderId, amount, status, gateway, transactionId)
- `payment_methods`: Stored payment methods (encrypted, tenant-scoped)
- `refunds`: Refund records (paymentId, amount, reason, status)

**Functions:**
- `process-payment`: Process payment for order (server-only, gateway integration)
- `create-refund`: Process refund (staff/admin only, server-only)
- `get-payment-status`: Check payment status (staff/admin or customer for own order)
- `webhook-payment`: Handle payment gateway webhooks (server-only)

**Security:**
- Payment processing is **absolutely server-only** (never client-side).
- Payment gateway credentials stored in Appwrite environment variables (encrypted).
- Payment methods are encrypted at rest.
- Refunds require `payments:refund` permission and audit logging.

---

### 4.7 Admin & Plans Domain

**Responsibilities:**
- Subscription plan management
- Plan limits enforcement
- Feature flags per plan
- Billing and invoicing
- Platform-level analytics

**Key Collections:**
- `plans`: Available subscription plans (name, price, limits, features)
- `subscriptions`: Tenant plan subscriptions (tenantId, planId, status, billingCycle)
- `invoices`: Billing invoices (tenantId, amount, status, dueDate)
- `usage_metrics`: Tenant usage tracking (products, orders, storage, etc.)

**Functions:**
- `create-subscription`: Assign plan to tenant (platform admin or self-service)
- `update-subscription`: Upgrade/downgrade plan (platform admin or self-service)
- `check-plan-limits`: Validate operation against plan limits (called by other functions)
- `generate-invoice`: Generate billing invoice (scheduled, server-only)
- `get-usage-metrics`: Retrieve tenant usage (for billing/limits)

**Security:**
- Plan changes are audited.
- Plan limit checks run before resource creation (products, members, etc.).
- Billing operations are platform-admin only or automated.

---

## 5. Security Model

### 5.1 Collection Visibility Classification

#### 5.1.1 Private Collections (Server-Only Access)

These collections **MUST NEVER** be accessible via client-side SDK. All access goes through Appwrite Functions.

**Private Collections:**
- `tenants`: Tenant master data (only owner/admin can read own tenant)
- `members`: Tenant membership (only owner/admin can read own tenant's members)
- `invitations`: Staff invitations (only owner/admin can read own tenant's invitations)
- `orders`: Order data (customers see own, staff see tenant's)
- `payments`: Payment records (staff/admin only, customers see own order's payment status)
- `payment_methods`: Stored payment methods (encrypted, server-only)
- `refunds`: Refund records (staff/admin only)
- `subscriptions`: Plan subscriptions (owner/admin can read own)
- `invoices`: Billing invoices (owner/admin can read own)
- `usage_metrics`: Usage tracking (owner/admin can read own)
- `audit_logs`: Audit trail (platform admin only)

**Why Private:**
- Contains sensitive business data (orders, payments, memberships).
- Requires strict tenant isolation (no cross-tenant reads).
- Requires permission checks (role-based access).
- Requires audit logging.

**Access Pattern:**
```
Client → Appwrite Function → Function validates Tenant Context → Function queries collection with tenantId filter
```

---

#### 5.1.2 Public Collections (Limited Client-Side Read)

These collections can be accessed via client-side SDK, but **ONLY** for public read operations (catalog browsing). Writes are server-only.

**Public Collections:**
- `products`: Product catalog (public read, tenant-scoped, filtered by `status = 'published'`)
- `product_variants`: Product variants (public read, tenant-scoped)
- `product_images`: Product images (public read, tenant-scoped)

**Why Public:**
- Product catalog must be publicly accessible for customer storefronts.
- Performance: Direct SDK reads are faster than function calls for catalog.
- Security: Read-only access, filtered by tenantId and status.

**Access Pattern:**
```
Client → Appwrite SDK (read-only) → Collection query with tenantId filter + status filter
```

**Restrictions:**
- Client-side queries **MUST** include `tenantId` filter (enforced by collection permissions).
- Client-side queries **MUST** filter `status = 'published'` (draft products hidden).
- No client-side writes (create/update/delete) allowed.

---

### 5.2 Document-Level Permissions (Mandatory)

**Why Document-Level Permissions are Mandatory:**

Appwrite collections support document-level permissions via `$permissions` attribute. We **MUST** set permissions on every document to enforce tenant isolation at the database level.

**Permission Pattern:**

Every document includes:
```json
{
  "$id": "...",
  "tenantId": "uuid",
  "$permissions": [
    "read(\"tenant:{tenantId}\")",
    "write(\"tenant:{tenantId}\")"
  ],
  // ... other fields
}
```

**Tenant-Scoped Permissions:**
- `read("tenant:{tenantId}")`: Only users with tenant membership can read.
- `write("tenant:{tenantId}")`: Only users with tenant membership can write.

**Role-Based Permissions (Additional):**
- `read("role:owner")`: Only owners can read (for sensitive collections).
- `write("role:owner")`: Only owners can write (for tenant settings).

**Public Read Permissions:**
- `read("any")`: Public read (for published products only).

**Why This Matters:**
- **Defense in depth**: Even if application logic has bugs, database-level permissions prevent cross-tenant access.
- **Appwrite enforcement**: Appwrite SDK automatically filters queries by user permissions.
- **Audit trail**: Permission violations are logged by Appwrite.

---

### 5.3 Query Filtering Rules

**Rule 1: Always Filter by tenantId**

Every query (whether in Functions or client-side) **MUST** include `tenantId` filter:

```javascript
// ✅ CORRECT
const products = await databases.listDocuments(
  'products',
  [Query.equal('tenantId', tenantContext.tenantId)]
);

// ❌ WRONG (missing tenantId filter)
const products = await databases.listDocuments('products');
```

**Rule 2: Never Query by Document ID Alone**

Never fetch a document by ID without also filtering by `tenantId`:

```javascript
// ✅ CORRECT
const product = await databases.getDocument(
  'products',
  productId,
  [Query.equal('tenantId', tenantContext.tenantId)]
);

// ❌ WRONG (no tenantId check)
const product = await databases.getDocument('products', productId);
```

**Rule 3: Validate tenantId in Functions**

Every Function **MUST** validate that the `tenantId` in the request matches the `tenantId` in the document:

```javascript
// ✅ CORRECT
const product = await databases.getDocument('products', productId);
if (product.tenantId !== tenantContext.tenantId) {
  throw new Error('Unauthorized: Cross-tenant access denied');
}
```

---

## 6. Appwrite Functions Rules

### 6.1 Naming Conventions

**Function Naming Pattern:**
```
{domain}-{action}
```

**Examples:**
- `products-create-product`
- `products-update-inventory`
- `orders-create-order`
- `orders-update-status`
- `payments-process-payment`
- `auth-invite-member`
- `tenants-get-tenant-context`

**Why:**
- Clear domain ownership (which team owns this function).
- Clear action (what does this function do).
- Easy to discover and maintain.

---

### 6.2 Folder Structure

```
/functions
  /tenants
    - create-tenant.js
    - update-tenant.js
    - get-tenant-context.js
  /products
    - create-product.js
    - update-product.js
    - update-inventory.js
    - list-products.js
    - get-product.js
  /orders
    - create-order.js
    - update-order-status.js
    - cancel-order.js
    - list-orders.js
  /payments
    - process-payment.js
    - create-refund.js
    - webhook-payment.js
  /auth
    - invite-member.js
    - accept-invitation.js
    - revoke-access.js
  /shared
    - tenant-context.js (utility)
    - plan-limits.js (utility)
    - audit-log.js (utility)
```

**Why:**
- Domain-driven organization (each domain is a folder).
- Shared utilities in `/shared` (reusable across functions).
- Easy to find and maintain functions.

---

### 6.3 What Logic MUST Live in Functions

**Mandatory Server-Side Logic:**

1. **All Write Operations**
   - Product creation/updates
   - Inventory adjustments
   - Order creation/status changes
   - Payment processing
   - Member invitations/revocations

2. **All Sensitive Reads**
   - Order history (tenant-scoped)
   - Payment records (tenant-scoped)
   - Member lists (tenant-scoped)
   - Usage metrics (tenant-scoped)

3. **All Business Logic**
   - Cart validation (inventory, pricing)
   - Order total calculation (tax, shipping, discounts)
   - Plan limit enforcement
   - Payment gateway integration

4. **All Cross-Tenant Operations**
   - Platform admin actions
   - Cross-tenant analytics (if needed)

**Why:**
- Security: Server-side logic cannot be bypassed by malicious clients.
- Consistency: Business rules enforced in one place.
- Auditability: All operations logged server-side.

---

### 6.4 Function Request/Response Pattern

**Every Function MUST:**

1. **Extract Tenant Context**
   ```javascript
   const tenantContext = await getTenantContext(req);
   ```

2. **Validate Tenant Context**
   ```javascript
   if (!tenantContext) {
    throw new Error('Unauthorized: Invalid tenant context');
   }
   ```

3. **Validate Permissions**
   ```javascript
   if (!hasPermission(tenantContext, 'products:write')) {
    throw new Error('Forbidden: Insufficient permissions');
   }
   ```

4. **Check Plan Limits**
   ```javascript
   await checkPlanLimit(tenantContext, 'maxProducts');
   ```

5. **Execute Operation (with tenantId)**
   ```javascript
   const product = await createProduct({
    ...data,
    tenantId: tenantContext.tenantId
   });
   ```

6. **Audit Log**
   ```javascript
   await auditLog({
    tenantId: tenantContext.tenantId,
    userId: tenantContext.userId,
    action: 'product.created',
    resourceId: product.$id
   });
   ```

7. **Return Response**
   ```javascript
   return res.json({ success: true, data: product });
   ```

---

## 7. Data Rules

### 7.1 Every Document Must Contain tenantId

**Rule:**
Every document in every collection **MUST** have a `tenantId` field (except platform-level collections like `plans`).

**Enforcement:**
- Functions **MUST** set `tenantId` on document creation.
- Database schema **MUST** require `tenantId` (if Appwrite supports required fields).
- Queries **MUST** filter by `tenantId`.

**Exceptions:**
- `plans`: Platform-level, no tenantId.
- `platform_admins`: Platform-level, no tenantId.
- `audit_logs`: Contains `tenantId` but may have `null` for platform admin actions.

---

### 7.2 Queries Must Always Filter by tenantId

**Rule:**
Every query **MUST** include `tenantId` filter (except platform admin queries).

**Enforcement:**
- Functions **MUST** extract `tenantId` from Tenant Context.
- Functions **MUST** add `tenantId` filter to every query.
- Client-side SDK queries **MUST** include `tenantId` filter (enforced by collection permissions).

**Example:**
```javascript
// ✅ CORRECT
const orders = await databases.listDocuments(
  'orders',
  [
    Query.equal('tenantId', tenantContext.tenantId),
    Query.equal('status', 'pending')
  ]
);

// ❌ WRONG
const orders = await databases.listDocuments('orders');
```

---

### 7.3 No Querying by Document ID Alone

**Rule:**
Never fetch a document by ID without also validating `tenantId`.

**Enforcement:**
- Functions **MUST** fetch document by ID, then validate `tenantId` matches Tenant Context.
- Or: Fetch with ID + `tenantId` filter (if Appwrite supports compound queries).

**Example:**
```javascript
// ✅ CORRECT (validate after fetch)
const product = await databases.getDocument('products', productId);
if (product.tenantId !== tenantContext.tenantId) {
  throw new Error('Unauthorized');
}

// ✅ CORRECT (filter during fetch, if supported)
const products = await databases.listDocuments(
  'products',
  [
    Query.equal('$id', productId),
    Query.equal('tenantId', tenantContext.tenantId)
  ]
);
const product = products.documents[0];
if (!product) {
  throw new Error('Not found');
}
```

---

## 8. Things We NEVER Do

### 8.1 Security Violations

1. **NEVER allow client-side order creation**
   - Orders must be created server-side via `create-order` function.
   - Cart-to-order conversion happens server-side.

2. **NEVER allow direct payment writes**
   - Payment processing is server-only via `process-payment` function.
   - Payment gateway credentials are server-only (environment variables).

3. **NEVER allow cross-tenant reads**
   - Every query must filter by `tenantId`.
   - Functions must validate `tenantId` matches Tenant Context.

4. **NEVER trust client-provided tenantId**
   - Functions must resolve `tenantId` from authenticated user's membership.
   - Client-provided `tenantId` is validated, not trusted.

5. **NEVER expose private collections to client SDK**
   - Orders, payments, members, subscriptions are server-only.
   - Only public catalog (products) is client-readable.

---

### 8.2 Data Integrity Violations

6. **NEVER create documents without tenantId**
   - Every document creation must include `tenantId` from Tenant Context.

7. **NEVER update tenantId on existing documents**
   - `tenantId` is immutable (set once, never changed).
   - If tenant migration is needed, create new documents.

8. **NEVER hard-delete tenant data**
   - Use soft-delete (status field) for products, orders, etc.
   - Hard-delete only after retention period (e.g., 90 days).

9. **NEVER allow inventory to go negative**
   - Inventory updates must validate available quantity.
   - Cart validation must check inventory before order creation.

---

### 8.3 Business Logic Violations

10. **NEVER allow operations that exceed plan limits**
    - Check plan limits before resource creation (products, members, storage).
    - Return clear error messages when limits exceeded.

11. **NEVER allow order status changes without validation**
    - Order status transitions must follow state machine (pending → paid → fulfilled → shipped).
    - Invalid transitions must be rejected.

12. **NEVER process payments without order validation**
    - Payment processing must validate order exists and is in valid state.
    - Payment amount must match order total.

---

### 8.4 Operational Violations

13. **NEVER skip audit logging**
    - All write operations must be audited (who, what, when, tenantId).

14. **NEVER allow functions to run without Tenant Context**
    - Every function must extract and validate Tenant Context.
    - Functions without Tenant Context must reject request.

15. **NEVER allow platform admin actions without audit**
    - Platform admin actions are heavily audited.
    - Platform admin access is logged separately.

---

## 9. Future Extensibility Considerations

### 9.1 Apps/Plugins System

**Design for:**
- Third-party apps that extend platform functionality.
- Apps are tenant-scoped (installed per store).
- Apps have their own collections (prefixed with `app_{appId}_`).
- Apps run in sandboxed Functions (limited permissions).

**Architecture Impact:**
- `app_installations` collection (tenantId, appId, status, config).
- App Functions namespace: `/functions/apps/{appId}/`.
- App permissions system (what collections can app access?).

---

### 9.2 Billing & Invoicing

**Design for:**
- Automated subscription billing (monthly/annual).
- Usage-based billing (per order, per product).
- Invoice generation and delivery.
- Payment method management.

**Architecture Impact:**
- `invoices` collection (already defined).
- Scheduled Functions for billing cycles.
- Integration with payment gateways for subscription billing.

---

### 9.3 Analytics & Reporting

**Design for:**
- Tenant-level analytics (sales, products, customers).
- Platform-level analytics (aggregate metrics).
- Custom reports and dashboards.

**Architecture Impact:**
- `analytics_events` collection (tenantId, eventType, data, timestamp).
- Aggregation Functions (compute daily/weekly/monthly metrics).
- Read-only analytics collections (pre-aggregated data).

---

## 10. Summary

This architecture specification defines a production-grade, multi-tenant SaaS backend using Appwrite BaaS + Functions. Key principles:

1. **Single backend, single Appwrite project** (Approach A) for operational efficiency.
2. **Strict tenant isolation** via `tenantId` on every document and query filtering.
3. **Security-first design** with server-side Functions for all writes and sensitive reads.
4. **Tenant Context** wraps every request (tenantId, userId, role, permissions, plan limits).
5. **Domain-driven organization** (tenants, products, orders, payments, etc.).
6. **Document-level permissions** enforce tenant isolation at database level.
7. **Clear rules** for what can and cannot be done (client vs. server, public vs. private).

This architecture is designed to scale to 100+ stores while maintaining security, performance, and developer velocity.

---

**Next Steps:**
1. Define detailed collection schemas (collections, attributes, indexes).
2. Implement Tenant Context utility functions.
3. Implement core Functions (create-tenant, create-product, create-order, etc.).
4. Set up collection permissions and security rules.
5. Implement plan limit enforcement utilities.
6. Set up audit logging infrastructure.

