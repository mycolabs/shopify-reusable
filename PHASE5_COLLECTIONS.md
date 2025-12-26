# Phase 5 Collections Schema

This document defines the collection schemas for Phase 5 (Payments + Webhooks).

## Collection: `payments`

**Purpose:** Stores provider transaction summary. Each document represents one payment transaction with a provider.

**Why this collection exists:**
- Links orders to provider payments
- Tracks payment status per provider
- Stores provider-specific IDs (payment ID, order ID)
- Enables refund tracking

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `orderId` | string (UUID) | Yes | Order ID (foreign key to orders) |
| `provider` | enum | Yes | Payment provider: `razorpay`, `stripe`, `cashfree` |
| `providerPaymentId` | string | Yes | Provider's payment ID (e.g., "pay_xxx" for Razorpay) |
| `providerOrderId` | string | Yes | Provider's order ID (e.g., "order_xxx" for Razorpay) |
| `amount` | number | Yes | Payment amount |
| `currency` | string | Yes | Currency code (ISO 3-letter) |
| `status` | enum | Yes | Payment status: `created`, `authorized`, `captured`, `failed`, `refunded` |
| `createdAt` | datetime | Yes | ISO 8601 timestamp of creation |
| `updatedAt` | datetime | No | ISO 8601 timestamp of last update |

### Indexes

1. **Composite unique index on `tenantId` + `provider` + `providerPaymentId`**
   - Purpose: Ensure unique payment per provider
   - Type: Unique

2. **Composite index on `tenantId` + `orderId`**
   - Purpose: Fast lookup of payment for order
   - Type: Key

3. **Composite index on `tenantId` + `provider` + `providerOrderId`**
   - Purpose: Fast lookup by provider order ID (for webhooks)
   - Type: Key

4. **Index on `tenantId`**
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
- **NO public read** - Payments are private
- Only staff can read/write
- Customer access via order (payment linked to order)

---

## Collection: `payment_events`

**Purpose:** Append-only audit log for payment events. Tracks every webhook event with raw payload.

**Why this collection exists (APPEND-ONLY):**
1. **Audit Trail:** Complete history of payment events
2. **Debugging:** Can trace payment issues
3. **Compliance:** Required for financial records
4. **Security:** Prevents tampering with payment history
5. **Signature Validation:** Tracks which events had valid signatures

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `provider` | enum | Yes | Payment provider: `razorpay`, `stripe`, `cashfree` |
| `providerEventId` | string | Yes | Provider's event ID (unique per provider) |
| `orderId` | string (UUID) | No | Order ID (nullable if unknown initially) |
| `paymentId` | string (UUID) | No | Payment ID (nullable if unknown initially) |
| `eventType` | string | Yes | Event type (e.g., "payment.captured") |
| `rawPayload` | object | Yes | Raw webhook payload (JSON) |
| `signatureValid` | boolean | Yes | Whether signature was valid |
| `createdAt` | datetime | Yes | ISO 8601 timestamp (immutable) |

### Indexes

1. **Composite unique index on `tenantId` + `provider` + `providerEventId`**
   - Purpose: Ensure unique event per provider
   - Type: Unique

2. **Composite index on `tenantId` + `orderId`**
   - Purpose: Fast lookup of events for order
   - Type: Key

3. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

4. **Index on `signatureValid`**
   - Purpose: Filter invalid signatures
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
- **NO public read** - Payment events are private
- Only staff can read/write
- Append-only: No update or delete operations

---

## Collection: `webhooks_log`

**Purpose:** Idempotency gate for webhook processing. Tracks which webhook events have been processed.

**Why this collection exists:**
1. **Idempotency:** Prevents duplicate processing of same webhook
2. **Performance:** Fast lookup (already processed = return 200 OK)
3. **Debugging:** Track webhook processing status
4. **Error Tracking:** Log failed webhook processing

### Schema

| Attribute | Type | Required | Description |
|-----------|------|----------|-------------|
| `$id` | string | Yes | Appwrite auto-generated document ID |
| `tenantId` | string (UUID) | Yes | Tenant identifier (for filtering) |
| `provider` | enum | Yes | Payment provider: `razorpay`, `stripe`, `cashfree` |
| `providerEventId` | string | Yes | Provider's event ID (idempotency key) |
| `processedAt` | datetime | Yes | ISO 8601 timestamp of processing |
| `status` | enum | Yes | Processing status: `processed`, `skipped_duplicate`, `failed` |
| `error` | string | No | Error message (if failed) |

