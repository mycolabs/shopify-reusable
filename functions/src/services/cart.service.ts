/**
 * Cart Service - business logic for cart operations
 * Enforces business rules and tenant isolation
 */

import { Cart, CartItem, CartWithItems, AddCartItemInput, UpdateCartItemInput } from '../types';
import { AppwriteCartRepository } from '../repositories/cart.repository';
import { AppwriteCartItemRepository } from '../repositories/cart-item.repository';
import { CartValidationService } from './cart-validation.service';
import { TenantContext } from '../types';
import { ValidationError, NotFoundError, ForbiddenError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class CartService {
  private cartRepo: AppwriteCartRepository;
  private cartItemRepo: AppwriteCartItemRepository;
  private validationService: CartValidationService;
  private logger: Logger;

  constructor() {
    this.cartRepo = new AppwriteCartRepository();
    this.cartItemRepo = new AppwriteCartItemRepository();
    this.validationService = new CartValidationService();
    this.logger = new Logger();
  }

  /**
   * Get or create active cart for user/guest
   * 
   * Business rules:
   * - Returns existing active cart if exists
   * - Creates new cart if none exists
   * - Guest carts have userId = null
   */
  async getOrCreateCart(context: TenantContext): Promise<Cart> {
    this.logger.info('Getting or creating cart', {
      tenantId: context.tenantId,
      userId: context.userId || 'guest',
    });

    // Get active cart for user/guest
    const userId = context.userId || null;
    const existingCart = await this.cartRepo.getActiveCartByUser(
      context.tenantId,
      userId
    );

    if (existingCart) {
      return existingCart;
    }

    // Create new cart
    const cart = await this.cartRepo.create({
      tenantId: context.tenantId,
      userId,
      status: 'active',
    });

    this.logger.info('Cart created', {
      tenantId: context.tenantId,
      cartId: cart.$id,
      userId: userId || 'guest',
    });

    return cart;
  }

  /**
   * Add item to cart
   * 
   * Business rules:
   * - Product must be active
   * - Variant must be active (if provided)
   * - Variant must belong to product
   * - Quantity must be >= 1
   * - Price is snapshotted at add-to-cart time
   * - If item already exists, update quantity instead
   */
  async addItem(
    cartId: string,
    input: AddCartItemInput,
    context: TenantContext
  ): Promise<CartItem> {
    this.logger.info('Adding item to cart', {
      tenantId: context.tenantId,
      cartId,
      productId: input.productId,
      variantId: input.variantId,
      quantity: input.quantity,
    });

    // Validate cart belongs to tenant
    const cart = await this.cartRepo.getById(context.tenantId, cartId);
    if (!cart) {
      throw new NotFoundError(`Cart ${cartId} not found`);
    }

    // Validate cart is active
    if (cart.status !== 'active') {
      throw new ValidationError(`Cart ${cartId} is not active (status: ${cart.status})`);
    }

    // Validate product is active
    await this.validationService.validateProductActive(
      context.tenantId,
      input.productId
    );

    // Validate variant if provided
    if (input.variantId) {
      await this.validationService.validateVariant(
        context.tenantId,
        input.productId,
        input.variantId
      );
    }

    // Validate quantity
    await this.validationService.validateQuantity(
      context.tenantId,
      input.variantId || null,
      input.quantity
    );

    // Check if item already exists in cart
    const existingItem = await this.cartItemRepo.getByCartAndProduct(
      context.tenantId,
      cartId,
      input.productId,
      input.variantId || null
    );

    if (existingItem) {
      // Update quantity instead of creating duplicate
      const newQuantity = existingItem.quantity + input.quantity;
      
      // Validate new quantity
      await this.validationService.validateQuantity(
        context.tenantId,
        input.variantId || null,
        newQuantity
      );

      return await this.cartItemRepo.updateQuantity(
        context.tenantId,
        existingItem.$id,
        newQuantity
      );
    }

    // Get current price (snapshot)
    const unitPrice = await this.validationService.getPrice(
      context.tenantId,
      input.productId,
      input.variantId || null
    );

    // Create cart item
    const item = await this.cartItemRepo.create({
      tenantId: context.tenantId,
      cartId,
      productId: input.productId,
      variantId: input.variantId || null,
      quantity: input.quantity,
      unitPrice,
    });

    this.logger.info('Item added to cart', {
      tenantId: context.tenantId,
      cartId,
      itemId: item.$id,
    });

    return item;
  }

  /**
   * Update cart item quantity
   * 
   * Business rules:
   * - Quantity must be >= 1
   * - Validates inventory availability (if variant)
   */
  async updateItemQty(
    cartId: string,
    itemId: string,
    input: UpdateCartItemInput,
    context: TenantContext
  ): Promise<CartItem> {
    this.logger.info('Updating cart item quantity', {
      tenantId: context.tenantId,
      cartId,
      itemId,
      quantity: input.quantity,
    });

    // Validate cart belongs to tenant
    const cart = await this.cartRepo.getById(context.tenantId, cartId);
    if (!cart) {
      throw new NotFoundError(`Cart ${cartId} not found`);
    }

    // Validate cart is active
    if (cart.status !== 'active') {
      throw new ValidationError(`Cart ${cartId} is not active`);
    }

    // Get cart item
    const item = await this.cartItemRepo.getById(context.tenantId, itemId);
    if (!item) {
      throw new NotFoundError(`Cart item ${itemId} not found`);
    }

    // Validate item belongs to cart
    if (item.cartId !== cartId) {
      throw new ForbiddenError(`Cart item ${itemId} does not belong to cart ${cartId}`);
    }

    // Validate quantity
    await this.validationService.validateQuantity(
      context.tenantId,
      item.variantId || null,
      input.quantity
    );

    // Update quantity
    const updatedItem = await this.cartItemRepo.updateQuantity(
      context.tenantId,
      itemId,
      input.quantity
    );

    this.logger.info('Cart item quantity updated', {
      tenantId: context.tenantId,
      itemId,
      quantity: input.quantity,
    });

    return updatedItem;
  }

  /**
   * Remove item from cart
   */
  async removeItem(
    cartId: string,
    itemId: string,
    context: TenantContext
  ): Promise<void> {
    this.logger.info('Removing item from cart', {
      tenantId: context.tenantId,
      cartId,
      itemId,
    });

    // Validate cart belongs to tenant
    const cart = await this.cartRepo.getById(context.tenantId, cartId);
    if (!cart) {
      throw new NotFoundError(`Cart ${cartId} not found`);
    }

    // Get cart item
    const item = await this.cartItemRepo.getById(context.tenantId, itemId);
    if (!item) {
      throw new NotFoundError(`Cart item ${itemId} not found`);
    }

    // Validate item belongs to cart
    if (item.cartId !== cartId) {
      throw new ForbiddenError(`Cart item ${itemId} does not belong to cart ${cartId}`);
    }

    // Delete item
    await this.cartItemRepo.delete(context.tenantId, itemId);

    this.logger.info('Item removed from cart', {
      tenantId: context.tenantId,
      itemId,
    });
  }

  /**
   * Clear cart (remove all items)
   */
  async clearCart(cartId: string, context: TenantContext): Promise<void> {
    this.logger.info('Clearing cart', {
      tenantId: context.tenantId,
      cartId,
    });

    // Validate cart belongs to tenant
    const cart = await this.cartRepo.getById(context.tenantId, cartId);
    if (!cart) {
      throw new NotFoundError(`Cart ${cartId} not found`);
    }

    // Delete all items
    await this.cartItemRepo.deleteByCartId(context.tenantId, cartId);

    this.logger.info('Cart cleared', {
      tenantId: context.tenantId,
      cartId,
    });
  }

  /**
   * Get cart with items
   * 
   * Returns cart with all items and calculated total
   */
  async getCartWithItems(
    cartId: string,
    context: TenantContext
  ): Promise<CartWithItems> {
    // Validate cart belongs to tenant
    const cart = await this.cartRepo.getById(context.tenantId, cartId);
    if (!cart) {
      throw new NotFoundError(`Cart ${cartId} not found`);
    }

    // Get cart items
    const items = await this.cartItemRepo.getByCartId(context.tenantId, cartId);

    // Calculate total
    const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

    return {
      cart,
      items,
      total,
    };
  }

  /**
   * Get active cart with items for user/guest
   */
  async getActiveCartWithItems(context: TenantContext): Promise<CartWithItems | null> {
    const userId = context.userId || null;
    const cart = await this.cartRepo.getActiveCartByUser(context.tenantId, userId);
    
    if (!cart) {
      return null;
    }

    return await this.getCartWithItems(cart.$id, context);
  }
}

