/**
 * Variant Service - business logic for product variant operations
 * Enforces business rules and tenant isolation
 */

import { ProductVariant, CreateVariantInput, UpdateVariantInput } from '../types';
import { AppwriteProductRepository } from '../repositories/product.repository';
import { AppwriteVariantRepository } from '../repositories/variant.repository';
import { AppwriteInventoryRepository } from '../repositories/inventory.repository';
import { TenantContext } from '../types';
import { ConflictError, ForbiddenError, ValidationError, NotFoundError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class VariantService {
  private productRepo: AppwriteProductRepository;
  private variantRepo: AppwriteVariantRepository;
  private inventoryRepo: AppwriteInventoryRepository;
  private logger: Logger;

  constructor() {
    this.productRepo = new AppwriteProductRepository();
    this.variantRepo = new AppwriteVariantRepository();
    this.inventoryRepo = new AppwriteInventoryRepository();
    this.logger = new Logger();
  }

  /**
   * Create a new variant
   * 
   * Business rules:
   * - SKU must be unique within tenant
   * - Product must exist and belong to tenant
   * - Inventory cannot be negative
   * - Sets product.hasVariants = true
   */
  async createVariant(input: CreateVariantInput, context: TenantContext): Promise<ProductVariant> {
    this.logger.info('Creating variant', {
      tenantId: context.tenantId,
      userId: context.userId,
      productId: input.productId,
      sku: input.sku,
    });

    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can create variants');
    }

    // Validate product exists and belongs to tenant
    const product = await this.productRepo.getById(context.tenantId, input.productId);
    if (!product) {
      throw new NotFoundError('Product not found or access denied');
    }

    // Validate inventory is non-negative
    if (input.inventoryQty < 0) {
      throw new ValidationError('Inventory quantity cannot be negative');
    }

    // Check if SKU is available
    const skuAvailable = await this.variantRepo.isSkuAvailable(context.tenantId, input.sku);
    if (!skuAvailable) {
      throw new ConflictError(`SKU "${input.sku}" is already taken`);
    }

    // Create variant
    const variant = await this.variantRepo.create({
      tenantId: context.tenantId,
      productId: input.productId,
      sku: input.sku,
      price: input.price,
      inventoryQty: input.inventoryQty,
      attributes: input.attributes,
    });

    // Update product.hasVariants flag
    await this.productRepo.update(context.tenantId, input.productId, {
      hasVariants: true,
    });

    // Log inventory change
    await this.inventoryRepo.log({
      tenantId: context.tenantId,
      entityType: 'variant',
      entityId: variant.$id,
      delta: input.inventoryQty,
      reason: 'initial_stock',
      actorId: context.userId,
    });

    this.logger.info('Variant created successfully', {
      tenantId: context.tenantId,
      variantId: variant.$id,
      userId: context.userId,
    });

    return variant;
  }

  /**
   * Update variant
   * 
   * Business rules:
   * - Only owner/staff can update
   * - SKU must be unique (if changed)
   * - Inventory cannot go negative
   * - Logs inventory changes
   */
  async updateVariant(
    variantId: string,
    input: UpdateVariantInput,
    context: TenantContext
  ): Promise<ProductVariant> {
    this.logger.info('Updating variant', {
      tenantId: context.tenantId,
      variantId,
      userId: context.userId,
    });

    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can update variants');
    }

    // Get existing variant
    const existing = await this.variantRepo.getById(context.tenantId, variantId);
    if (!existing) {
      throw new NotFoundError('Variant not found or access denied');
    }

    // Validate SKU if changed
    if (input.sku && input.sku !== existing.sku) {
      const skuAvailable = await this.variantRepo.isSkuAvailable(
        context.tenantId,
        input.sku,
        variantId
      );
      if (!skuAvailable) {
        throw new ConflictError(`SKU "${input.sku}" is already taken`);
      }
    }

    // Validate inventory is non-negative
    if (input.inventoryQty !== undefined && input.inventoryQty < 0) {
      throw new ValidationError('Inventory quantity cannot be negative');
    }

    // Calculate inventory delta if quantity changed
    let inventoryDelta = 0;
    if (input.inventoryQty !== undefined && input.inventoryQty !== existing.inventoryQty) {
      inventoryDelta = input.inventoryQty - existing.inventoryQty;
    }

    // Update variant
    const variant = await this.variantRepo.update(context.tenantId, variantId, input);

    // Log inventory change if quantity changed
    if (inventoryDelta !== 0) {
      await this.inventoryRepo.log({
        tenantId: context.tenantId,
        entityType: 'variant',
        entityId: variantId,
        delta: inventoryDelta,
        reason: input.inventoryQty! > existing.inventoryQty ? 'restock' : 'adjustment',
        actorId: context.userId,
      });
    }

    this.logger.info('Variant updated successfully', {
      tenantId: context.tenantId,
      variantId,
      userId: context.userId,
    });

    return variant;
  }

  /**
   * Update variant inventory
   * 
   * Business rules:
   * - Only owner/staff can update
   * - Inventory cannot go negative
   * - Logs inventory change with reason
   */
  async updateInventory(
    variantId: string,
    delta: number,
    reason: string,
    context: TenantContext
  ): Promise<ProductVariant> {
    this.logger.info('Updating inventory', {
      tenantId: context.tenantId,
      variantId,
      delta,
      reason,
      userId: context.userId,
    });

    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can update inventory');
    }

    // Get existing variant
    const existing = await this.variantRepo.getById(context.tenantId, variantId);
    if (!existing) {
      throw new NotFoundError('Variant not found or access denied');
    }

    // Calculate new quantity
    const newQuantity = existing.inventoryQty + delta;

    // Validate inventory cannot go negative
    if (newQuantity < 0) {
      throw new ValidationError(
        `Inventory cannot go negative. Current: ${existing.inventoryQty}, Delta: ${delta}`
      );
    }

    // Update variant
    const variant = await this.variantRepo.update(context.tenantId, variantId, {
      inventoryQty: newQuantity,
    });

    // Log inventory change
    await this.inventoryRepo.log({
      tenantId: context.tenantId,
      entityType: 'variant',
      entityId: variantId,
      delta,
      reason,
      actorId: context.userId,
    });

    this.logger.info('Inventory updated successfully', {
      tenantId: context.tenantId,
      variantId,
      newQuantity,
      userId: context.userId,
    });

    return variant;
  }

  /**
   * Get variant by ID (admin)
   */
  async getVariantById(variantId: string, context: TenantContext): Promise<ProductVariant> {
    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can view variant details');
    }

    const variant = await this.variantRepo.getById(context.tenantId, variantId);
    if (!variant) {
      throw new NotFoundError('Variant not found or access denied');
    }

    return variant;
  }

  /**
   * Get variants by product ID (admin)
   */
  async getVariantsByProductId(productId: string, context: TenantContext): Promise<ProductVariant[]> {
    // Validate role
    if (context.role !== 'owner' && context.role !== 'staff' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners and staff can view variants');
    }

    // Validate product exists
    const product = await this.productRepo.getById(context.tenantId, productId);
    if (!product) {
      throw new NotFoundError('Product not found or access denied');
    }

    return await this.variantRepo.getByProductId(context.tenantId, productId);
  }
}

