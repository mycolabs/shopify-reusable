# Phase 5 Quick Reference

## Folder Structure Changes

```
functions/src/
├── providers/
│   ├── payment-provider.interface.ts  ✅ NEW
│   ├── razorpay.provider.ts           ✅ NEW
│   ├── stripe.provider.ts             ✅ NEW (stub)
│   └── cashfree.provider.ts           ✅ NEW (stub)
├── repositories/
│   ├── payment.repository.ts          ✅ NEW
│   ├── payment-event.repository.ts    ✅ NEW
│   └── webhook-log.repository.ts     ✅ NEW
├── services/
│   └── payment.service.ts             ✅ NEW
└── routes/
    └── payments.routes.ts             ✅ NEW
```

## Collections

1. **`payments`** - Provider transaction summary
2. **`payment_events`** - Append-only payment event log
3. **`webhooks_log`** - Idempotency gate for webhooks

## Key Endpoints

- `POST /payments/session` - Create payment session
- `POST /payments/webhook/:provider` - Handle webhook (raw body)
- `POST /payments/refund` - Initiate refund (staff only)

## Security Rules

1. ✅ Webhooks MUST verify signatures
2. ✅ Webhook handlers MUST be idempotent
3. ✅ Payment events are append-only
4. ✅ Never trust client-reported payment success
5. ✅ All updates tenant-scoped
6. ✅ Each webhook event stored with unique eventId/provider

## Webhook Processing Flow

1. **Verify signature** → If invalid, log and return 400
2. **Check idempotency** → If processed, return 200 OK
3. **Parse event** → Extract event details
4. **Find order** → By providerOrderId
5. **Update records** → Payment, order, payment_intent
6. **Log webhook** → Mark as processed

## Provider Abstraction

### Interface Methods

- `createPaymentSession()` - Create payment URL
- `verifyWebhookSignature()` - Verify webhook signature
- `parseWebhookEvent()` - Parse webhook payload
- `initiateRefund()` - Process refund

### Razorpay

- **Signature:** HMAC SHA256
- **Header:** `X-Razorpay-Signature`
- **Secret:** `RAZORPAY_WEBHOOK_SECRET`

### Stripe (TODO)

- **Signature:** HMAC SHA256
- **Header:** `Stripe-Signature`
- **Secret:** `STRIPE_WEBHOOK_SECRET`

### Cashfree (TODO)

- **Signature:** Provider-specific
- **Header:** `X-Cashfree-Signature`
- **Secret:** `CASHFREE_WEBHOOK_SECRET`

## Idempotency Strategy

- **Key:** `providerEventId` + `provider` + `tenantId`
- **Storage:** `webhooks_log` collection
- **Behavior:** Same event returns 200 OK without processing

## Raw Body Handling

**Critical:** Signature verification requires raw body

```typescript
const rawBody = req.payloadRaw || req.payload || '';
```

**Note:** Configure Appwrite to preserve raw body for webhook routes.

## Payment Status Mapping

| Payment Status | Order Payment Status | Order Status (if allowed) |
|----------------|---------------------|---------------------------|
| `created` | `pending` | - |
| `authorized` | `pending` | - |
| `captured` | `paid` | `paid` (from `pending_payment`) |
| `failed` | `failed` | - |
| `refunded` | `refunded` | `refunded` (if full refund) |

## Error Codes

- `VALIDATION_ERROR` (400) - Invalid signature or payload
- `NOT_FOUND` (404) - Order/payment not found
- `FORBIDDEN` (403) - Access denied (refund requires staff)

## Testing Checklist

- [ ] Valid webhook processed once
- [ ] Duplicate webhook returns OK
- [ ] Invalid signature rejected
- [ ] Payment success updates order
- [ ] Refund updates payment & order
- [ ] Customer cannot create session for others' orders
- [ ] Staff can initiate refunds

