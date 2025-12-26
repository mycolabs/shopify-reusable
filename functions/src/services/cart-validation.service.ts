/**
 * Cart Validation Service - validates cart operations
 * Ensures products/variants are valid before adding to cart
 */

import { AppwriteProductRepository } from '../repositories/product.repository';
import { AppwriteVariantRepository } from '../repositories/variant.repository';
import { Product, ProductVariant } from '../types';
import { ValidationError, NotFoundError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class CartValidationService {
  private productRepo: AppwriteProductRepository;
  private variantRepo: AppwriteVariantRepository;
  private logger: Logger;

  constructor() {
    this.productRepo = new AppwriteProductRepository();
    this.variantRepo = new AppwriteVariantRepository();
    this.logger = new Logger();
  }

  /**
   * Validate product is active and belongs to tenant
   * 
   * @throws NotFoundError if product not found
   * @throws ValidationError if product is not active
   */
  async validateProductActive(
    tenantId: string,
    productId: string
  ): Promise<Product> {
    const product = await this.productRepo.getById(tenantId, productId);
    
    if (!product) {
      throw new NotFoundError(`Product ${productId} not found`);
    }

    if (product.status !== 'active') {
      throw new ValidationError(
        `Product ${productId} is not available (status: ${product.status})`
      );
    }

    return product;
  }

  /**
   * Validate variant exists, is active, and belongs to product
   * 
   * @throws NotFoundError if variant not found
   * @throws ValidationError if variant is inactive or doesn't belong to product
   */
  async validateVariant(
    tenantId: string,
    productId: string,
    variantId: string
  ): Promise<ProductVariant> {
    const variant = await this.variantRepo.getById(tenantId, variantId);
    
    if (!variant) {
      throw new NotFoundError(`Variant ${variantId} not found`);
    }

    // Validate variant belongs to product
    if (variant.productId !== productId) {
      throw new ValidationError(
        `Variant ${variantId} does not belong to product ${productId}`
      );
    }

    // Validate variant is active
    if (!variant.isActive) {
      throw new ValidationError(`Variant ${variantId} is not active`);
    }

    return variant;
  }

  /**
   * Validate quantity is valid
   * 
   * Business rules:
   * - Quantity must be >= 1
   * - If variant provided, check inventory availability (but don't reserve)
   * 
   * @throws ValidationError if quantity is invalid
   */
  async validateQuantity(
    tenantId: string,
    variantId: string | null,
    quantity: number
  ): Promise<void> {
    // Basic validation
    if (quantity < 1) {
      throw new ValidationError('Quantity must be at least 1');
    }

    if (!Number.isInteger(quantity)) {
      throw new ValidationError('Quantity must be an integer');
    }

    // If variant provided, check inventory availability
    // Note: We don't reserve inventory at cart stage, just validate it exists
    if (variantId) {
      const variant = await this.variantRepo.getById(tenantId, variantId);
      if (!variant) {
        throw new NotFoundError(`Variant ${variantId} not found`);
      }

      // Check if requested quantity is available
      // Note: Inventory is checked but not reserved (reservation happens at checkout)
      if (variant.inventoryQty < quantity) {
        throw new ValidationError(
          `Insufficient inventory. Available: ${variant.inventoryQty}, Requested: ${quantity}`
        );
      }
    }
  }

  /**
   * Get price for product/variant
   * Returns the current price (will be snapshotted in cart item)
   */
  async getPrice(
    tenantId: string,
    productId: string,
    variantId: string | null
  ): Promise<number> {
    if (variantId) {
      const variant = await this.variantRepo.getById(tenantId, variantId);
      if (!variant) {
        throw new NotFoundError(`Variant ${variantId} not found`);
      }
      return variant.price;
    } else {
      const product = await this.productRepo.getById(tenantId, productId);
      if (!product) {
        throw new NotFoundError(`Product ${productId} not found`);
      }
      return product.basePrice;
    }
  }
}

