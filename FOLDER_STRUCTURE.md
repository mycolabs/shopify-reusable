# Folder Structure

Complete folder structure for Phase 1 implementation.

```
Shopify_Reusable/
│
├── ARCHITECTURE.md                 # High-level architecture specification
├── COLLECTIONS.md                  # Appwrite collection schemas and security
├── TESTING.md                      # Testing guide with examples
├── TENANT_ISOLATION_FLOW.md        # Detailed tenant isolation explanation
├── FOLDER_STRUCTURE.md             # This file
│
└── functions/                      # Appwrite Functions codebase
    │
    ├── package.json                # Node.js dependencies
    ├── tsconfig.json                # TypeScript configuration
    ├── .gitignore                  # Git ignore rules
    ├── README.md                   # Functions README
    │
    └── src/                        # Source code
        │
        ├── index.ts                # Main entry point (Function handler)
        │
        ├── types/                  # TypeScript type definitions
        │   └── index.ts           # Core types (Tenant, Membership, TenantContext, etc.)
        │
        ├── config/                 # Configuration
        │   └── appwrite.ts        # Appwrite client configuration
        │
        ├── utils/                  # Utility functions
        │   ├── logger.ts          # Structured logging
        │   ├── errors.ts          # Custom error classes
        │   └── uuid.ts            # UUID generation
        │
        ├── schemas/                # Zod validation schemas
        │   └── tenant.schema.ts   # Tenant-related validation schemas
        │
        ├── repositories/           # Data access layer
        │   ├── appwrite-client.ts # Appwrite client singleton
        │   ├── tenant.repository.ts      # Tenant data access
        │   └── membership.repository.ts   # Membership data access
        │
        ├── context/                # Tenant context resolution
        │   └── tenant-context.ts  # Tenant context resolver
        │
        ├── services/               # Business logic layer
        │   ├── tenant.service.ts  # Tenant business logic
        │   ├── membership.service.ts    # Membership business logic
        │   └── auth.service.ts    # Authentication & context resolution
        │
        └── routes/                 # API route handlers
            └── tenants.routes.ts  # Tenant-related endpoints
```

## Layer Responsibilities

### 1. Routes (`src/routes/`)
- **Purpose:** HTTP request/response handling
- **Responsibilities:**
  - Parse request headers, body, URL params
  - Call services
  - Format responses
  - Handle errors

### 2. Services (`src/services/`)
- **Purpose:** Business logic and validation
- **Responsibilities:**
  - Enforce business rules
  - Validate tenant context
  - Check permissions
  - Coordinate repository calls

### 3. Repositories (`src/repositories/`)
- **Purpose:** Data access abstraction
- **Responsibilities:**
  - Query Appwrite databases
  - Always filter by tenantId
  - Map Appwrite documents to domain entities
  - Never expose Appwrite SDK outside repository layer

### 4. Context (`src/context/`)
- **Purpose:** Tenant context resolution
- **Responsibilities:**
  - Resolve tenantId from request
  - Validate user memberships
  - Build TenantContext object
  - Handle platform admin access

### 5. Schemas (`src/schemas/`)
- **Purpose:** Input validation
- **Responsibilities:**
  - Define Zod schemas for validation
  - Validate request payloads
  - Provide type-safe validation

### 6. Utils (`src/utils/`)
- **Purpose:** Shared utilities
- **Responsibilities:**
  - Structured logging
  - Custom error classes
  - UUID generation
  - Helper functions

### 7. Types (`src/types/`)
- **Purpose:** TypeScript type definitions
- **Responsibilities:**
  - Define domain entities
  - Define request/response types
  - Type safety across layers

### 8. Config (`src/config/`)
- **Purpose:** Configuration management
- **Responsibilities:**
  - Appwrite client configuration
  - Environment variable access
  - Collection IDs
  - Platform admin IDs

## Data Flow

```
Request → Routes → Services → Repositories → Appwrite Database
                ↓
            Context Resolution
                ↓
            Tenant Context
```

## Key Files

### Entry Point
- **`src/index.ts`**: Main Function handler, routes requests to appropriate handlers

### Core Security
- **`src/context/tenant-context.ts`**: Tenant context resolution (security boundary)
- **`src/services/auth.service.ts`**: Authentication and context resolution

### Core Domains
- **`src/services/tenant.service.ts`**: Tenant operations
- **`src/services/membership.service.ts`**: Membership operations

### Data Access
- **`src/repositories/tenant.repository.ts`**: Tenant data access
- **`src/repositories/membership.repository.ts`**: Membership data access

## Build Output

After running `npm run build`, compiled JavaScript will be in:

```
functions/
└── dist/                    # Compiled JavaScript (not in repo)
    └── src/
        └── (mirrors src/ structure)
```

## Deployment

1. Build: `npm run build`
2. Deploy `dist/` folder to Appwrite Functions
3. Set environment variables in Appwrite console
4. Configure Function routes in Appwrite

