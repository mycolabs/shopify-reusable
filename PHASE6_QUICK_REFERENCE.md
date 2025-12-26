# Phase 6 Quick Reference

## Folder Structure Changes

```
functions/src/
├── middleware/
│   ├── enforcement.ts          ✅ NEW
│   └── audit.ts                ✅ NEW
├── repositories/
│   ├── plan.repository.ts      ✅ NEW
│   ├── tenant-plan.repository.ts ✅ NEW
│   ├── usage-counter.repository.ts ✅ NEW
│   ├── feature-override.repository.ts ✅ NEW
│   ├── admin-action.repository.ts ✅ NEW
│   └── rate-limit-bucket.repository.ts ✅ NEW
├── services/
│   ├── plan.service.ts         ✅ NEW
│   ├── usage.service.ts        ✅ NEW
│   ├── rate-limit.service.ts   ✅ NEW
│   ├── tenant-lifecycle.service.ts ✅ NEW
│   ├── audit.service.ts        ✅ NEW
│   └── feature-gate.service.ts ✅ NEW
└── routes/
    ├── admin.routes.ts         ✅ NEW
    └── billing.routes.ts        ✅ NEW
```

## Collections

1. **`plans`** - Plan definitions
2. **`tenant_plans`** - Tenant plan assignments
3. **`usage_counters`** - Daily usage counters
4. **`feature_overrides`** - Feature overrides per tenant
5. **`admin_actions`** - Append-only admin audit log
6. **`rate_limit_buckets`** - Rate limiting buckets

## Key Endpoints

### Platform Admin
- `GET /admin/tenants` - List tenants
- `GET /admin/tenants/:id` - Get tenant
- `POST /admin/tenants/:id/suspend` - Suspend tenant
- `POST /admin/tenants/:id/reactivate` - Reactivate tenant
- `POST /admin/tenants/:id/plan` - Set tenant plan
- `GET /admin/plans` - List plans
- `GET /admin/audit` - Get audit log

### Tenant Billing
- `GET /billing/plan` - Get tenant plan
- `GET /billing/usage` - Get usage
- `GET /billing/features` - Get features

## Enforcement Rules

1. ✅ Tenant active check before writes
2. ✅ Rate limiting per tenant/user/IP
3. ✅ Plan limit enforcement
4. ✅ Feature gate checks
5. ✅ Audit logging for critical actions

## Plan Limits

| Limit | Free | Starter | Growth | Pro |
|-------|------|---------|--------|-----|
| maxProducts | 10 | 100 | 500 | 1000 |
| maxOrdersPerDay | 10 | 100 | 1000 | 10000 |
| maxStaff | 1 | 5 | 20 | 100 |

## Rate Limits

| Plan | Requests/Minute |
|------|------------------|
| Free | 10 |
| Starter | 50 |
| Growth | 200 |
| Pro | 1000 |

## Feature Flags

- `enableCOD` - Cash on delivery
- `enableWhatsApp` - WhatsApp integration
- `enableDiscounts` - Discount codes
- `enableRefunds` - Refund processing
- `enableAnalytics` - Advanced analytics
- `enableCustomDomain` - Custom domain support

## Error Codes

- `TENANT_SUSPENDED` (403) - Tenant is suspended
- `TENANT_PLAN_SUSPENDED` (403) - Tenant plan is suspended
- `LIMIT_EXCEEDED` (400) - Plan limit exceeded
- `RATE_LIMIT_EXCEEDED` (429) - Rate limit exceeded
- `FEATURE_DISABLED` (403) - Feature not enabled

## Middleware Usage

### In Routes

```typescript
import { ensureTenantActive, rateLimit } from '../middleware/enforcement';
import { withAudit } from '../middleware/audit';

// Ensure tenant active
await ensureTenantActive(context.tenantId);

// Rate limit
await rateLimit(context, 'product.create', ip);

// Feature gate
const { featureGate } = await import('../middleware/enforcement');
await featureGate(context.tenantId, 'enableRefunds');

// Audit wrapper
await withAudit(req, context, {
  action: 'product.created',
  entityType: 'product',
  entityId: null,
  before: null,
  after: null,
}, async () => {
  return await productService.createProduct(input, context);
});
```

## Service Usage

### Plan Service

```typescript
const planService = new PlanService();

// Get tenant plan
const tenantPlan = await planService.getTenantPlan(tenantId);

// Get plan limits
const limits = await planService.getPlanLimits(tenantId);

// Enforce limit
await planService.enforceLimit(tenantId, 'maxProducts', currentCount, 1);

// Get effective features
const features = await planService.getEffectiveFeatures(tenantId);
```

### Usage Service

```typescript
const usageService = new UsageService();

// Increment counter
await usageService.incrementCounter(tenantId, 'ordersCreated', 1);

// Get current usage
const usage = await usageService.getCurrentUsage(tenantId);
```

### Rate Limit Service

```typescript
const rateLimitService = new RateLimitService();

// Check and increment
await rateLimitService.checkAndIncrement({
  tenantId: 'tenant-123',
  userId: 'user-123',
  routeKey: 'checkout',
});
```

### Feature Gate Service

```typescript
const featureGateService = new FeatureGateService();

// Require feature
await featureGateService.requireFeature(tenantId, 'enableRefunds');

// Check if enabled
const enabled = await featureGateService.isFeatureEnabled(tenantId, 'enableRefunds');
```

## Testing Checklist

- [ ] Tenant suspended: any write fails
- [ ] Plan maxProducts reached: product create fails
- [ ] Rate limit hit: returns 429
- [ ] Admin actions produce audit records
- [ ] Feature gate blocks operation when disabled
- [ ] Usage counters increment correctly
- [ ] Cross-tenant access still blocked

