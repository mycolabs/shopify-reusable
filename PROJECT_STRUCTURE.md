# Complete Project Folder Structure

## Root Directory

```
Shopify_Reusable/
├── ARCHITECTURE.md
├── COLLECTIONS.md
├── FOLDER_STRUCTURE.md
├── TENANT_ISOLATION_FLOW.md
├── TESTING.md
│
├── functions/
│   ├── package.json
│   ├── tsconfig.json
│   ├── README.md
│   └── src/
│       ├── index.ts
│       │
│       ├── config/
│       │   └── appwrite.ts
│       │
│       ├── context/
│       │   └── tenant-context.ts
│       │
│       ├── middleware/
│       │   ├── audit.ts
│       │   └── enforcement.ts
│       │
│       ├── migrations/
│       │   ├── migration-runner.ts
│       │   ├── 001-initial-schema.ts
│       │   └── index.ts
│       │
│       ├── processors/
│       │   ├── analytics-aggregation.processor.ts
│       │   ├── inventory-release.processor.ts
│       │   ├── payment-reconcile.processor.ts
│       │   ├── webhook-retry.processor.ts
│       │   └── index.ts
│       │
│       ├── providers/
│       │   ├── payment-provider.interface.ts
│       │   ├── razorpay.provider.ts
│       │   ├── stripe.provider.ts
│       │   └── cashfree.provider.ts
│       │
│       ├── repositories/
│       │   ├── appwrite-client.ts
│       │   ├── admin-action.repository.ts
│       │   ├── cart.repository.ts
│       │   ├── cart-item.repository.ts
│       │   ├── dead-letter.repository.ts
│       │   ├── event-stream.repository.ts
│       │   ├── feature-override.repository.ts
│       │   ├── inventory.repository.ts
│       │   ├── job.repository.ts
│       │   ├── membership.repository.ts
│       │   ├── migration.repository.ts
│       │   ├── order.repository.ts
│       │   ├── order-item.repository.ts
│       │   ├── order-event.repository.ts
│       │   ├── payment.repository.ts
│       │   ├── payment-event.repository.ts
│       │   ├── payment-intent.repository.ts
│       │   ├── plan.repository.ts
│       │   ├── platform-daily-metrics.repository.ts
│       │   ├── product.repository.ts
│       │   ├── rate-limit-bucket.repository.ts
│       │   ├── system-health.repository.ts
│       │   ├── tenant.repository.ts
│       │   ├── tenant-daily-metrics.repository.ts
│       │   ├── tenant-plan.repository.ts
│       │   ├── tenant-product-metrics.repository.ts
│       │   ├── usage-counter.repository.ts
│       │   ├── variant.repository.ts
│       │   └── webhook-log.repository.ts
│       │
│       ├── routes/
│       │   ├── admin.routes.ts
│       │   ├── analytics.routes.ts
│       │   ├── billing.routes.ts
│       │   ├── cart.routes.ts
│       │   ├── catalog.routes.ts
│       │   ├── ops.routes.ts
│       │   ├── orders.routes.ts
│       │   ├── payments.routes.ts
│       │   ├── products.routes.ts
│       │   └── tenants.routes.ts
│       │
│       ├── schemas/
│       │   ├── admin.schema.ts
│       │   ├── analytics.schema.ts
│       │   ├── cart.schema.ts
│       │   ├── job.schema.ts
│       │   ├── order.schema.ts
│       │   ├── payment.schema.ts
│       │   ├── product.schema.ts
│       │   └── tenant.schema.ts
│       │
│       ├── services/
│       │   ├── analytics-ingest.service.ts
│       │   ├── audit.service.ts
│       │   ├── auth.service.ts
│       │   ├── cart.service.ts
│       │   ├── cart-validation.service.ts
│       │   ├── catalog.service.ts
│       │   ├── checkout.service.ts
│       │   ├── feature-gate.service.ts
│       │   ├── inventory-protection.service.ts
│       │   ├── job.service.ts
│       │   ├── membership.service.ts
│       │   ├── order.service.ts
│       │   ├── order-event.service.ts
│       │   ├── payment.service.ts
│       │   ├── plan.service.ts
│       │   ├── platform-analytics.service.ts
│       │   ├── pricing.service.ts
│       │   ├── product.service.ts
│       │   ├── rate-limit.service.ts
│       │   ├── tenant.service.ts
│       │   ├── tenant-analytics.service.ts
│       │   ├── tenant-lifecycle.service.ts
│       │   ├── usage.service.ts
│       │   └── variant.service.ts
│       │
│       ├── types/
│       │   └── index.ts
│       │
│       └── utils/
│           ├── correlation.ts
│           ├── errors.ts
│           ├── exponential-backoff.ts
│           ├── logger.ts
│           ├── order-number.ts
│           ├── rate-limit.ts
│           ├── state-machine.ts
│           └── uuid.ts
│
└── Documentation Files (Root Level)
    ├── PHASE1_SUMMARY.md
    ├── PHASE2_COLLECTIONS.md
    ├── PHASE2_QUICK_REFERENCE.md
    ├── PHASE2_SUMMARY.md
    ├── PHASE3_COLLECTIONS.md
    ├── PHASE3_QUICK_REFERENCE.md
    ├── PHASE3_SUMMARY.md
    ├── PHASE4_COLLECTIONS.md
    ├── PHASE4_QUICK_REFERENCE.md
    ├── PHASE4_SUMMARY.md
    ├── PHASE5_COLLECTIONS.md
    ├── PHASE5_QUICK_REFERENCE.md
    ├── PHASE5_SUMMARY.md
    ├── PHASE6_COLLECTIONS.md
    ├── PHASE6_QUICK_REFERENCE.md
    ├── PHASE6_SUMMARY.md
    ├── PHASE6_TESTING.md
    ├── PHASE7_COLLECTIONS.md
    ├── PHASE7_QUICK_REFERENCE.md
    ├── PHASE7_SUMMARY.md
    ├── PHASE7_TESTING.md
    ├── PHASE8_ANALYTICS_FLOW.md
    ├── PHASE8_COLLECTIONS.md
    ├── PHASE8_QUICK_REFERENCE.md
    ├── PHASE8_SUMMARY.md
    ├── PHASE8_TESTING.md
    │
    └── Prompts/
        ├── Input/
        │   ├── Phase0.txt
        │   ├── Phase1.txt
        │   ├── Phase2.txt
        │   ├── Phase3.txt
        │   ├── Phase4.txt
        │   ├── Phase5.txt
        │   ├── Phase6.txt
        │   ├── Phase7.txt
        │   └── Phase8.txt
        │
        └── Output/
            ├── Phase0.txt
            ├── Phase1.txt
            ├── Phase2.txt
            ├── Phase3.txt
            ├── Phase4.txt
            ├── Phase5.txt
            ├── Phase6.txt
            ├── Phase7.txt
            └── Phase8.txt
```

