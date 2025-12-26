/**
 * Catalog Service - public storefront catalog operations
 * Returns read-only, sanitized product data
 * 
 * Security:
 * - Only returns active products
 * - Never exposes private fields (costPrice, internalNotes)
 * - Tenant isolation via slug resolution
 */

import { PublicProduct, PublicVariant } from '../types';
import { AppwriteTenantRepository } from '../repositories/tenant.repository';
import { AppwriteProductRepository } from '../repositories/product.repository';
import { AppwriteVariantRepository } from '../repositories/variant.repository';
import { NotFoundError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class CatalogService {
  private tenantRepo: AppwriteTenantRepository;
  private productRepo: AppwriteProductRepository;
  private variantRepo: AppwriteVariantRepository;
  private logger: Logger;

  constructor() {
    this.tenantRepo = new AppwriteTenantRepository();
    this.variantRepo = new AppwriteVariantRepository();
    this.productRepo = new AppwriteProductRepository();
    this.logger = new Logger();
  }

  /**
   * Get public catalog for a tenant (by slug)
   * 
   * Returns:
   * - Only active products
   * - No private fields (costPrice, internalNotes)
   * - Includes active variants
   */
  async getPublicCatalogByTenantSlug(tenantSlug: string): Promise<PublicProduct[]> {
    this.logger.info('Getting public catalog', { tenantSlug });

    // Resolve tenant from slug
    const tenant = await this.tenantRepo.getBySlug(tenantSlug);
    if (!tenant) {
      throw new NotFoundError(`Tenant with slug "${tenantSlug}" not found`);
    }

    // Only return active tenants
    if (tenant.status !== 'active') {
      throw new NotFoundError(`Tenant with slug "${tenantSlug}" not found`);
    }

    // Get active products only
    const products = await this.productRepo.listByTenant(tenant.tenantId, {
      status: 'active',
    });

    // Convert to public format (exclude private fields)
    const publicProducts: PublicProduct[] = await Promise.all(
      products.map(async (product) => {
        const publicProduct: PublicProduct = {
          $id: product.$id,
          title: product.title,
          description: product.description,
          slug: product.slug,
          basePrice: product.basePrice,
          currency: product.currency,
          hasVariants: product.hasVariants,
        };

        // Include active variants if product has variants
        if (product.hasVariants) {
          const variants = await this.variantRepo.getActiveByProductId(
            tenant.tenantId,
            product.$id
          );
          publicProduct.variants = variants.map((v) => this.mapToPublicVariant(v));
        }

        return publicProduct;
      })
    );

    return publicProducts;
  }

  /**
   * Get public product by slug
   * 
   * Returns:
   * - Only active products
   * - No private fields
   * - Includes active variants
   */
  async getPublicProductBySlug(
    tenantSlug: string,
    productSlug: string
  ): Promise<PublicProduct> {
    this.logger.info('Getting public product', { tenantSlug, productSlug });

    // Resolve tenant from slug
    const tenant = await this.tenantRepo.getBySlug(tenantSlug);
    if (!tenant) {
      throw new NotFoundError(`Tenant with slug "${tenantSlug}" not found`);
    }

    // Only return active tenants
    if (tenant.status !== 'active') {
      throw new NotFoundError(`Tenant with slug "${tenantSlug}" not found`);
    }

    // Get product by slug
    const product = await this.productRepo.getBySlug(tenant.tenantId, productSlug);
    if (!product) {
      throw new NotFoundError(`Product with slug "${productSlug}" not found`);
    }

    // Only return active products
    if (product.status !== 'active') {
      throw new NotFoundError(`Product with slug "${productSlug}" not found`);
    }

    // Convert to public format
    const publicProduct: PublicProduct = {
      $id: product.$id,
      title: product.title,
      description: product.description,
      slug: product.slug,
      basePrice: product.basePrice,
      currency: product.currency,
      hasVariants: product.hasVariants,
    };

    // Include active variants if product has variants
    if (product.hasVariants) {
      const variants = await this.variantRepo.getActiveByProductId(
        tenant.tenantId,
        product.$id
      );
      publicProduct.variants = variants.map((v) => this.mapToPublicVariant(v));
    }

    return publicProduct;
  }

  /**
   * Map variant to public variant (exclude private fields)
   */
  private mapToPublicVariant(variant: any): PublicVariant {
    return {
      $id: variant.$id,
      sku: variant.sku,
      price: variant.price,
      inventoryQty: variant.inventoryQty,
      attributes: variant.attributes,
      isActive: variant.isActive,
    };
  }
}

