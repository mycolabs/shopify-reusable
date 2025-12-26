/**
 * Catalog routes - Public storefront catalog (read-only)
 * These endpoints are public and do not require authentication
 */

import { AppwriteResponse, PublicProduct } from '../types';
import { CatalogService } from '../services/catalog.service';
import { ValidationError } from '../utils/errors';
import { Logger } from '../utils/logger';

const catalogService = new CatalogService();
const logger = new Logger();

/**
 * GET /catalog/:tenantSlug
 * Get public catalog for a tenant
 * 
 * Public endpoint - no authentication required
 * 
 * Returns:
 * - Only active products
 * - No private fields (costPrice, internalNotes)
 * - Includes active variants
 */
export async function getCatalog(req: any, res: any): Promise<void> {
  try {
    // Extract tenant slug from URL
    const tenantSlug = req.variables?.tenantSlug || req.path?.split('/').pop();
    if (!tenantSlug) {
      throw new ValidationError('Tenant slug is required');
    }

    // Get public catalog
    const products = await catalogService.getPublicCatalogByTenantSlug(tenantSlug);

    const response: AppwriteResponse<PublicProduct[]> = {
      success: true,
      data: products,
    };

    res.json(response, 200);
  } catch (error) {
    handleError(error, res, logger);
  }
}

/**
 * GET /catalog/:tenantSlug/products/:productSlug
 * Get public product by slug
 * 
 * Public endpoint - no authentication required
 * 
 * Returns:
 * - Only active products
 * - No private fields
 * - Includes active variants
 */
export async function getProductBySlug(req: any, res: any): Promise<void> {
  try {
    // Extract tenant slug and product slug from URL
    const pathParts = req.path?.split('/') || [];
    const tenantSlug = req.variables?.tenantSlug || pathParts[2];
    const productSlug = req.variables?.productSlug || pathParts[4];

    if (!tenantSlug) {
      throw new ValidationError('Tenant slug is required');
    }

    if (!productSlug) {
      throw new ValidationError('Product slug is required');
    }

    // Get public product
    const product = await catalogService.getPublicProductBySlug(tenantSlug, productSlug);

    const response: AppwriteResponse<PublicProduct> = {
      success: true,
      data: product,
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

