/**
 * Product routes - API handlers for product operations (server-only)
 */

import { AppwriteResponse, Product, ProductVariant } from '../types';
import { ProductService } from '../services/product.service';
import { VariantService } from '../services/variant.service';
import { AuthService } from '../services/auth.service';
import {
  createProductSchema,
  updateProductSchema,
  createVariantSchema,
  updateVariantSchema,
  updateInventorySchema,
  productIdSchema,
  variantIdSchema,
} from '../schemas/product.schema';
import { ValidationError, UnauthorizedError } from '../utils/errors';
import { Logger } from '../utils/logger';
import { ensureTenantActive, rateLimit } from '../middleware/enforcement';
import { withAudit } from '../middleware/audit';

const productService = new ProductService();
const variantService = new VariantService();
const authService = new AuthService();
const logger = new Logger();

/**
 * POST /products
 * Create a new product
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 * 
 * Body:
 * {
 *   "title": "Product Name",
 *   "description": "Description",
 *   "slug": "product-slug",
 *   "basePrice": 29.99,
 *   "currency": "USD",
 *   "costPrice": 10.00,
 *   "internalNotes": "Internal notes",
 *   "status": "draft"
 * }
 */
export async function createProduct(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Enforcement: Ensure tenant active, rate limit, audit
    await ensureTenantActive(context.tenantId);
    await rateLimit(context, 'product.create', req.headers['x-forwarded-for'] || req.headers['x-real-ip']);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = createProductSchema.parse(body);

    // Create product with audit
    const product = await withAudit(req, context, {
      action: 'product.created',
      entityType: 'product',
      entityId: null,
      before: null,
      after: null,
      meta: { slug: validated.slug },
    }, async () => {
      return await productService.createProduct(validated, context);
    });

    const response: AppwriteResponse<Product> = {
      success: true,
      data: product,
    };

    res.json(response, 201);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * PATCH /products/:id
 * Update a product
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 * 
 * Body: (all fields optional)
 * {
 *   "title": "Updated Name",
 *   "status": "active"
 * }
 */
export async function updateProduct(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract product ID from URL
    const productId = req.variables?.id || req.path?.split('/').pop();
    if (!productId) {
      throw new ValidationError('Product ID is required');
    }

    // Validate product ID format
    productIdSchema.parse(productId);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = updateProductSchema.parse(body);

    // Update product
    const product = await productService.updateProduct(productId, validated, context);

    const response: AppwriteResponse<Product> = {
      success: true,
      data: product,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /products/:id/archive
 * Archive a product (soft delete)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 */
export async function archiveProduct(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract product ID from URL
    const productId = req.variables?.id || req.path?.split('/')[2];
    if (!productId) {
      throw new ValidationError('Product ID is required');
    }

    // Validate product ID format
    productIdSchema.parse(productId);

    // Archive product
    const product = await productService.archiveProduct(productId, context);

    const response: AppwriteResponse<Product> = {
      success: true,
      data: product,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /products
 * List products (admin)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 * 
 * Query params:
 * - status: draft | active | archived (optional)
 * - limit: number (optional)
 * - offset: number (optional)
 */
export async function listProducts(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Parse query params
    const status = req.variables?.status;
    const limit = req.variables?.limit ? parseInt(req.variables.limit) : undefined;
    const offset = req.variables?.offset ? parseInt(req.variables.offset) : undefined;

    // List products
    const products = await productService.listProducts(context, {
      status,
      limit,
      offset,
    });

    const response: AppwriteResponse<Product[]> = {
      success: true,
      data: products,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /products/:id
 * Get product by ID (admin)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 */
export async function getProduct(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract product ID from URL
    const productId = req.variables?.id || req.path?.split('/').pop();
    if (!productId) {
      throw new ValidationError('Product ID is required');
    }

    // Validate product ID format
    productIdSchema.parse(productId);

    // Get product
    const product = await productService.getProductById(productId, context);

    const response: AppwriteResponse<Product> = {
      success: true,
      data: product,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /products/:id/variants
 * Create a variant for a product
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 * 
 * Body:
 * {
 *   "sku": "SKU-001",
 *   "price": 29.99,
 *   "inventoryQty": 100,
 *   "attributes": {
 *     "size": "M",
 *     "color": "Blue"
 *   }
 * }
 */
export async function createVariant(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract product ID from URL
    const productId = req.variables?.id || req.path?.split('/')[2];
    if (!productId) {
      throw new ValidationError('Product ID is required');
    }

    // Validate product ID format
    productIdSchema.parse(productId);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = createVariantSchema.parse({
      ...body,
      productId,
    });

    // Create variant
    const variant = await variantService.createVariant(validated, context);

    const response: AppwriteResponse<ProductVariant> = {
      success: true,
      data: variant,
    };

    res.json(response, 201);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * PATCH /variants/:id
 * Update a variant
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 * 
 * Body: (all fields optional)
 * {
 *   "price": 34.99,
 *   "inventoryQty": 150
 * }
 */
export async function updateVariant(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract variant ID from URL
    const variantId = req.variables?.id || req.path?.split('/').pop();
    if (!variantId) {
      throw new ValidationError('Variant ID is required');
    }

    // Validate variant ID format
    variantIdSchema.parse(variantId);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = updateVariantSchema.parse(body);

    // Update variant
    const variant = await variantService.updateVariant(variantId, validated, context);

    const response: AppwriteResponse<ProductVariant> = {
      success: true,
      data: variant,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * POST /variants/:id/inventory
 * Update variant inventory
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 * 
 * Body:
 * {
 *   "delta": 10,
 *   "reason": "restock"
 * }
 */
export async function updateInventory(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract variant ID from URL
    const variantId = req.variables?.id || req.path?.split('/')[2];
    if (!variantId) {
      throw new ValidationError('Variant ID is required');
    }

    // Validate variant ID format
    variantIdSchema.parse(variantId);

    // Parse and validate request body
    const body = JSON.parse(req.payload || '{}');
    const validated = updateInventorySchema.parse(body);

    // Update inventory
    const variant = await variantService.updateInventory(
      variantId,
      validated.delta,
      validated.reason,
      context
    );

    const response: AppwriteResponse<ProductVariant> = {
      success: true,
      data: variant,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /products/:id/variants
 * Get variants for a product (admin)
 * 
 * Headers:
 * - X-User-Id: Appwrite user ID
 * - X-Tenant-Id: Tenant ID
 */
export async function getVariants(req: any, res: any): Promise<void> {
  try {
    // Resolve tenant context
    const context = await authService.resolveTenantContext(req);

    // Extract product ID from URL
    const productId = req.variables?.id || req.path?.split('/')[2];
    if (!productId) {
      throw new ValidationError('Product ID is required');
    }

    // Validate product ID format
    productIdSchema.parse(productId);

    // Get variants
    const variants = await variantService.getVariantsByProductId(productId, context);

    const response: AppwriteResponse<ProductVariant[]> = {
      success: true,
      data: variants,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * Error handler
 */
function handleError(error: unknown, res: any, logger: Logger): void {
  if (error instanceof ValidationError) {
    logger.warn('Validation error', { error: error.message, details: error.details });
    res.json(
      {
        success: false,
        error: error.message,
        code: error.code,
        details: error.details,
      },
      error.statusCode
    );
    return;
  }

  if (error instanceof UnauthorizedError) {
    logger.warn('Unauthorized access', { error: error.message });
    res.json(
      {
        success: false,
        error: error.message,
        code: error.code,
      },
      error.statusCode
    );
    return;
  }

  if (error instanceof Error) {
    logger.error('Unhandled error', error);
    res.json(
      {
        success: false,
        error: error.message || 'Internal server error',
        code: 'INTERNAL_ERROR',
      },
      500
    );
    return;
  }

  logger.error('Unknown error', new Error('Unknown error occurred'));
  res.json(
    {
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    },
    500
  );
}

