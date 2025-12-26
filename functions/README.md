# Multi-Tenant Backend Functions

Phase 1 implementation of a Shopify-like multi-tenant SaaS backend using Appwrite Functions.

## Folder Structure

```
functions/
├── src/
│   ├── context/           # Tenant context resolution
│   │   └── tenant-context.ts
│   ├── services/          # Business logic layer
│   │   ├── tenant.service.ts
│   │   ├── membership.service.ts
│   │   └── auth.service.ts
│   ├── repositories/     # Data access layer
│   │   ├── appwrite-client.ts
│   │   ├── tenant.repository.ts
│   │   └── membership.repository.ts
│   ├── routes/           # API route handlers
│   │   └── tenants.routes.ts
│   ├── schemas/          # Zod validation schemas
│   │   └── tenant.schema.ts
│   ├── types/            # TypeScript type definitions
│   │   └── index.ts
│   ├── utils/            # Utility functions
│   │   ├── logger.ts
│   │   ├── errors.ts
│   │   └── uuid.ts
│   ├── config/           # Configuration
│   │   └── appwrite.ts
│   └── index.ts          # Main entry point
├── package.json
├── tsconfig.json
└── README.md
```

## Setup

1. Install dependencies:
```bash
npm install
```

2. Build TypeScript:
```bash
npm run build
```

3. Deploy to Appwrite Functions

## Environment Variables

Set these in Appwrite Functions environment:

- `APPWRITE_ENDPOINT`: Appwrite endpoint (default: https://cloud.appwrite.io/v1)
- `APPWRITE_FUNCTION_PROJECT_ID`: Your Appwrite project ID
- `APPWRITE_API_KEY`: Appwrite API key (server-side)
- `PLATFORM_ADMIN_IDS`: Comma-separated list of platform admin user IDs

## API Endpoints

### POST /tenants
Create a new tenant.

**Headers:**
- `X-User-Id`: Appwrite user ID

**Body:**
```json
{
  "name": "My Store",
  "slug": "my-store",
  "ownerUserId": "uuid-of-owner"
}
```

### GET /tenants/by-slug/:slug
Get tenant by slug (public storefront access).

**Headers (optional):**
- `X-User-Id`: Appwrite user ID (if authenticated)

### POST /tenants/:tenantId/members
Add a member to a tenant.

**Headers:**
- `X-User-Id`: Appwrite user ID (must be owner)
- `X-Tenant-Id`: Tenant ID

**Body:**
```json
{
  "userId": "uuid-of-user-to-add",
  "role": "staff"
}
```

### GET /tenants/:tenantId/members
List all members of a tenant.

**Headers:**
- `X-User-Id`: Appwrite user ID (must be owner)
- `X-Tenant-Id`: Tenant ID

## Testing

See `TESTING.md` for example function calls and test scenarios.

