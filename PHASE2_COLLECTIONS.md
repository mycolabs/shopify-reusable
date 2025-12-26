# Phase 2 Collections Schema

This document defines the collection schemas for Phase 2 (Products, Variants, Inventory).

## Collection: `products`

**Purpose:** Stores product master data. Each document represents one product in a tenant's catalog.

**Why this collection exists:**
- Core product information (title, description, price)
- Product status management (draft, active, archived)
- Variant flag (indicates if product has variants)
- Tenant-scoped product catalog

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `title` | string | Yes | Product title (max 200 chars) |
| `description` | string | No | Product description (max 5000 chars) |
| `slug` | string | Yes | URL-friendly identifier (unique within tenant) |
| `status` | enum | Yes | Product status: `draft`, `active`, `archived` |
| `hasVariants` | boolean | Yes | Whether product has variants (default: false) |
| `basePrice` | number | Yes | Base price (non-negative) |
| `currency` | string | Yes | Currency code (ISO 3-letter, e.g., "USD") |
| `costPrice` | number | No | **PRIVATE** - Cost price (never exposed publicly) |
| `internalNotes` | string | No | **PRIVATE** - Internal notes (never exposed publicly) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite index on `tenantId` + `slug`**
   - Purpose: Fast lookup by tenant and slug (for public catalog)
   - Type: Unique (slug must be unique within tenant)

2. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

3. **Index on `status`**
   - Purpose: Filter active products for public catalog
   - Type: Key

4. **Composite index on `tenantId` + `status`**
   - Purpose: Fast filtering by tenant and status
   - Type: Key

### Permissions

**Document-level permissions (set on creation):**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("any")                    // Public read for active products
read("role:owner")
write("role:owner")
read("role:staff")
write("role:staff")
```

**Why these permissions:**
- `read("tenant:{tenantId}")`: Only users with membership can read
- `write("tenant:{tenantId}")`: Only users with membership can write
- `read("any")`: Public read for storefront (Appwrite filters by status in queries)
- Owner/staff can read/write for admin operations

**Security:**
- Private fields (`costPrice`, `internalNotes`) are never exposed in public responses
- Draft products are filtered out in public catalog queries
- Archived products are hidden everywhere

---

## Collection: `product_variants`

**Purpose:** Stores product variants (size, color, etc.). Each document represents one variant of a product.

**Why this collection exists:**
- Products can have multiple variants (e.g., T-shirt: Small/Blue, Medium/Red)
- Each variant has its own SKU, price, and inventory
- Enables flexible product configurations

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `productId` | string (UUID) | Yes | Product ID (foreign key to products) |
| `sku` | string | Yes | Stock Keeping Unit (unique within tenant) |
| `price` | number | Yes | Variant price (non-negative) |
| `inventoryQty` | number | Yes | Inventory quantity (non-negative integer) |
| `attributes` | object | Yes | Variant attributes (e.g., {size: "M", color: "Blue"}) |
| `isActive` | boolean | Yes | Whether variant is active (default: true) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite unique index on `tenantId` + `sku`**
   - Purpose: Ensure SKU is unique within tenant
   - Type: Unique

2. **Composite index on `tenantId` + `productId`**
   - Purpose: Fast lookup of all variants for a product
   - Type: Key

3. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

4. **Composite index on `tenantId` + `productId` + `isActive`**
   - Purpose: Fast filtering of active variants for public catalog
   - Type: Key

### Permissions

**Document-level permissions (set on creation):**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("any")                    // Public read for active variants
read("role:owner")
write("role:owner")
read("role:staff")
write("role:staff")
```

**Why these permissions:**
- Same permission model as products
- Public read for storefront (filtered by `isActive = true`)
- Owner/staff can manage variants

**Security:**
- Only active variants are returned in public catalog
- Inventory quantity is visible publicly (needed for "out of stock" display)

---

## Collection: `inventory_log`

**Purpose:** Append-only audit log of inventory changes. Tracks every inventory adjustment with reason and actor.

**Why this collection exists (APPEND-ONLY):**
1. **Audit Trail:** Never lose history of inventory changes
2. **Compliance:** Required for financial/accounting records
3. **Debugging:** Can trace inventory discrepancies
4. **Analytics:** Historical inventory trends
5. **Security:** Prevents tampering with inventory history

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `entityType` | enum | Yes | Entity type: `product` or `variant` |
| `entityId` | string (UUID) | Yes | Product or variant ID |
| `delta` | number | Yes | Inventory change (positive = increase, negative = decrease) |
| `reason` | string | Yes | Reason for change (e.g., "sale", "restock", "adjustment", "return") |
| `actorId` | string (UUID) | Yes | User ID who made the change |
| `createdAt` | datetime | Yes | ISO 8601 timestamp (immutable) |