### Indexes

1. **Composite unique index on `tenantId` + `provider` + `providerEventId`**
   - Purpose: Ensure unique webhook event per provider (idempotency)
   - Type: Unique

2. **Index on `tenantId`**
   - Purpose: Fast filtering by tenant
   - Type: Key

3. **Index on `status`**
   - Purpose: Filter by processing status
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
- **NO public read** - Webhook logs are private
- Only staff can read/write
- Used internally for idempotency

---

## Provider Abstraction

### Interface: `IPaymentProvider`

All payment providers implement this interface:

```typescript
interface IPaymentProvider {
  createPaymentSession(input: PaymentSessionInput): Promise<PaymentSession>;
  verifyWebhookSignature(headers: Record<string, string>, rawBody: string): boolean;
  parseWebhookEvent(rawBody: string): WebhookEvent;
  initiateRefund(input: RefundInput): Promise<RefundResult>;
}
```

### Razorpay Implementation

**Signature Verification:**
- Uses HMAC SHA256
- Signature in `X-Razorpay-Signature` header
- Secret from `RAZORPAY_WEBHOOK_SECRET` env var

**Webhook Payload:**
```json
{
  "event": "payment.captured",
  "payload": {
    "payment": {
      "entity": {
        "id": "pay_xxx",
        "order_id": "order_xxx",
        "status": "captured",
        "amount": 50000,
        "currency": "INR"
      }
    }
  }
}
```

### Stripe Implementation (TODO)

**Signature Verification:**
- Uses HMAC SHA256
- Signature in `Stripe-Signature` header
- Uses Stripe SDK: `stripe.webhooks.constructEvent()`

### Cashfree Implementation (TODO)

**Signature Verification:**
- Provider-specific implementation
- Signature in `X-Cashfree-Signature` header

---

## Webhook Processing Flow

### Step 1: Signature Verification

```
1. Extract signature from headers
2. Compute expected signature using webhook secret
3. Compare signatures (constant-time)
4. If invalid → log payment_event with signatureValid=false → return 400
```

### Step 2: Idempotency Check

```
1. Extract providerEventId from parsed webhook
2. Check webhooks_log for existing entry
3. If exists and status=processed → return 200 OK (idempotent)
4. If exists and status=failed → retry processing
```

### Step 3: Parse Webhook Event

```
1. Parse raw body to extract event details
2. Extract: providerEventId, eventType, providerPaymentId, providerOrderId, status, amount
3. If parse fails → log payment_event with signatureValid=false → return 400
```

### Step 4: Find Order

```
1. Search payment by providerOrderId
2. Get order from payment.orderId
3. If order not found → log payment_event (orderId=null) → log webhook as failed → return 200 (don't fail)
```

### Step 5: Update Records

```
1. Create or update payment record
2. Append payment_event (always, even if duplicate)
3. Update order.paymentStatus
4. Update order.status (if allowed by state machine)
5. Update payment_intent.status
6. Log webhook as processed
```

---

## Raw Body Handling

### Why Raw Body is Critical

**Signature verification requires raw body:**
- Providers sign the raw request body
- JSON parsing can modify the body (whitespace, ordering)
- Modified body = invalid signature = security risk

### Appwrite Functions Raw Body

**How to access raw body:**
```typescript
// In route handler
const rawBody = req.payloadRaw || req.payload || '';
```

**Note:** Appwrite Functions may parse JSON automatically. For webhooks:
1. Configure webhook endpoint to preserve raw body
2. Use `req.payloadRaw` if available
3. If not available, configure Appwrite to not parse JSON for webhook routes

---

## Collection Creation Checklist

When creating collections in Appwrite:

- [ ] Create `payments` collection
- [ ] Create `payment_events` collection
- [ ] Create `webhooks_log` collection
- [ ] Set up indexes (see above)
- [ ] Configure document-level permissions
- [ ] Test payment session creation
- [ ] Test webhook processing
- [ ] Test idempotency (duplicate webhooks)
- [ ] Test signature verification

---

## Summary

**Payments Collection:**
- Provider transaction summary
- Links orders to provider payments
- Tracks payment status

**Payment Events Collection:**
- Append-only audit log
- Raw webhook payloads
- Signature validation tracking

**Webhooks Log Collection:**
- Idempotency gate
- Processing status tracking
- Error logging

**Provider Abstraction:**
- Pluggable providers (Razorpay, Stripe, Cashfree)
- Consistent interface
- Provider-specific implementations

