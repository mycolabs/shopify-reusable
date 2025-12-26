# Phase 4 Quick Reference

## Folder Structure Changes

```
functions/src/
├── repositories/
│   ├── order.repository.ts           ✅ NEW
│   ├── order-item.repository.ts       ✅ NEW
│   ├── order-event.repository.ts      ✅ NEW
│   └── payment-intent.repository.ts   ✅ NEW
├── services/
│   ├── checkout.service.ts            ✅ NEW
│   ├── order.service.ts               ✅ NEW
│   ├── pricing.service.ts             ✅ NEW
│   ├── inventory-protection.service.ts ✅ NEW
│   └── order-event.service.ts         ✅ NEW
├── routes/
│   └── orders.routes.ts               ✅ NEW
└── utils/
    ├── state-machine.ts               ✅ NEW
    └── order-number.ts                 ✅ NEW
```

## Collections

1. **`orders`** - Order master data
2. **`order_items`** - Order line items (price snapshots)
3. **`order_events`** - Append-only audit log
4. **`payment_intents`** - Payment tracking + idempotency

## Key Endpoints

### Customer
- `POST /checkout` - Checkout from cart (idempotent)
- `GET /orders` - List customer orders
- `GET /orders/:id` - Get customer order

### Staff
- `GET /admin/orders` - List tenant orders
- `PATCH /admin/orders/:id/status` - Update order status

## State Machine

### Valid Transitions

| From | To | Actor |
|------|-----|-------|
| `null` | `created` | `system` |
| `created` | `pending_payment` | `customer` |
| `pending_payment` | `paid` | `system` |
| `pending_payment` | `cancelled` | `customer` |
| `paid` | `confirmed` | `system` |
| `confirmed` | `fulfilled` | `staff` |
| `paid` | `cancelled` | `staff` |
| `paid` | `refund_pending` | `staff` |
| `refund_pending` | `refunded` | `system` |

## Security Rules

1. ✅ All checkout/order mutations run in Functions
2. ✅ Every document includes `tenantId`
3. ✅ Orders are idempotent (idempotencyKey)
4. ✅ State transitions validated
5. ✅ Inventory cannot go negative
6. ✅ Customer can only read own orders
7. ✅ Staff can read/manage tenant orders

## Idempotency

- **Required:** `idempotencyKey` in checkout request
- **Storage:** `payment_intents.idempotencyKey`
- **Behavior:** Same key returns same order

## Inventory Protection

- **Strategy:** Optimistic concurrency
- **Reservation:** At checkout (deduct inventory)
- **Release:** On cancellation (add back inventory)
- **Logging:** All changes logged

## Permissions

- **Customer:** `read("user:{userId}")` - own orders only
- **Staff:** `read("tenant:{tenantId}")` - all tenant orders
- **Order Events:** Staff only (append-only)
- **Payment Intents:** Staff only

## Business Rules

- Price snapshots at checkout time
- Inventory reserved at checkout
- Inventory released on cancellation
- State transitions validated
- All changes audited

## Error Codes

- `VALIDATION_ERROR` (400) - Invalid transition or input
- `NOT_FOUND` (404) - Order not found
- `FORBIDDEN` (403) - Access denied
- `CONFLICT` (409) - Duplicate idempotency key (shouldn't happen)

