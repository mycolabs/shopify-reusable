# Phase 3 Collections Schema

This document defines the collection schemas for Phase 3 (Cart System).

## Collection: `carts`

**Purpose:** Stores shopping cart master data. Each document represents one cart (guest or user).

**Why this collection exists:**
- Cart persistence (guest and authenticated users)
- Cart status tracking (active, converted, abandoned)
- Tenant-scoped cart management
- Foundation for order conversion

**Why cart is separate from order:**
1. **Lifecycle:** Cart is temporary (active/abandoned), order is permanent (created/completed)
2. **State:** Cart can be modified freely, order is immutable after creation
3. **User Experience:** Cart persists across sessions, order is a one-time transaction
4. **Business Logic:** Cart operations don't affect inventory, order operations do
5. **Data Model:** Cart is lightweight (just metadata), order contains full transaction details

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `userId` | string (UUID) | No | User ID (null for guest carts) |
| `status` | enum | Yes | Cart status: `active`, `converted`, `abandoned` |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite index on `tenantId` + `userId` + `status`**
   - Purpose: Fast lookup of active cart for user/guest
   - Type: Key

2. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

3. **Index on `status`**
   - Purpose: Filter active carts
   - Type: Key

### Permissions

**Document-level permissions (set on creation):**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("any")                    // Public read/write for guest carts
write("any")
read("role:owner")
write("role:owner")
read("role:staff")
write("role:staff")
```

**Why these permissions:**
- `read("tenant:{tenantId}")`: Only users with membership can read
- `write("tenant:{tenantId}")`: Only users with membership can write
- `read("any")` / `write("any")`: Public access for guest carts (session-based)
- Owner/staff can read/write for admin operations

**Security:**
- Guest carts use `read("any")` / `write("any")` for public access
- Tenant isolation enforced via `tenantId` filtering
- Cart operations validate tenant context

---

## Collection: `cart_items`

**Purpose:** Stores individual items in a cart. Each document represents one product/variant in a cart.

**Why this collection exists:**
- Cart item management (add, update, remove)
- Price snapshots (price at add-to-cart time)
- Quantity tracking
- Variant support

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `cartId` | string (UUID) | Yes | Cart ID (foreign key to carts) |
| `productId` | string (UUID) | Yes | Product ID (foreign key to products) |
| `variantId` | string (UUID) | No | Variant ID (null if product has no variants) |
| `quantity` | number | Yes | Item quantity (positive integer) |
| `unitPrice` | number | Yes | Price snapshot at add-to-cart time |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite index on `tenantId` + `cartId`**
   - Purpose: Fast lookup of all items in a cart
   - Type: Key

2. **Composite index on `tenantId` + `cartId` + `productId` + `variantId`**
   - Purpose: Check if item already exists in cart (for merge logic)
   - Type: Key

3. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

4. **Index on `cartId`**
   - Purpose: Fast lookup by cart
   - Type: Key

### Permissions

**Document-level permissions (set on creation):**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("any")                    // Public read/write for guest carts
write("any")
read("role:owner")
write("role:owner")
read("role:staff")
write("role:staff")
```

**Why these permissions:**
- Same permission model as carts
- Public access for guest carts
- Tenant isolation enforced

**Security:**
- Cart items inherit tenant from cart
- All queries filter by `tenantId`
- Items cannot be added to carts from different tenants

---

## Tenant Isolation

### How tenantId is Resolved for Cart Operations

#### Guest Cart (Public Storefront)
1. Request includes `X-Tenant-Slug` header (from URL)
2. Catalog service resolves tenant from slug
3. Cart service creates/gets cart with resolved `tenantId`
4. All cart items inherit `tenantId` from cart

**Example:**
```
POST /cart/items
Headers:
  X-Tenant-Slug: my-store

Flow:
1. Resolve tenant: slug "my-store" → tenantId "tenant-123"
2. Get/create cart: tenantId = "tenant-123", userId = null
3. Add item: cartId, productId, variantId (all scoped to tenant-123)
```

#### Authenticated User Cart
1. Request includes `X-User-Id` and `X-Tenant-Id` headers
2. Tenant context resolver validates membership
3. Cart service creates/gets cart with `tenantId` and `userId`
4. All cart items inherit `tenantId` from cart

**Example:**
```
POST /cart/items
Headers:
  X-User-Id: user-123
  X-Tenant-Id: tenant-123

Flow:
1. Validate membership: user-123 → tenant-123 ✅
2. Get/create cart: tenantId = "tenant-123", userId = "user-123"
3. Add item: cartId, productId, variantId (all scoped to tenant-123)
```

### How Cart Cannot Mix Products from Different Tenants

**Layer 1: Cart Creation**
- Cart is created with `tenantId` from context
- Cart `tenantId` is immutable

**Layer 2: Item Addition**
- Item `tenantId` must match cart `tenantId`
- Product/variant validation checks `tenantId`

**Layer 3: Repository Filtering**
- All queries filter by `tenantId`
- Items cannot be queried without `tenantId`

