# Phase 5 Implementation Summary

## Overview

Phase 5 implements production-grade payments with:
- Pluggable payment providers (Razorpay first, Stripe/Cashfree-ready)
- Payment session creation
- Webhook signature verification
- Idempotent webhook processing
- Order status updates
- Append-only payment event logging

## What Was Built

### ✅ Core Components

1. **Payment Provider Abstraction**
   - `IPaymentProvider` interface
   - Razorpay implementation
   - Stripe/Cashfree stubs (TODO)

2. **Payment Session Management**
   - Create payment sessions for orders
   - Provider-agnostic interface
   - Payment URL generation

3. **Webhook Processing**
   - Signature verification
   - Idempotency handling
   - Event parsing
   - Order status updates

4. **Payment Event Logging**
   - Append-only audit log
   - Raw payload storage
   - Signature validation tracking

### ✅ Architecture Layers

1. **Providers** (`src/providers/`)
   - `payment-provider.interface.ts` - Provider interface
   - `razorpay.provider.ts` - Razorpay implementation
   - `stripe.provider.ts` - Stripe stub (TODO)
   - `cashfree.provider.ts` - Cashfree stub (TODO)

2. **Repositories** (`src/repositories/`)
   - `AppwritePaymentRepository` - Payment data access
   - `AppwritePaymentEventRepository` - Payment event access
   - `AppwriteWebhookLogRepository` - Webhook log access

3. **Services** (`src/services/`)
   - `PaymentService` - Payment orchestration

4. **Routes** (`src/routes/`)
   - `payments.routes.ts` - Payment endpoints

## API Endpoints

### POST /payments/session
Create payment session for order.

**Headers:**
- `X-User-Id`: Appwrite user ID (required)
- `X-Tenant-Id`: Tenant ID (required)

**Body:**
```json
{
  "orderId": "order-123",
  "provider": "razorpay"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "providerOrderId": "order_xxx",
    "paymentUrl": "https://checkout.razorpay.com/...",
    "meta": {
      "keyId": "rzp_test_xxx",
      "amount": 44.99,
      "currency": "USD"
    }
  }
}
```

### POST /payments/webhook/:provider
Handle webhook from payment provider.

**Important:** Raw body required (no JSON parsing before signature verification)

**Headers:**
- Provider-specific headers (e.g., `X-Razorpay-Signature`)
- `X-Tenant-Id`: Tenant ID (required)

**Body:** Raw webhook payload (string)

**Response (200):**
```json
{
  "success": true,
  "message": "Webhook processed"
}
```

### POST /payments/refund
Initiate refund (staff only).

**Headers:**
- `X-User-Id`: Appwrite user ID (required, must be staff)
- `X-Tenant-Id`: Tenant ID (required)

**Body:**
```json
{
  "orderId": "order-123",
  "amount": 10.00
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "refundId": "rfnd_xxx",
    "status": "succeeded"
  }
}
```

---

## Webhook Processing Flow

### 1. Signature Verification

```
Request → Extract signature from headers
        → Compute expected signature using webhook secret
        → Compare signatures (constant-time)
        → If invalid → log payment_event (signatureValid=false) → return 400
```

### 2. Idempotency Check

```
Parse webhook → Extract providerEventId
             → Check webhooks_log
             → If already processed → return 200 OK (idempotent)
```

### 3. Event Processing

```
Parse event → Find order by providerOrderId
           → Create/update payment record
           → Append payment_event (always)
           → Update order.paymentStatus
           → Update order.status (if allowed)
           → Log webhook as processed
```

---

## Security Features

### ✅ Signature Verification

- **Mandatory:** All webhooks verified before processing
- **Constant-time comparison:** Prevents timing attacks
- **Invalid signatures logged:** Track security issues

### ✅ Idempotency

- **Provider event ID:** Used as idempotency key
- **Duplicate detection:** Fast lookup in webhooks_log
- **Safe retries:** Same webhook returns 200 OK without duplicate processing

### ✅ Append-Only Events

- **Payment events:** Never overwritten
- **Raw payloads:** Stored for debugging
- **Signature tracking:** Know which events were valid

### ✅ Never Trust Client

- **Webhook-only updates:** Order status only updated via webhooks
- **Client-reported success ignored:** Only provider webhooks trusted
- **Signature required:** No unsigned webhooks processed

---

## Provider Abstraction

### Interface

```typescript
interface IPaymentProvider {
  createPaymentSession(input): Promise<PaymentSession>;
  verifyWebhookSignature(headers, rawBody): boolean;
  parseWebhookEvent(rawBody): WebhookEvent;
  initiateRefund(input): Promise<RefundResult>;
}
```

