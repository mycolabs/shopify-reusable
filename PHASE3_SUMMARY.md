# Phase 3 Implementation Summary

## Overview

Phase 3 implements a secure, tenant-isolated cart system with:
- Guest and authenticated user support
- Product variant handling
- Inventory validation (without mutation)
- Price snapshots
- Tenant-scoped cart operations

## What Was Built

### ✅ Core Components

1. **Cart Management**
   - Get or create cart (guest/user)
   - Add items to cart
   - Update item quantities
   - Remove items
   - Clear cart

2. **Cart Validation**
   - Product status validation (active only)
   - Variant validation (active, belongs to product)
   - Quantity validation (>= 1, inventory check)
   - Price snapshot at add-to-cart time

3. **Guest Support**
   - Guest carts (userId = null)
   - Public permissions for guest access
   - Cart merge strategy (documented)

### ✅ Architecture Layers

1. **Repositories** (`src/repositories/`)
   - `AppwriteCartRepository` - Cart data access
   - `AppwriteCartItemRepository` - Cart item data access

2. **Services** (`src/services/`)
   - `CartService` - Cart business logic
   - `CartValidationService` - Validation logic

3. **Routes** (`src/routes/`)
   - `cart.routes.ts` - Cart endpoints

## API Endpoints

### GET /cart
Get active cart with items.

**Headers (optional for guest):**
- `X-User-Id`: Appwrite user ID (if authenticated)
- `X-Tenant-Id`: Tenant ID (required)
- `X-Tenant-Slug`: Tenant slug (alternative for public)

**Response (200):**
```json
{
  "success": true,
  "data": {
    "cart": {
      "$id": "cart-123",
      "tenantId": "tenant-456",
      "userId": "user-789",
      "status": "active",
      "createdAt": "2024-01-01T00:00:00.000Z"
    },
    "items": [
      {
        "$id": "item-123",
        "tenantId": "tenant-456",
        "cartId": "cart-123",
        "productId": "prod-456",
        "variantId": "var-789",
        "quantity": 2,
        "unitPrice": 29.99,
        "createdAt": "2024-01-01T00:00:00.000Z"
      }
    ],
    "total": 59.98
  }
}
```

### POST /cart/items
Add item to cart.

**Headers:**
- `X-User-Id`: Appwrite user ID (optional for guest)
- `X-Tenant-Id`: Tenant ID (required)
- `X-Tenant-Slug`: Tenant slug (alternative)

**Body:**
```json
{
  "productId": "prod-123",
  "variantId": "var-456",
  "quantity": 2
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "$id": "item-123",
    "tenantId": "tenant-456",
    "cartId": "cart-123",
    "productId": "prod-123",
    "variantId": "var-456",
    "quantity": 2,
    "unitPrice": 29.99,
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

### PATCH /cart/items/:id
Update cart item quantity.

**Headers:**
- `X-User-Id`: Appwrite user ID (optional for guest)
- `X-Tenant-Id`: Tenant ID (required)

**Body:**
```json
{
  "quantity": 3
}
```

### DELETE /cart/items/:id
Remove item from cart.

**Headers:**
- `X-User-Id`: Appwrite user ID (optional for guest)
- `X-Tenant-Id`: Tenant ID (required)

### DELETE /cart
Clear cart (remove all items).

**Headers:**
- `X-User-Id`: Appwrite user ID (optional for guest)
- `X-Tenant-Id`: Tenant ID (required)

---

## Tenant Context Resolution

### Guest Cart Operations

**How tenantId is resolved:**
1. Request includes `X-Tenant-Slug` header (from URL)
2. Tenant context resolver resolves tenant from slug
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
3. Add item: productId, variantId (validated to belong to tenant-123)
```

### Authenticated User Cart Operations

