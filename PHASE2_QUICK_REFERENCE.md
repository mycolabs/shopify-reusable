# Phase 2 Quick Reference

## Folder Structure Changes

```
functions/src/
├── repositories/
│   ├── product.repository.ts      ✅ NEW
│   ├── variant.repository.ts      ✅ NEW
│   └── inventory.repository.ts    ✅ NEW
├── services/
│   ├── product.service.ts         ✅ NEW
│   ├── variant.service.ts         ✅ NEW
│   └── catalog.service.ts         ✅ NEW
├── routes/
│   ├── products.routes.ts         ✅ NEW
│   └── catalog.routes.ts          ✅ NEW
├── schemas/
│   └── product.schema.ts          ✅ NEW
└── types/
    └── index.ts                   ✅ UPDATED
```

## Collections

1. **`products`** - Product master data
2. **`product_variants`** - Product variants
3. **`inventory_log`** - Append-only inventory audit log

## Key Endpoints

### Admin (Server-Only)
- `POST /products` - Create product
- `PATCH /products/:id` - Update product
- `POST /products/:id/archive` - Archive product
- `GET /products` - List products
- `GET /products/:id` - Get product
- `POST /products/:id/variants` - Create variant
- `PATCH /variants/:id` - Update variant
- `POST /variants/:id/inventory` - Update inventory
- `GET /products/:id/variants` - Get variants

### Public (Storefront)
- `GET /catalog/:tenantSlug` - Get catalog
- `GET /catalog/:tenantSlug/products/:productSlug` - Get product

## Security Rules

1. ✅ All writes go through Functions (server-only)
2. ✅ Public catalog is read-only
3. ✅ Every document contains `tenantId`
4. ✅ All queries filter by `tenantId`
5. ✅ Private fields never exposed publicly
6. ✅ Draft products don't appear publicly
7. ✅ Inventory cannot go negative

## Tenant Context Resolution

### Admin Calls
```
Headers:
  X-User-Id: user-id
  X-Tenant-Id: tenant-id

Flow:
  1. Validate membership
  2. Build context
  3. Filter by tenantId
```

### Public Calls
```
URL: /catalog/my-store

Flow:
  1. Resolve tenant from slug
  2. Filter by tenantId + status='active'
  3. Return sanitized data
```

## Public vs Private Fields

### Public (Catalog)
- `title`, `description`, `slug`
- `basePrice`, `currency`
- `hasVariants`
- Variant: `sku`, `price`, `inventoryQty`, `attributes`

### Private (Admin Only)
- `costPrice`
- `internalNotes`
- `status` (draft/archived)
- Inventory logs

## Inventory Rules

1. **Non-negative:** Inventory cannot go below 0
2. **Append-only log:** All changes logged
3. **Audit trail:** Includes actor, reason, timestamp

## Status Transitions

**Valid:**
- `draft` → `active`
- `active` → `archived`
- `archived` → `active`
- `active` → `draft`

**Invalid:** All other combinations

## Validation

- Slug: 3-100 chars, lowercase alphanumeric + hyphens
- SKU: 1-100 chars, unique within tenant
- Price: Non-negative number
- Inventory: Non-negative integer

## Error Codes

- `VALIDATION_ERROR` (400) - Invalid input
- `UNAUTHORIZED` (401) - No access
- `FORBIDDEN` (403) - Insufficient permissions
- `NOT_FOUND` (404) - Resource not found
- `CONFLICT` (409) - Duplicate slug/SKU

