# Platform Admin API Boundary Contract

## Purpose
This document defines the strict contract between the Platform Admin UI
and the backend APIs. The backend is considered COMPLETE (Phase 0–8).
The UI must consume these APIs as-is.

No backend structural changes are allowed without an RFC.

---

## Access Rules (Non-Negotiable)

- Platform Admin UI may ONLY call Platform-level APIs
- Tenant ID is NEVER supplied manually by the UI
- Tenant isolation is enforced server-side
- All actions are audit-logged
- RBAC is enforced at middleware level

---

## Platform Admin Screens → Backend API Mapping

### 1. Platform Dashboard

**Screen**
- Admin Overview Dashboard

**Backend Route File**
- `functions/src/routes/admin.routes.ts`

**Key Endpoints**
- `GET /admin/overview`
- `GET /admin/system-health`

**Permissions**
- PLATFORM_ADMIN

**Notes**
- Aggregated, cross-tenant data only
- No tenant-scoped mutations allowed

---

### 2. Tenant Management

**Screen**
- Tenant List
- Tenant Detail
- Suspend / Activate Tenant

**Backend Route File**
- `functions/src/routes/tenants.routes.ts`

**Key Endpoints**
- `GET /tenants`
- `GET /tenants/:tenantId`
- `PATCH /tenants/:tenantId/status`

**Permissions**
- PLATFORM_ADMIN

**Notes**
- Tenant lifecycle control
- All mutations must be audit logged

---

### 3. Plans & Billing (Platform Level)

**Screen**
- Plans
- Pricing Rules
- Subscription Overview

**Backend Route File**
- `functions/src/routes/billing.routes.ts`

**Key Endpoints**
- `GET /plans`
- `POST /plans`
- `PATCH /plans/:planId`
- `GET /subscriptions`

**Permissions**
- PLATFORM_ADMIN

**Notes**
- Plan changes do NOT auto-apply to active subscriptions
- Billing provider logic is backend-only

---

### 4. Platform Analytics & Metrics

**Screen**
- Platform Metrics Dashboard

**Backend Route File**
- `functions/src/routes/analytics.routes.ts`

**Key Endpoints**
- `GET /analytics/platform`
- `GET /analytics/tenants`

**Permissions**
- PLATFORM_ADMIN

**Notes**
- Read-only analytics
- Time-window filtering supported

---

### 5. Payments Monitoring

**Screen**
- Payment Activity
- Failed / Pending Payments

**Backend Route File**
- `functions/src/routes/payments.routes.ts`

**Key Endpoints**
- `GET /payments`
- `GET /payments/:paymentId`

**Permissions**
- PLATFORM_ADMIN

**Notes**
- Read-only monitoring
- Refunds handled via controlled backend flows

---

### 6. Operations & System Health

**Screen**
- System Health
- Jobs & Queues
- Rate Limits

**Backend Route File**
- `functions/src/routes/ops.routes.ts`

**Key Endpoints**
- `GET /ops/health`
- `GET /ops/jobs`
- `GET /ops/rate-limits`

**Permissions**
- PLATFORM_ADMIN

**Notes**
- Observability only
- No direct job mutation from UI

---

## Explicit Non-Goals

- Platform Admin UI must NOT:
  - Call tenant-scoped business APIs
  - Bypass RBAC
  - Perform direct database access
  - Trigger backend structural changes

---

## Change Policy

Any change to this contract requires:
1. RFC document
2. Backend approval
3. Versioned update to this file

---

## Status

- Backend: Phase 0–8 COMPLETE
- UI: To be implemented
- Contract: ACTIVE

