# Phase 6 Testing Guide

## Test Checklist with Example Payloads

### Test 1: Tenant Suspended - Write Operations Fail

**Setup:**
1. Create tenant and product
2. Suspend tenant via admin API

**Test:**
```bash
POST /products
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-123

Body:
{
  "title": "Test Product",
  "slug": "test-product",
  "basePrice": 10.00,
  "currency": "USD"
}
```

**Expected Response (403):**
```json
{
  "success": false,
  "error": "Tenant is suspended. Active status required for this operation.",
  "code": "TENANT_SUSPENDED"
}
```

**Verification:**
- ✅ Product creation fails
- ✅ Checkout fails
- ✅ Payment session creation fails
- ✅ All write operations fail

---

### Test 2: Plan Limit Exceeded - maxProducts

**Setup:**
1. Set tenant to free plan (maxProducts: 10)
2. Create 10 active products

**Test:**
```bash
POST /products
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-123

Body:
{
  "title": "Product 11",
  "slug": "product-11",
  "basePrice": 10.00,
  "currency": "USD",
  "status": "active"
}
```

**Expected Response (400):**
```json
{
  "success": false,
  "error": "Plan limit exceeded: maxProducts. Current: 10, Limit: 10, Attempted: +1",
  "code": "VALIDATION_ERROR"
}
```

**Verification:**
- ✅ Limit enforced before product creation
- ✅ Usage counter tracks active products
- ✅ Draft products don't count toward limit

---

### Test 3: Plan Limit Exceeded - maxOrdersPerDay

**Setup:**
1. Set tenant to free plan (maxOrdersPerDay: 10)
2. Create 10 orders today

**Test:**
```bash
POST /checkout
Headers:
  X-User-Id: user-123
  X-Tenant-Id: tenant-123

Body:
{
  "cartId": "cart-123",
  "idempotencyKey": "key-11",
  "shippingAddress": {...},
  "billingAddress": {...}
}
```

**Expected Response (400):**
```json
{
  "success": false,
  "error": "Plan limit exceeded: maxOrdersPerDay. Current: 10, Limit: 10, Attempted: +1",
  "code": "VALIDATION_ERROR"
}
```

**Verification:**
- ✅ Limit enforced before order creation
- ✅ Usage counter increments per day
- ✅ Next day resets counter

---

### Test 4: Rate Limit Hit

**Setup:**
1. Set tenant to free plan (10 requests/minute)

**Test:**
```bash
# Make 11 requests rapidly
for i in {1..11}; do
  POST /checkout
  Headers: X-User-Id: user-123, X-Tenant-Id: tenant-123
done
```

**Expected Response (429) on 11th request:**
```json
{
  "success": false,
  "error": "Rate limit exceeded. Limit: 10 requests per 60 seconds. Retry after: 2024-01-01T10:01:00.000Z",
  "code": "RATE_LIMIT_EXCEEDED"
}
```

**Verification:**
- ✅ First 10 requests succeed
- ✅ 11th request returns 429
- ✅ Retry-After header included
- ✅ Rate limit resets after window

---

### Test 5: Admin Actions Produce Audit Records

**Setup:**
1. Platform admin user

**Test:**
```bash
POST /admin/tenants/tenant-123/suspend
Headers:
  X-User-Id: platform-admin-1

Body:
{
  "reason": "Payment overdue"
}
```

**Verify Audit Log:**
```bash
GET /admin/audit?tenantId=tenant-123
Headers:
  X-User-Id: platform-admin-1
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "$id": "action-123",
      "actorId": "platform-admin-1",
      "actionType": "suspend_tenant",
      "tenantId": "tenant-123",
      "meta": {
        "reason": "Payment overdue",
        "correlationId": "corr-123",
        "requestId": "req-123"
      },
      "createdAt": "2024-01-01T10:00:00.000Z"
    }
  ]
}
```

**Verification:**
- ✅ Admin action recorded
- ✅ Actor ID tracked
- ✅ Tenant ID tracked
- ✅ Metadata includes reason
- ✅ Timestamp recorded

---

### Test 6: Feature Gate Blocks Operation

**Setup:**
1. Set tenant plan with `enableRefunds: false`
2. Create paid order

**Test:**
```bash
POST /payments/refund
Headers:
  X-User-Id: user-staff-1
  X-Tenant-Id: tenant-123

Body:
{
  "orderId": "order-123",
  "amount": 10.00
}
```

**Expected Response (403):**
```json
{
  "success": false,
  "error": "Feature enableRefunds is not enabled for your plan. Please upgrade to enable this feature.",
  "code": "FEATURE_DISABLED"
}
```

**Verification:**
- ✅ Feature gate blocks refund
- ✅ Error message suggests upgrade
- ✅ Staff can see feature is disabled

---

### Test 7: Usage Counters Increment Correctly

**Setup:**
1. Tenant with free plan

**Test:**
```bash
# Create order
POST /checkout
...

# Check usage
GET /billing/usage
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-123
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": {
    "usage": {
      "ordersCreated": 1,
      "productsActive": 5,
      "storageUsedMB": 0
    },
    "limits": {
      "maxProducts": 10,
      "maxOrdersPerDay": 10
    }
  }
}
```

**Verification:**
- ✅ ordersCreated increments on checkout
- ✅ productsActive tracks active products
- ✅ Counters reset daily (dateKey)

---

### Test 8: Cross-Tenant Access Still Blocked

**Setup:**
1. User from tenant-1
2. Try to access tenant-2 data

**Test:**
```bash
GET /admin/tenants/tenant-2
Headers:
  X-User-Id: user-owner-1  # From tenant-1
```