**Layer 4: Service Validation**
- `CartService.addItem()` validates product belongs to tenant
- `CartValidationService` validates product/variant `tenantId`

**Example Attack Prevention:**
```
Attack: User tries to add product from tenant-456 to cart in tenant-123

Flow:
1. Cart has tenantId = "tenant-123"
2. Product has tenantId = "tenant-456"
3. Validation: product.tenantId !== cart.tenantId ❌
4. Result: ValidationError("Product not found or access denied")
```

---

## Business Rules

### Quantity Rules

1. **Minimum Quantity:** Quantity must be >= 1
2. **Integer Only:** Quantity must be an integer
3. **Inventory Check:** If variant, check inventory availability (but don't reserve)

### Product/Variant Rules

1. **Product Must Be Active:** Only active products can be added to cart
2. **Variant Must Be Active:** If variant provided, it must be active
3. **Variant Belongs to Product:** Variant must belong to the product
4. **Price Snapshot:** Price is captured at add-to-cart time (stored in `unitPrice`)

### Cart Rules

1. **One Active Cart:** User/guest has one active cart per tenant
2. **Cart Status:** Only active carts can be modified
3. **Duplicate Items:** If item already exists, update quantity instead of creating duplicate

---

## Edge Cases

### Edge Case 1: Guest Cart → User Login Merge

**Scenario:** Guest adds items to cart, then logs in.

**Strategy:**
1. **Option A: Merge Carts (Recommended)**
   - On login, find guest cart (userId = null)
   - Find user cart (userId = user-id)
   - Merge items from guest cart into user cart
   - Delete guest cart
   - Update user cart items (merge quantities if duplicates)

2. **Option B: Convert Guest Cart**
   - On login, update guest cart `userId` to user-id
   - Keep all items

**Implementation:**
```typescript
// On user login
async function mergeGuestCartToUser(tenantId: string, userId: string) {
  const guestCart = await cartRepo.getActiveCartByUser(tenantId, null);
  const userCart = await cartRepo.getActiveCartByUser(tenantId, userId);
  
  if (guestCart && userCart) {
    // Merge items
    const guestItems = await cartItemRepo.getByCartId(tenantId, guestCart.$id);
    for (const item of guestItems) {
      await cartService.addItem(userCart.$id, {
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
      }, context);
    }
    // Delete guest cart
    await cartRepo.updateStatus(tenantId, guestCart.$id, 'converted');
  } else if (guestCart && !userCart) {
    // Convert guest cart to user cart
    await cartRepo.updateUserId(tenantId, guestCart.$id, userId);
  }
}
```

### Edge Case 2: Product Archived While in Cart

**Scenario:** Product is archived after being added to cart.

**Strategy:**
- Cart items remain in cart (price snapshot preserved)
- Validation runs when:
  - User tries to update quantity → Check product status
  - User tries to checkout → Validate all items before order creation

**Implementation:**
```typescript
// On cart update
const product = await productRepo.getById(tenantId, item.productId);
if (product.status !== 'active') {
  throw new ValidationError('Product is no longer available');
}
```

### Edge Case 3: Variant Disabled After Cart Add

**Scenario:** Variant is disabled (`isActive = false`) after being added to cart.

**Strategy:**
- Cart item remains (price snapshot preserved)
- Validation runs when:
  - User tries to update quantity → Check variant status
  - User tries to checkout → Validate all variants before order creation

**Implementation:**
```typescript
// On cart update
if (item.variantId) {
  const variant = await variantRepo.getById(tenantId, item.variantId);
  if (!variant.isActive) {
    throw new ValidationError('Variant is no longer available');
  }
}
```

### Edge Case 4: Inventory Depleted After Cart Add

**Scenario:** Inventory goes to 0 after item added to cart.

**Strategy:**
- Cart item remains (price snapshot preserved)
- Validation runs when:
  - User tries to update quantity → Check inventory availability
  - User tries to checkout → Validate inventory before order creation

**Implementation:**
```typescript
// On cart update
if (item.variantId) {
  const variant = await variantRepo.getById(tenantId, item.variantId);
  if (variant.inventoryQty < quantity) {
    throw new ValidationError('Insufficient inventory');
  }
}
```

---

## Collection Creation Checklist

When creating collections in Appwrite:

- [ ] Create `carts` collection
- [ ] Create `cart_items` collection
- [ ] Set up indexes (see above)
- [ ] Configure document-level permissions
- [ ] Test cart creation (guest and user)
- [ ] Test cart item addition
- [ ] Verify tenant isolation
- [ ] Test edge cases (archived product, disabled variant)

---

## Summary

**Cart vs Order:**
- **Cart:** Temporary, mutable, no inventory impact
- **Order:** Permanent, immutable, affects inventory

**Tenant Isolation:**
- Cart `tenantId` is set at creation
- All items inherit cart `tenantId`
- Validation prevents cross-tenant mixing

**Guest Support:**
- Guest carts have `userId = null`
- Public permissions allow guest access
- Cart merge on login (future implementation)