## Detailed Breakdown

### 📁 functions/src/ (Main Source Code)

#### **config/** (1 file)
- `appwrite.ts` - Appwrite configuration and collection IDs

#### **context/** (1 file)
- `tenant-context.ts` - Tenant context resolution

#### **middleware/** (2 files)
- `audit.ts` - Audit logging middleware
- `enforcement.ts` - Enforcement helpers (tenant active, rate limit, plan limits, feature gates)

#### **migrations/** (3 files)
- `migration-runner.ts` - Migration execution framework
- `001-initial-schema.ts` - Example migration
- `index.ts` - Migration registry

#### **processors/** (5 files)
- `analytics-aggregation.processor.ts` - Analytics aggregation job processor
- `inventory-release.processor.ts` - Inventory release job processor
- `payment-reconcile.processor.ts` - Payment reconciliation processor
- `webhook-retry.processor.ts` - Webhook retry processor
- `index.ts` - Processor registry

#### **providers/** (4 files)
- `payment-provider.interface.ts` - Payment provider interface
- `razorpay.provider.ts` - Razorpay implementation
- `stripe.provider.ts` - Stripe stub (TODO)
- `cashfree.provider.ts` - Cashfree stub (TODO)

#### **repositories/** (30 files)
**Core:**
- `appwrite-client.ts` - Appwrite SDK client initialization

**Phase 1:**
- `tenant.repository.ts` - Tenant data access
- `membership.repository.ts` - Membership data access

**Phase 2:**
- `product.repository.ts` - Product data access
- `variant.repository.ts` - Variant data access
- `inventory.repository.ts` - Inventory log data access

**Phase 3:**
- `cart.repository.ts` - Cart data access
- `cart-item.repository.ts` - Cart item data access

**Phase 4:**
- `order.repository.ts` - Order data access
- `order-item.repository.ts` - Order item data access
- `order-event.repository.ts` - Order event data access
- `payment-intent.repository.ts` - Payment intent data access

**Phase 5:**
- `payment.repository.ts` - Payment data access
- `payment-event.repository.ts` - Payment event data access
- `webhook-log.repository.ts` - Webhook log data access

**Phase 6:**
- `plan.repository.ts` - Plan data access
- `tenant-plan.repository.ts` - Tenant plan data access
- `usage-counter.repository.ts` - Usage counter data access
- `feature-override.repository.ts` - Feature override data access
- `admin-action.repository.ts` - Admin action data access
- `rate-limit-bucket.repository.ts` - Rate limit bucket data access