### Indexes

1. **Composite index on `tenantId` + `entityType` + `entityId`**
   - Purpose: Fast lookup of inventory history for a product/variant
   - Type: Key

2. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

3. **Index on `createdAt`**
   - Purpose: Sort by time (for audit trail)
   - Type: Key

### Permissions

**Document-level permissions (set on creation):**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("role:owner")
write("role:owner")
read("role:staff")
write("role:staff")
```

**Why these permissions:**
- **NO public read** - Inventory logs are private
- Only owner/staff can read/write
- Write permission allows creating log entries (append-only)

**Security:**
- Append-only: No update or delete operations
- All inventory changes are logged
- Actor ID tracks who made the change

---

## Public vs Private Data

### Public Catalog (Storefront)

**What is exposed:**
- Product: `$id`, `title`, `description`, `slug`, `basePrice`, `currency`, `hasVariants`
- Variant: `$id`, `sku`, `price`, `inventoryQty`, `attributes`, `isActive`

**What is NEVER exposed:**
- `costPrice` (private cost information)
- `internalNotes` (private admin notes)
- Draft products (only `active` products)
- Inactive variants (only `isActive = true`)
- Inventory logs (completely private)

### Admin API (Owner/Staff)

**What is exposed:**
- All product fields (including `costPrice`, `internalNotes`)
- All variant fields
- All statuses (draft, active, archived)
- Inventory logs (for audit)

**Security:**
- Requires authentication (`X-User-Id` header)
- Requires tenant membership (`X-Tenant-Id` header)
- Validates role (owner/staff only)

---

## Tenant Isolation

### How tenantId is Resolved

#### Admin Calls (Owner/Staff)
1. Request includes `X-User-Id` and `X-Tenant-Id` headers
2. Tenant context resolver validates user has membership
3. Service validates `context.tenantId` matches requested tenant
4. Repository filters by `tenantId`

#### Public Catalog Calls
1. Request includes tenant slug in URL (e.g., `/catalog/my-store`)
2. Catalog service resolves tenant from slug
3. Repository filters by resolved `tenantId`
4. Only returns active products

### Cross-Tenant Access Prevention

**Layer 1: Context Resolution**
- Validates user has membership for tenant
- Blocks if no membership

**Layer 2: Service Validation**
- Validates `context.tenantId` matches requested tenant
- Blocks cross-tenant operations

**Layer 3: Repository Filtering**
- Always filters by `tenantId` in queries
- Never queries without tenant filter

**Layer 4: Database Permissions**
- Appwrite enforces `read("tenant:{tenantId}")` permission
- Blocks even if code has bugs

---

## Status Transitions

### Product Status

**Valid transitions:**
- `draft` → `active` (publish)
- `active` → `archived` (archive)
- `draft` → `archived` (archive without publishing)
- `archived` → `active` (reactivate)
- `active` → `draft` (unpublish)

**Invalid transitions:**
- Any other combination is rejected

### Variant Status

- `isActive: true` → `isActive: false` (deactivate)
- `isActive: false` → `isActive: true` (activate)

---

## Inventory Rules

### Non-Negative Inventory

**Rule:** Inventory quantity cannot go negative.

**Enforcement:**
- Validation in `VariantService.updateInventory()`
- Validation in `VariantService.updateVariant()`
- Throws `ValidationError` if negative

**Example:**
```typescript
// Current inventory: 10
// Attempt to decrease by 15
// Result: ValidationError("Inventory cannot go negative")
```

### Inventory Logging

**Rule:** All inventory changes must be logged.

**When logged:**
- Variant creation (initial stock)
- Inventory updates (restock, adjustment)
- Inventory delta changes

**Log entry includes:**
- Delta (positive or negative)
- Reason (e.g., "restock", "sale", "adjustment")
- Actor ID (who made the change)
- Timestamp

---

## Collection Creation Checklist

When creating collections in Appwrite:

- [ ] Create `products` collection
- [ ] Create `product_variants` collection
- [ ] Create `inventory_log` collection
- [ ] Set up indexes (see above)
- [ ] Configure document-level permissions
- [ ] Test product creation with proper permissions
- [ ] Test public catalog access (no auth)
- [ ] Verify private fields are not exposed
- [ ] Verify draft products don't appear publicly
- [ ] Verify inventory cannot go negative

