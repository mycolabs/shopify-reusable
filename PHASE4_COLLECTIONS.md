# Phase 4 Collections Schema

This document defines the collection schemas for Phase 4 (Orders & Checkout).

## Collection: `orders`

**Purpose:** Stores order master data. Each document represents one completed checkout/order.

**Why this collection exists:**
- Permanent record of transactions
- Order status tracking (state machine)
- Payment and fulfillment status
- Customer and shipping information
- Financial totals

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `orderNumber` | string | Yes | Human-readable order number (e.g., "ORD-ABCD-1234-XYZ") |
| `userId` | string (UUID) | Yes | Customer user ID |
| `status` | enum | Yes | Order status: `created`, `pending_payment`, `paid`, `confirmed`, `fulfilled`, `cancelled`, `refund_pending`, `refunded` |
| `currency` | string | Yes | Currency code (ISO 3-letter, e.g., "USD") |
| `subtotal` | number | Yes | Subtotal before tax/shipping/discounts |
| `tax` | number | Yes | Tax amount |
| `shippingFee` | number | Yes | Shipping fee |
| `discountTotal` | number | Yes | Total discounts applied |
| `grandTotal` | number | Yes | Final total (subtotal + tax + shipping - discounts) |
| `paymentStatus` | enum | Yes | Payment status: `unpaid`, `pending`, `paid`, `failed`, `refunded` |
| `fulfillmentStatus` | enum | Yes | Fulfillment status: `unfulfilled`, `partial`, `fulfilled`, `cancelled` |
| `shippingAddress` | object | Yes | Shipping address (Address type) |
| `billingAddress` | object | Yes | Billing address (Address type) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite unique index on `tenantId` + `orderNumber`**
   - Purpose: Fast lookup by order number (unique within tenant)
   - Type: Unique

2. **Composite index on `tenantId` + `userId`**
   - Purpose: Fast lookup of customer orders
   - Type: Key

3. **Composite index on `tenantId` + `status`**
   - Purpose: Fast filtering by status (for staff)
   - Type: Key

4. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

### Permissions

**Document-level permissions (set on creation):**
```
read("tenant:{tenantId}")
write("tenant:{tenantId}")
read("user:{userId}")          // Customer can read their own orders
read("role:owner")
write("role:owner")
read("role:staff")
write("role:staff")
```

**Why these permissions:**
- `read("tenant:{tenantId}")`: Staff can read tenant orders
- `read("user:{userId}")`: Customer can read their own orders
- Staff can write for status updates
- NO public read - orders are private

**Security:**
- Customer can only read orders where `userId` matches
- Staff can read all tenant orders
- Cross-tenant access prevented by `tenantId` filtering

---

## Collection: `order_items`

**Purpose:** Stores order line items with price snapshots. Each document represents one product/variant in an order.

**Why this collection exists:**
- Price snapshots (price at checkout time)
- Product/variant snapshots (title, SKU)
- Quantity and line totals
- Links to products/variants for reference

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `orderId` | string (UUID) | Yes | Order ID (foreign key to orders) |
| `productId` | string (UUID) | Yes | Product ID (foreign key to products) |
| `variantId` | string (UUID) | No | Variant ID (null if product has no variants) |
| `titleSnapshot` | string | Yes | Product title at checkout time |
| `skuSnapshot` | string | Yes | SKU at checkout time |
| `unitPriceSnapshot` | number | Yes | Unit price at checkout time |
| `quantity` | number | Yes | Item quantity |
| `lineTotal` | number | Yes | Line total (unitPriceSnapshot * quantity) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |

### Indexes

1. **Composite index on `tenantId` + `orderId`**
   - Purpose: Fast lookup of all items in an order
   - Type: Key

2. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

3. **Index on `orderId`**
   - Purpose: Fast lookup by order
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
- Same permission model as orders
- Customer access via order (order items inherit order permissions)
- Staff can read/write for management

---

## Collection: `order_events`

**Purpose:** Append-only audit log for order state changes. Tracks every status change with actor and metadata.

**Why this collection exists (APPEND-ONLY):**
1. **Audit Trail:** Complete history of order state changes
2. **Compliance:** Required for financial/legal records
3. **Debugging:** Can trace order issues
4. **Analytics:** Order lifecycle analysis
5. **Security:** Prevents tampering with order history

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `orderId` | string (UUID) | Yes | Order ID (foreign key to orders) |
| `eventType` | enum | Yes | Event type: `order_created`, `status_changed`, `payment_status_changed`, `fulfillment_status_changed`, `inventory_reserved`, `inventory_released`, `refund_initiated`, `refund_completed` |
| `fromStatus` | string | No | Previous status (null for creation) |
| `toStatus` | string | No | New status (null for some events) |
| `actorId` | string (UUID) | Yes | User ID who triggered the event |
| `meta` | object | Yes | Additional metadata (JSON) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp (immutable) |