### Razorpay Implementation

**Environment Variables:**
- `RAZORPAY_KEY_ID`: Razorpay key ID
- `RAZORPAY_KEY_SECRET`: Razorpay key secret
- `RAZORPAY_WEBHOOK_SECRET`: Webhook secret for signature verification

**Signature Verification:**
- Uses HMAC SHA256
- Signature in `X-Razorpay-Signature` header
- Constant-time comparison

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

---

## Files Created

### Code
- `functions/src/types/index.ts` - Updated with payment types
- `functions/src/config/appwrite.ts` - Updated with new collections
- `functions/src/schemas/payment.schema.ts` - Payment validation schemas
- `functions/src/providers/payment-provider.interface.ts` - Provider interface
- `functions/src/providers/razorpay.provider.ts` - Razorpay implementation
- `functions/src/providers/stripe.provider.ts` - Stripe stub
- `functions/src/providers/cashfree.provider.ts` - Cashfree stub
- `functions/src/repositories/payment.repository.ts` - Payment repository
- `functions/src/repositories/payment-event.repository.ts` - Payment event repository
- `functions/src/repositories/webhook-log.repository.ts` - Webhook log repository
- `functions/src/services/payment.service.ts` - Payment service
- `functions/src/routes/payments.routes.ts` - Payment routes
- `functions/src/index.ts` - Updated with payment routes

### Documentation
- `PHASE5_COLLECTIONS.md` - Collection schemas and provider details
- `PHASE5_SUMMARY.md` - This file

---

## Testing Plan

### Test 1: Valid Webhook Processed Once

```
1. Send webhook with valid signature
2. Verify: Payment created, order updated
3. Send same webhook again
4. Verify: Returns 200 OK, no duplicate updates
```

### Test 2: Duplicate Webhook Returns OK

```
1. Process webhook (creates webhooks_log entry)
2. Send same webhook again
3. Verify: Returns 200 OK immediately
4. Verify: No duplicate payment events
```

### Test 3: Invalid Signature Rejected

```
1. Send webhook with invalid signature
2. Verify: Returns 400 Bad Request
3. Verify: payment_event logged with signatureValid=false
4. Verify: webhooks_log logged as failed
```

### Test 4: Payment Success Updates Order

```
1. Send payment.captured webhook
2. Verify: order.paymentStatus = "paid"
3. Verify: order.status transitions to "paid" (if allowed)
4. Verify: payment_intent.status = "succeeded"
```

### Test 5: Refund Updates Payment & Order

```
1. Initiate refund (staff only)
2. Verify: payment.status = "refunded"
3. Verify: order.paymentStatus = "refunded"
4. Verify: order.status = "refunded" (if full refund)
```

---

## Raw Body Handling

### Why Raw Body is Critical

**Signature verification requires raw body:**
- Providers sign the raw request body
- JSON parsing can modify body (whitespace, ordering)
- Modified body = invalid signature

### Appwrite Functions

**Access raw body:**
```typescript
const rawBody = req.payloadRaw || req.payload || '';
```

**Note:** Configure webhook endpoint to preserve raw body if Appwrite auto-parses JSON.

---

## Environment Variables

### Razorpay

```bash
RAZORPAY_KEY_ID=rzp_test_xxx
RAZORPAY_KEY_SECRET=xxx
RAZORPAY_WEBHOOK_SECRET=xxx
```

### Stripe (Future)

```bash
STRIPE_SECRET_KEY=sk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
```

### Cashfree (Future)

```bash
CASHFREE_APP_ID=xxx
CASHFREE_SECRET_KEY=xxx
CASHFREE_WEBHOOK_SECRET=xxx
```

---

## Next Steps

1. **Deploy to Appwrite:**
   - Create collections (`payments`, `payment_events`, `webhooks_log`)
   - Set up indexes
   - Configure permissions
   - Deploy Functions
   - Set environment variables

2. **Configure Webhooks:**
   - Set up Razorpay webhook URL
   - Configure webhook secret
   - Test webhook delivery

3. **Future Enhancements:**
   - Implement Stripe provider
   - Implement Cashfree provider
   - Add payment retry logic
   - Add payment analytics

---

## Conclusion

Phase 5 provides a **production-grade payment system** with:

✅ **Provider Abstraction:** Pluggable providers  
✅ **Signature Verification:** Mandatory webhook verification  
✅ **Idempotency:** Safe webhook retries  
✅ **Audit Trail:** Append-only payment events  
✅ **Order Integration:** Automatic status updates  

This foundation enables secure payment processing while maintaining tenant isolation and auditability.