**How tenantId is resolved:**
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
3. Add item: productId, variantId (validated to belong to tenant-123)
```

### Cross-Tenant Access Prevention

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

**Result:** Cart cannot mix products from different tenants.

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

## Edge Cases Handled

### 1. Guest Cart → User Login Merge

**Scenario:** Guest adds items to cart, then logs in.

**Strategy:**
- **Option A: Merge Carts (Recommended)**
  - On login, find guest cart (userId = null)
  - Find user cart (userId = user-id)
  - Merge items from guest cart into user cart
  - Delete guest cart

- **Option B: Convert Guest Cart**
  - On login, update guest cart `userId` to user-id
  - Keep all items

**Implementation:** See `PHASE3_COLLECTIONS.md` for code example.

### 2. Product Archived While in Cart

**Scenario:** Product is archived after being added to cart.

**Strategy:**
- Cart items remain in cart (price snapshot preserved)
- Validation runs when:
  - User tries to update quantity → Check product status
  - User tries to checkout → Validate all items before order creation

**Result:** User can see archived product in cart, but cannot update or checkout.

### 3. Variant Disabled After Cart Add

**Scenario:** Variant is disabled (`isActive = false`) after being added to cart.

**Strategy:**
- Cart item remains (price snapshot preserved)
- Validation runs when:
  - User tries to update quantity → Check variant status
  - User tries to checkout → Validate all variants before order creation

**Result:** User can see disabled variant in cart, but cannot update or checkout.

### 4. Inventory Depleted After Cart Add

**Scenario:** Inventory goes to 0 after item added to cart.

**Strategy:**
- Cart item remains (price snapshot preserved)
- Validation runs when:
  - User tries to update quantity → Check inventory availability
  - User tries to checkout → Validate inventory before order creation

**Result:** User can see out-of-stock item in cart, but cannot update quantity or checkout.

---

## Why Cart is Separate from Order

1. **Lifecycle:** Cart is temporary (active/abandoned), order is permanent (created/completed)
2. **State:** Cart can be modified freely, order is immutable after creation
3. **User Experience:** Cart persists across sessions, order is a one-time transaction
4. **Business Logic:** Cart operations don't affect inventory, order operations do
5. **Data Model:** Cart is lightweight (just metadata), order contains full transaction details

---

## Files Created

### Code
- `functions/src/types/index.ts` - Updated with cart types
- `functions/src/config/appwrite.ts` - Updated with new collections
- `functions/src/schemas/cart.schema.ts` - Cart validation schemas
- `functions/src/repositories/cart.repository.ts` - Cart repository
- `functions/src/repositories/cart-item.repository.ts` - Cart item repository
- `functions/src/services/cart-validation.service.ts` - Validation service
- `functions/src/services/cart.service.ts` - Cart service
- `functions/src/routes/cart.routes.ts` - Cart routes
- `functions/src/index.ts` - Updated with cart routes

### Documentation
- `PHASE3_COLLECTIONS.md` - Collection schemas and edge cases
- `PHASE3_SUMMARY.md` - This file

---

## Security Guarantees

### ✅ Tenant Isolation
- All queries filter by `tenantId`
- Cart `tenantId` is immutable
- Items inherit cart `tenantId`
- Validation prevents cross-tenant mixing

### ✅ Guest Support
- Guest carts have `userId = null`
- Public permissions allow guest access
- Tenant isolation maintained via `tenantId`

### ✅ Inventory Safety
- Inventory is checked but not reserved
- Validation prevents negative quantities
- Inventory mutation happens at checkout (Phase 4)

### ✅ Price Protection
- Price is snapshotted at add-to-cart time
- Price changes don't affect existing cart items
- User pays the price they saw when adding to cart

---

## Example API Flows

### Flow 1: Guest Adds Item to Cart

```
1. GET /cart
   Headers: X-Tenant-Slug: my-store
   → Returns empty cart (no active cart exists)

2. POST /cart/items
   Headers: X-Tenant-Slug: my-store
   Body: { "productId": "prod-123", "variantId": "var-456", "quantity": 2 }
   → Creates cart (userId = null)
   → Adds item with price snapshot

3. GET /cart
   Headers: X-Tenant-Slug: my-store
   → Returns cart with items and total
```

### Flow 2: User Updates Cart Item

```
1. GET /cart
   Headers: X-User-Id: user-123, X-Tenant-Id: tenant-123
   → Returns user's active cart

2. PATCH /cart/items/item-123
   Headers: X-User-Id: user-123, X-Tenant-Id: tenant-123
   Body: { "quantity": 3 }
   → Updates item quantity

3. GET /cart
   → Returns updated cart with new total
```

### Flow 3: Product Archived After Cart Add

```
1. POST /cart/items
   Body: { "productId": "prod-123", "quantity": 1 }
   → Item added successfully

2. Admin archives product (status = "archived")

3. PATCH /cart/items/item-123
   Body: { "quantity": 2 }
   → ValidationError("Product is no longer available")

4. GET /cart
   → Still shows item (price snapshot preserved)
   → User can see item but cannot update
```

---

## Next Steps

1. **Deploy to Appwrite:**
   - Create collections (`carts`, `cart_items`)
   - Set up indexes
   - Configure permissions
   - Deploy Functions

2. **Phase 4:**
   - Orders domain
   - Checkout process
   - Inventory mutation at checkout
   - Payment processing

---

## Conclusion

Phase 3 provides a **secure, tenant-isolated cart system** with:

✅ **Guest support:** Public access with tenant isolation  
✅ **Variant handling:** Proper product/variant validation  
✅ **Inventory safety:** Checked but not mutated  
✅ **Price snapshots:** Protected from price changes  
✅ **Tenant isolation:** Multi-layer security  

This foundation enables Phase 4 (Orders, Checkout, Payments) while maintaining security and tenant isolation.