**Expected Response (403):**
```json
{
  "success": false,
  "error": "Only platform admins can view tenant details",
  "code": "FORBIDDEN"
}
```

**Verification:**
- ✅ Non-admin cannot access other tenants
- ✅ Tenant isolation maintained
- ✅ Platform admin can access all tenants

---

### Test 9: Rate Limit Per Scope

**Test A: Tenant Rate Limit**
```bash
# Tenant-1 makes 11 requests
POST /checkout (11 times)
Headers: X-Tenant-Id: tenant-1
→ 11th request fails (429)

# Tenant-2 makes requests (different bucket)
POST /checkout
Headers: X-Tenant-Id: tenant-2
→ Succeeds (separate rate limit)
```

**Test B: User Rate Limit**
```bash
# User-1 makes 11 requests
POST /checkout (11 times)
Headers: X-User-Id: user-1, X-Tenant-Id: tenant-1
→ 11th request fails (429)

# User-2 makes requests (different bucket)
POST /checkout
Headers: X-User-Id: user-2, X-Tenant-Id: tenant-1
→ Succeeds (separate rate limit)
```

**Test C: IP Rate Limit (Webhook)**
```bash
# IP 1.2.3.4 sends 101 webhooks
POST /payments/webhook/razorpay (101 times)
Headers: X-Tenant-Id: tenant-1
→ 101st webhook fails (429)

# IP 5.6.7.8 sends webhook (different bucket)
POST /payments/webhook/razorpay
Headers: X-Tenant-Id: tenant-1
→ Succeeds (separate rate limit)
```

---

### Test 10: Plan Upgrade/Downgrade

**Setup:**
1. Tenant on free plan (maxProducts: 10)
2. Has 10 active products

**Test:**
```bash
# Upgrade to pro plan
POST /admin/tenants/tenant-123/plan
Headers:
  X-User-Id: platform-admin-1

Body:
{
  "planCode": "pro",
  "reason": "Customer upgrade"
}
```

**Verify:**
```bash
GET /billing/plan
Headers:
  X-User-Id: user-owner-1
  X-Tenant-Id: tenant-123
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": {
    "tenantPlan": {
      "planCode": "pro",
      "status": "active"
    },
    "plan": {
      "code": "pro",
      "limits": {
        "maxProducts": 1000
      }
    }
  }
}
```

**Verification:**
- ✅ Plan updated
- ✅ Limits updated
- ✅ Can now create more products
- ✅ Audit log records plan change

---

## Integration Test Flow

### Complete Flow: Tenant Creation → Plan Assignment → Usage → Limit Enforcement

1. **Create Tenant:**
   ```
   POST /tenants
   → Creates tenant with default free plan
   ```

2. **Check Plan:**
   ```
   GET /billing/plan
   → Returns free plan with limits
   ```

3. **Create Products (within limit):**
   ```
   POST /products (10 times)
   → All succeed (within maxProducts: 10)
   ```

4. **Try to Exceed Limit:**
   ```
   POST /products (11th time)
   → Fails with LIMIT_EXCEEDED
   ```

5. **Upgrade Plan:**
   ```
   POST /admin/tenants/:id/plan
   Body: { "planCode": "pro" }
   → Plan upgraded
   ```

6. **Create More Products:**
   ```
   POST /products (more times)
   → Succeeds (new limit: 1000)
   ```

7. **Check Usage:**
   ```
   GET /billing/usage
   → Shows current usage vs limits
   ```

---

## Edge Cases

### Edge Case 1: Tenant Reactivated

**Scenario:** Tenant suspended, then reactivated.

**Test:**
```
1. Suspend tenant
2. Try to create product → Fails (TENANT_SUSPENDED)
3. Reactivate tenant
4. Try to create product → Succeeds
```

### Edge Case 2: Plan Limit Reset Daily

**Scenario:** Tenant hits maxOrdersPerDay limit, next day should reset.

**Test:**
```
1. Create 10 orders (maxOrdersPerDay: 10)
2. Try 11th order → Fails
3. Wait for next day (or manually update dateKey)
4. Try order → Succeeds (counter reset)
```

### Edge Case 3: Feature Override

**Scenario:** Plan has feature disabled, but override enables it.

**Test:**
```
1. Set plan with enableRefunds: false
2. Try refund → Fails (FEATURE_DISABLED)
3. Set feature override: { enableRefunds: true }
4. Try refund → Succeeds (override takes effect)
```

### Edge Case 4: Rate Limit Window Reset

**Scenario:** Rate limit window expires, should reset counter.

**Test:**
```
1. Make 10 requests (limit: 10/min)
2. 11th request → Fails (429)
3. Wait 60 seconds
4. Make request → Succeeds (window reset)
```

---

## Performance Considerations

- **Rate Limit Buckets:** Cleanup old buckets (cron job)
- **Usage Counters:** Archive old counters (keep last 90 days)
- **Audit Logs:** Archive old logs (keep last 1 year)
- **Indexes:** Ensure indexes on tenantId, dateKey, windowKey

---

## Security Test Checklist

- [ ] Tenant suspended: any write fails
- [ ] Plan maxProducts reached: product create fails
- [ ] Plan maxOrdersPerDay reached: checkout fails
- [ ] Rate limit hit: returns 429 with retry-after
- [ ] Admin actions produce audit records
- [ ] Feature gate blocks COD/refund when disabled
- [ ] Usage counters increment correctly per day
- [ ] Cross-tenant access still impossible
- [ ] Platform admin can access all tenants
- [ ] Non-admin cannot access admin endpoints