### Indexes

1. **Composite index on `tenantId` + `orderId`**
   - Purpose: Fast lookup of order event history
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
- **NO public read** - Order events are private
- Only staff can read/write
- Append-only: No update or delete operations

---

## Collection: `payment_intents`

**Purpose:** Provider-agnostic payment intent tracking. Handles idempotency for payment processing.

**Why this collection exists:**
- Idempotency: Prevents duplicate orders on retry
- Payment status tracking
- Provider abstraction (Stripe, PayPal, etc.)
- Links orders to payment processing

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `orderId` | string (UUID) | Yes | Order ID (foreign key to orders) |
| `provider` | string | No | Payment provider (null in Phase 4) |
| `amount` | number | Yes | Payment amount |
| `currency` | string | Yes | Currency code (ISO 3-letter) |
| `status` | enum | Yes | Payment status: `created`, `pending`, `succeeded`, `failed`, `cancelled` |
| `idempotencyKey` | string | Yes | Idempotency key (unique within tenant + user) |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite unique index on `tenantId` + `idempotencyKey`**
   - Purpose: Fast idempotency check (unique constraint)
   - Type: Unique

2. **Composite index on `tenantId` + `orderId`**
   - Purpose: Fast lookup of payment intent for order
   - Type: Key

3. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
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
- **NO public read** - Payment intents are private
- Only staff can read/write
- Customer access via order (payment intent linked to order)

---

## State Machine

### Valid State Transitions

| From | To | Actor | Event Type |
|------|-----|-------|------------|
| `null` | `created` | `system` | `order_created` |
| `created` | `pending_payment` | `customer` | `status_changed` |
| `pending_payment` | `paid` | `system` | `payment_status_changed` |
| `pending_payment` | `cancelled` | `customer` | `status_changed` |
| `paid` | `confirmed` | `system` | `status_changed` |
| `confirmed` | `fulfilled` | `staff` | `fulfillment_status_changed` |
| `created` | `cancelled` | `customer` | `status_changed` |
| `paid` | `cancelled` | `staff` | `status_changed` |
| `paid` | `refund_pending` | `staff` | `refund_initiated` |
| `refund_pending` | `refunded` | `system` | `refund_completed` |

### Customer-Initiated Transitions

- `created` → `pending_payment` (start checkout)
- `created` → `cancelled` (cancel before payment)
- `pending_payment` → `cancelled` (cancel during payment)

### Staff-Initiated Transitions

- `paid` → `cancelled` (cancel after payment)
- `confirmed` → `fulfilled` (fulfill order)
- `paid` → `refund_pending` (initiate refund)

### System-Initiated Transitions

- `null` → `created` (order creation)
- `pending_payment` → `paid` (payment received)
- `paid` → `confirmed` (auto-confirm)
- `refund_pending` → `refunded` (refund completed)

---

## Idempotency Strategy

### How It Works

1. **Client generates idempotency key** (UUID or unique string)
2. **Checkout request includes idempotency key**
3. **Service checks for existing payment intent** with same key
4. **If exists:** Return existing order (idempotent)
5. **If not exists:** Create new order and payment intent

### Idempotency Key Format

- Must be unique per tenant + user
- Recommended: UUID v4
- Stored in `payment_intents.idempotencyKey`

### Example Flow

```
Request 1:
POST /checkout
{
  "idempotencyKey": "abc-123",
  ...
}
→ Creates order-1, payment-intent-1

Request 2 (retry):
POST /checkout
{
  "idempotencyKey": "abc-123",
  ...
}
→ Returns order-1 (idempotent)
```

---

## Inventory Protection Strategy

### Optimistic Concurrency

1. **Check current inventory** (read variant)
2. **Validate sufficient quantity**
3. **Deduct inventory atomically** (update variant)
4. **Log inventory change**

### Inventory Release

- **When:** Order cancelled after payment/confirmation
- **How:** Add back inventory quantity
- **Log:** Inventory change with reason "order_cancelled"

### Limitations

- **No true atomicity:** Appwrite doesn't support transactions
- **Race conditions:** Multiple concurrent checkouts could cause issues
- **Future:** Consider distributed locks or database transactions

---

## Collection Creation Checklist

When creating collections in Appwrite:

- [ ] Create `orders` collection
- [ ] Create `order_items` collection
- [ ] Create `order_events` collection
- [ ] Create `payment_intents` collection
- [ ] Set up indexes (see above)
- [ ] Configure document-level permissions
- [ ] Test order creation
- [ ] Test idempotency
- [ ] Test inventory protection
- [ ] Test state transitions