**Phase 7:**
- `job.repository.ts` - Job data access
- `dead-letter.repository.ts` - Dead letter data access
- `migration.repository.ts` - Migration data access
- `system-health.repository.ts` - System health data access

**Phase 8:**
- `tenant-daily-metrics.repository.ts` - Tenant daily metrics data access
- `tenant-product-metrics.repository.ts` - Tenant product metrics data access
- `platform-daily-metrics.repository.ts` - Platform metrics data access
- `event-stream.repository.ts` - Event stream data access

#### **routes/** (10 files)
- `tenants.routes.ts` - Tenant management routes
- `products.routes.ts` - Product management routes
- `catalog.routes.ts` - Public catalog routes
- `cart.routes.ts` - Cart routes
- `orders.routes.ts` - Order routes
- `payments.routes.ts` - Payment routes
- `admin.routes.ts` - Platform admin routes
- `billing.routes.ts` - Tenant billing routes
- `ops.routes.ts` - Operations routes
- `analytics.routes.ts` - Analytics routes

#### **schemas/** (8 files)
- `tenant.schema.ts` - Tenant validation schemas
- `product.schema.ts` - Product validation schemas
- `cart.schema.ts` - Cart validation schemas
- `order.schema.ts` - Order validation schemas
- `payment.schema.ts` - Payment validation schemas
- `admin.schema.ts` - Admin validation schemas
- `job.schema.ts` - Job validation schemas
- `analytics.schema.ts` - Analytics validation schemas

#### **services/** (24 files)
**Phase 1:**
- `tenant.service.ts` - Tenant business logic
- `membership.service.ts` - Membership business logic
- `auth.service.ts` - Authentication and tenant context resolution

**Phase 2:**
- `product.service.ts` - Product business logic
- `variant.service.ts` - Variant business logic
- `catalog.service.ts` - Public catalog business logic

**Phase 3:**
- `cart.service.ts` - Cart business logic
- `cart-validation.service.ts` - Cart validation logic

**Phase 4:**
- `checkout.service.ts` - Checkout orchestration
- `order.service.ts` - Order business logic
- `pricing.service.ts` - Pricing calculations
- `inventory-protection.service.ts` - Inventory protection
- `order-event.service.ts` - Order event logging

**Phase 5:**
- `payment.service.ts` - Payment orchestration

**Phase 6:**
- `plan.service.ts` - Plan management
- `usage.service.ts` - Usage tracking
- `rate-limit.service.ts` - Rate limiting
- `tenant-lifecycle.service.ts` - Tenant lifecycle management
- `audit.service.ts` - Audit logging
- `feature-gate.service.ts` - Feature gate enforcement

**Phase 7:**
- `job.service.ts` - Background job management

**Phase 8:**
- `analytics-ingest.service.ts` - Analytics event ingestion
- `tenant-analytics.service.ts` - Tenant analytics
- `platform-analytics.service.ts` - Platform analytics

#### **types/** (1 file)
- `index.ts` - All TypeScript type definitions

#### **utils/** (8 files)
- `logger.ts` - Structured logging
- `errors.ts` - Custom error classes
- `uuid.ts` - UUID generation utilities
- `state-machine.ts` - Order state machine
- `order-number.ts` - Order number generation
- `rate-limit.ts` - Rate limit utilities
- `exponential-backoff.ts` - Exponential backoff calculation
- `correlation.ts` - Correlation ID utilities

### 📁 Documentation Files (Root Level)

#### **Architecture & Design:**
- `ARCHITECTURE.md` - Overall architecture specification
- `COLLECTIONS.md` - Phase 1 collection schemas
- `FOLDER_STRUCTURE.md` - Folder structure documentation
- `TENANT_ISOLATION_FLOW.md` - Tenant isolation flow explanation
- `TESTING.md` - Phase 1 testing notes

