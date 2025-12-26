# Phase 3 Quick Reference

## Folder Structure Changes

```
functions/src/
├── repositories/
│   ├── cart.repository.ts           ✅ NEW
│   └── cart-item.repository.ts      ✅ NEW
├── services/
│   ├── cart.service.ts               ✅ NEW
│   └── cart-validation.service.ts   ✅ NEW
├── routes/
│   └── cart.routes.ts                ✅ NEW
└── schemas/
    └── cart.schema.ts               ✅ NEW
```

## Collections

1. **`carts`** - Cart master data
2. **`cart_items`** - Cart items

## Key Endpoints

- `GET /cart` - Get active cart with items
- `POST /cart/items` - Add item to cart
- `PATCH /cart/items/:id` - Update item quantity
- `DELETE /cart/items/:id` - Remove item
- `DELETE /cart` - Clear cart

## Security Rules

1. ✅ Cart is tenant-scoped
2. ✅ Cart items inherit cart `tenantId`
3. ✅ Inventory is NOT mutated at cart stage
4. ✅ Product/variant status validated
5. ✅ Price snapshotted at add-to-cart time

## Tenant Context Resolution

### Guest Cart
```
Headers: X-Tenant-Slug: my-store
Flow: Resolve tenant from slug → Create cart (userId = null)
```

### User Cart
```
Headers: X-User-Id: user-123, X-Tenant-Id: tenant-123
Flow: Validate membership → Create cart (userId = user-123)
```

## Business Rules

- Quantity >= 1
- Product must be active
- Variant must be active (if provided)
- Variant must belong to product
- Price snapshot at add-to-cart time
- Duplicate items merge quantities

## Edge Cases

1. **Guest → User Merge:** Merge guest cart into user cart on login
2. **Product Archived:** Item remains, validation on update/checkout
3. **Variant Disabled:** Item remains, validation on update/checkout
4. **Inventory Depleted:** Item remains, validation on update/checkout

## Why Cart ≠ Order

- **Cart:** Temporary, mutable, no inventory impact
- **Order:** Permanent, immutable, affects inventory

## Validation

- Product status: `active` only
- Variant status: `isActive = true`
- Quantity: >= 1, integer
- Inventory: Checked but not reserved

## Error Codes

- `VALIDATION_ERROR` (400) - Invalid input or product/variant unavailable
- `NOT_FOUND` (404) - Cart/item not found
- `FORBIDDEN` (403) - Cross-tenant access attempt

