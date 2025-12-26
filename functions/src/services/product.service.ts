/**
 * Product Service - business logic for product operations
 * Enforces business rules and tenant isolation
 */

import { Product, CreateProductInput, UpdateProductInput, ProductStatus } from '../types';
import { AppwriteProductRepository } from '../repositories/product.repository';
import { AppwriteVariantRepository } from '../repositories/variant.repository';
import { AppwriteInventoryRepository } from '../repositories/inventory.repository';
import { UsageService } from './usage.service';
import { TenantContext } from '../types';
import { ConflictError, ForbiddenError, ValidationError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class ProductService {
  private productRepo: AppwriteProductRepository;
  private variantRepo: AppwriteVariantRepository;
  private inventoryRepo: AppwriteInventoryRepository;
  private usageService: UsageService;
  private logger: Logger;

  constructor() {
    this.productRepo = new AppwriteProductRepository();
    this.variantRepo = new AppwriteVariantRepository();
    this.inventoryRepo = new AppwriteInventoryRepository();
    this.usageService = new UsageService();
    this.logger = new Logger();
  }

  /**
   * Create a new product
   * 
   * Business rules:
   * - Slug must be unique within tenant
   * - Only owner/staff can create products
   * - Default status is 'draft'
   */
  async createProduct(input: CreateProductInput, context: TenantContext): Promise<Product> {
    this.logger.info('Creating product', {
      tenantId: context.tenantId,
      userId: context.userId,
      slug: input.slug,
    });

    // Validate role (owner/staff can create)
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can create products');
    }

    // Check if slug is available
    const slugAvailable = await this.productRepo.isSlugAvailable(context.tenantId, input.slug);
    if (!slugAvailable) {
      throw new ConflictError(`Product slug "${input.slug}" is already taken`);
    }

    // Enforce plan limit: maxProductsActive
    // Get current active products count
    const activeProducts = await this.productRepo.listByTenant(context.tenantId, {
      status: 'active',
    });
    const currentActiveCount = activeProducts.length;
    
    // If creating active product, check limit
    if (input.status === 'active' || !input.status) {
      // Import enforcement helper
      const { enforcePlanLimit } = await import('../middleware/enforcement');
      await enforcePlanLimit(context.tenantId, 'maxProducts', currentActiveCount, 1);
    }

    // Create product
    const product = await this.productRepo.create({
      tenantId: context.tenantId,
      title: input.title,
      description: input.description || '',
      slug: input.slug,
      basePrice: input.basePrice,
      currency: input.currency,
      costPrice: input.costPrice,
      internalNotes: input.internalNotes,
      status: input.status || 'draft',
    });

    // Update usage counter if product is active
    if (product.status === 'active') {
      await this.usageService.incrementCounter(context.tenantId, 'productsActive', 1);
    }

    this.logger.info('Product created successfully', {
      tenantId: context.tenantId,
      productId: product.$id,
      userId: context.userId,
    });

    return product;
  }

  /**
   * Update product
   * 
   * Business rules:
   * - Only owner/staff can update
   * - Slug must be unique (if changed)
   * - Status transitions are validated
   */
  async updateProduct(
    productId: string,
    input: UpdateProductInput,
    context: TenantContext
  ): Promise<Product> {
    this.logger.info('Updating product', {
      tenantId: context.tenantId,
      productId,
      userId: context.userId,
    });

    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can update products');
    }

    // Get existing product
    const existing = await this.productRepo.getById(context.tenantId, productId);
    if (!existing) {
      throw new ForbiddenError('Product not found or access denied');
    }

    // Validate slug if changed
    if (input.slug && input.slug !== existing.slug) {
      const slugAvailable = await this.productRepo.isSlugAvailable(
        context.tenantId,
        input.slug,
        productId
      );
      if (!slugAvailable) {
        throw new ConflictError(`Product slug "${input.slug}" is already taken`);
      }
    }

    // Validate status transition
    if (input.status && input.status !== existing.status) {
      this.validateStatusTransition(existing.status, input.status);
    }

    // Update product
    const product = await this.productRepo.update(context.tenantId, productId, input);

    this.logger.info('Product updated successfully', {
      tenantId: context.tenantId,
      productId,
      userId: context.userId,
    });

    return product;
  }

  /**
   * Archive product (soft delete)
   * 
   * Business rules:
   * - Only owner/staff can archive
   * - Archived products are hidden everywhere
   */
  async archiveProduct(productId: string, context: TenantContext): Promise<Product> {
    this.logger.info('Archiving product', {
      tenantId: context.tenantId,
      productId,
      userId: context.userId,
    });

    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can archive products');
    }

    // Archive product
    const product = await this.productRepo.archive(context.tenantId, productId);

    this.logger.info('Product archived successfully', {
      tenantId: context.tenantId,
      productId,
      userId: context.userId,
    });

    return product;
  }

  /**
   * List products for admin (all statuses except archived)
   * 
   * Business rules:
   * - Only owner/staff can list
   * - Returns draft and active products
   */
  async listProducts(
    context: TenantContext,
    options: {
      status?: ProductStatus;
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<Product[]> {
    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can list products');
    }

    // Never return archived products in admin list (unless explicitly requested)
    const status = options.status === 'archived' ? 'archived' : options.status;

    return await this.productRepo.listByTenant(context.tenantId, {
      ...options,
      status,
    });
  }

  /**
   * Get product by ID (admin)
   * 
   * Business rules:
   * - Only owner/staff can access
   * - Returns all fields including private ones
   */
  async getProductById(productId: string, context: TenantContext): Promise<Product> {
    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can view product details');
    }

    const product = await this.productRepo.getById(context.tenantId, productId);
    if (!product) {
      throw new ForbiddenError('Product not found or access denied');
    }

    return product;
  }

  /**
   * Validate status transition
   */
  private validateStatusTransition(from: ProductStatus, to: ProductStatus): void {
    // Allow: draft -> active
    if (from === 'draft' && to === 'active') {
      return;
    }

    // Allow: active -> archived
    if (from === 'active' && to === 'archived') {
      return;
    }

    // Allow: draft -> archived
    if (from === 'draft' && to === 'archived') {
      return;
    }

    // Allow: archived -> active (reactivation)
    if (from === 'archived' && to === 'active') {
      return;
    }

    // Allow: active -> draft (unpublish)
    if (from === 'active' && to === 'draft') {
      return;
    }

    // All other transitions are invalid
    throw new ValidationError(`Invalid status transition from ${from} to ${to}`);
  }
}