#### **Phase Documentation:**
- `PHASE1_SUMMARY.md` - Phase 1 implementation summary
- `PHASE2_COLLECTIONS.md` - Phase 2 collection schemas
- `PHASE2_QUICK_REFERENCE.md` - Phase 2 quick reference
- `PHASE2_SUMMARY.md` - Phase 2 implementation summary
- `PHASE3_COLLECTIONS.md` - Phase 3 collection schemas
- `PHASE3_QUICK_REFERENCE.md` - Phase 3 quick reference
- `PHASE3_SUMMARY.md` - Phase 3 implementation summary
- `PHASE4_COLLECTIONS.md` - Phase 4 collection schemas
- `PHASE4_QUICK_REFERENCE.md` - Phase 4 quick reference
- `PHASE4_SUMMARY.md` - Phase 4 implementation summary
- `PHASE5_COLLECTIONS.md` - Phase 5 collection schemas
- `PHASE5_QUICK_REFERENCE.md` - Phase 5 quick reference
- `PHASE5_SUMMARY.md` - Phase 5 implementation summary
- `PHASE6_COLLECTIONS.md` - Phase 6 collection schemas
- `PHASE6_QUICK_REFERENCE.md` - Phase 6 quick reference
- `PHASE6_SUMMARY.md` - Phase 6 implementation summary
- `PHASE6_TESTING.md` - Phase 6 testing guide
- `PHASE7_COLLECTIONS.md` - Phase 7 collection schemas
- `PHASE7_QUICK_REFERENCE.md` - Phase 7 quick reference
- `PHASE7_SUMMARY.md` - Phase 7 implementation summary
- `PHASE7_TESTING.md` - Phase 7 testing guide
- `PHASE8_ANALYTICS_FLOW.md` - Phase 8 analytics flow diagrams
- `PHASE8_COLLECTIONS.md` - Phase 8 collection schemas
- `PHASE8_QUICK_REFERENCE.md` - Phase 8 quick reference
- `PHASE8_SUMMARY.md` - Phase 8 implementation summary
- `PHASE8_TESTING.md` - Phase 8 testing guide

#### **Prompts Directory:**
- `Prompts/Input/` - Original phase prompts
- `Prompts/Output/` - Phase outputs (if any)

## File Count Summary

### Source Code Files
- **Repositories:** 30 files
- **Services:** 24 files
- **Routes:** 10 files
- **Schemas:** 8 files
- **Processors:** 5 files
- **Providers:** 4 files
- **Utils:** 8 files
- **Migrations:** 3 files
- **Middleware:** 2 files
- **Config:** 1 file
- **Context:** 1 file
- **Types:** 1 file
- **Main:** 1 file (index.ts)

**Total Source Files:** ~97 TypeScript files

### Documentation Files
- **Phase Documentation:** 25+ markdown files
- **Architecture Docs:** 5 markdown files
- **Prompts:** 18 text files

**Total Documentation:** ~48 files

## Collection Summary

### Total Collections: 25

**Phase 1 (2):**
- tenants
- memberships

**Phase 2 (3):**
- products
- product_variants
- inventory_log

**Phase 3 (2):**
- carts
- cart_items

**Phase 4 (4):**
- orders
- order_items
- order_events
- payment_intents

**Phase 5 (3):**
- payments
- payment_events
- webhooks_log

**Phase 6 (6):**
- plans
- tenant_plans
- usage_counters
- feature_overrides
- admin_actions
- rate_limit_buckets

**Phase 7 (4):**
- jobs
- dead_letter_events
- migrations
- system_health

**Phase 8 (4):**
- tenant_daily_metrics
- tenant_product_metrics
- platform_daily_metrics
- event_stream

## API Endpoints Summary

### Total Endpoints: ~50+

**Phase 1 (3):**
- POST /tenants
- POST /tenants/:tenantId/members
- GET /tenants/by-slug/:slug

**Phase 2 (7):**
- POST /products
- PATCH /products/:id
- POST /products/:id/variants
- PATCH /variants/:id
- POST /products/:id/archive
- GET /catalog/:tenantSlug
- GET /catalog/:tenantSlug/products/:productSlug

**Phase 3 (4):**
- POST /cart/items
- PATCH /cart/items/:id
- DELETE /cart/items/:id
- GET /cart

**Phase 4 (5):**
- POST /checkout
- GET /orders
- GET /orders/:id
- GET /admin/orders
- PATCH /admin/orders/:id/status

**Phase 5 (3):**
- POST /payments/session
- POST /payments/webhook/:provider
- POST /payments/refund

**Phase 6 (10):**
- GET /admin/tenants
- GET /admin/tenants/:id
- POST /admin/tenants/:id/suspend
- POST /admin/tenants/:id/reactivate
- POST /admin/tenants/:id/plan
- GET /admin/plans
- GET /admin/audit
- GET /billing/plan
- GET /billing/usage
- GET /billing/features

**Phase 7 (6):**
- GET /admin/system/health
- GET /admin/jobs
- POST /admin/jobs/:id/retry
- POST /admin/jobs/process
- GET /admin/dead-letter
- POST /admin/dead-letter/:id/replay

**Phase 8 (4):**
- GET /analytics/overview
- GET /analytics/products
- GET /admin/analytics/platform
- GET /admin/analytics/tenants

