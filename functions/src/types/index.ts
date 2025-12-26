/**
 * Core type definitions for the multi-tenant backend
 */

export type TenantStatus = 'active' | 'suspended' | 'trial' | 'cancelled';

export type TenantRole = 'owner' | 'staff' | 'customer' | 'platform_admin';

export interface TenantContext {
  requestId: string;
  tenantId: string;
  userId: string;
  role: TenantRole;
  isPlatformAdmin: boolean;
}

export interface Tenant {
  $id: string;
  tenantId: string;
  name: string;
  slug: string;
  status: TenantStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface Membership {
  $id: string;
  tenantId: string;
  userId: string;
  role: TenantRole;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt?: string;
}

export interface CreateTenantInput {
  name: string;
  slug: string;
  ownerUserId: string;
}

export interface AddMemberInput {
  tenantId: string;
  userId: string;
  role: 'owner' | 'staff';
}

export interface AppwriteResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: number;
}

// Product Types
export type ProductStatus = 'draft' | 'active' | 'archived';

export interface Product {
  $id: string;
  tenantId: string;
  title: string;
  description: string;
  slug: string;
  status: ProductStatus;
  hasVariants: boolean;
  basePrice: number;
  currency: string;
  costPrice?: number; // Private field - never exposed publicly
  internalNotes?: string; // Private field - never exposed publicly
  createdAt: string;
  updatedAt?: string;
}

export interface PublicProduct {
  $id: string;
  title: string;
  description: string;
  slug: string;
  basePrice: number;
  currency: string;
  hasVariants: boolean;
  variants?: PublicVariant[];
}

export interface ProductVariant {
  $id: string;
  tenantId: string;
  productId: string;
  sku: string;
  price: number;
  inventoryQty: number;
  attributes: Record<string, string>; // e.g., { size: 'M', color: 'Blue' }
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface PublicVariant {
  $id: string;
  sku: string;
  price: number;
  inventoryQty: number;
  attributes: Record<string, string>;
  isActive: boolean;
}

export interface InventoryLog {
  $id: string;
  tenantId: string;
  entityType: 'product' | 'variant';
  entityId: string;
  delta: number; // Positive for increase, negative for decrease
  reason: string; // e.g., 'sale', 'restock', 'adjustment', 'return'
  actorId: string; // User ID who made the change
  createdAt: string;
}

export interface CreateProductInput {
  title: string;
  description: string;
  slug: string;
  basePrice: number;
  currency: string;
  costPrice?: number;
  internalNotes?: string;
  status?: ProductStatus;
}

export interface UpdateProductInput {
  title?: string;
  description?: string;
  slug?: string;
  basePrice?: number;
  currency?: string;
  costPrice?: number;
  internalNotes?: string;
  status?: ProductStatus;
}

export interface CreateVariantInput {
  productId: string;
  sku: string;
  price: number;
  inventoryQty: number;
  attributes: Record<string, string>;
}

export interface UpdateVariantInput {
  sku?: string;
  price?: number;
  inventoryQty?: number;
  attributes?: Record<string, string>;
  isActive?: boolean;
}

export interface UpdateInventoryInput {
  delta: number;
  reason: string;
}

// Cart Types
export type CartStatus = 'active' | 'converted' | 'abandoned';

export interface Cart {
  $id: string;
  tenantId: string;
  userId: string | null; // null for guest carts
  status: CartStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface CartItem {
  $id: string;
  tenantId: string;
  cartId: string;
  productId: string;
  variantId: string | null; // null if product has no variants
  quantity: number;
  unitPrice: number; // Price snapshot at add-to-cart time
  createdAt: string;
  updatedAt?: string;
}

export interface CartWithItems {
  cart: Cart;
  items: CartItem[];
  total: number;
}

export interface AddCartItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
}

export interface UpdateCartItemInput {
  quantity: number;
}

// Order Types
export type OrderStatus = 
  | 'created'
  | 'pending_payment'
  | 'paid'
  | 'confirmed'
  | 'fulfilled'
  | 'cancelled'
  | 'refund_pending'
  | 'refunded';

export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
export type FulfillmentStatus = 'unfulfilled' | 'partial' | 'fulfilled' | 'cancelled';

export type PaymentIntentStatus = 'created' | 'pending' | 'succeeded' | 'failed' | 'cancelled';

export type OrderEventType = 
  | 'order_created'
  | 'status_changed'
  | 'payment_status_changed'
  | 'fulfillment_status_changed'
  | 'inventory_reserved'
  | 'inventory_released'
  | 'refund_initiated'
  | 'refund_completed';

export interface Address {
  firstName: string;
  lastName: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone?: string;
}

export interface Order {
  $id: string;
  tenantId: string;
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  tax: number;
  shippingFee: number;
  discountTotal: number;
  grandTotal: number;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  shippingAddress: Address;
  billingAddress: Address;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderItem {
  $id: string;
  tenantId: string;
  orderId: string;
  productId: string;
  variantId: string | null;
  titleSnapshot: string;
  skuSnapshot: string;
  unitPriceSnapshot: number;
  quantity: number;
  lineTotal: number;
  createdAt: string;
}

export interface OrderEvent {
  $id: string;
  tenantId: string;
  orderId: string;
  eventType: OrderEventType;
  fromStatus: string | null;
  toStatus: string | null;
  actorId: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface PaymentIntent {
  $id: string;
  tenantId: string;
  orderId: string;
  provider: string | null;
  amount: number;
  currency: string;
  status: PaymentIntentStatus;
  idempotencyKey: string;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderWithItems {
  order: Order;
  items: OrderItem[];
  paymentIntent?: PaymentIntent;
}

export interface CheckoutInput {
  cartId: string;
  idempotencyKey: string;
  shippingAddress: Address;
  billingAddress: Address;
  shippingFee?: number;
  tax?: number;
  discountTotal?: number;
}

export interface UpdateOrderStatusInput {
  status: OrderStatus;
  reason?: string;
}

// Payment Types
export type PaymentProvider = 'razorpay' | 'stripe' | 'cashfree';

export type PaymentStatus = 
  | 'created'
  | 'authorized'
  | 'captured'
  | 'failed'
  | 'refunded';

export type PaymentEventType =
  | 'payment.created'
  | 'payment.authorized'
  | 'payment.captured'
  | 'payment.failed'
  | 'payment.refunded'
  | 'payment.refund.failed';

export type WebhookProcessStatus = 'processed' | 'skipped_duplicate' | 'failed';

export interface Payment {
  $id: string;
  tenantId: string;
  orderId: string;
  provider: PaymentProvider;
  providerPaymentId: string;
  providerOrderId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface PaymentEvent {
  $id: string;
  tenantId: string;
  provider: PaymentProvider;
  providerEventId: string;
  orderId: string | null;
  paymentId: string | null;
  eventType: PaymentEventType;
  rawPayload: Record<string, unknown>;
  signatureValid: boolean;
  createdAt: string;
}

export interface WebhookLog {
  $id: string;
  tenantId: string;
  provider: PaymentProvider;
  providerEventId: string;
  processedAt: string;
  status: WebhookProcessStatus;
  error: string | null;
}

export interface PaymentSession {
  providerOrderId: string;
  paymentUrl: string;
  meta: Record<string, unknown>;
}

export interface CreatePaymentSessionInput {
  orderId: string;
  provider: PaymentProvider;
}

export interface InitiateRefundInput {
  orderId: string;
  amount?: number; // If not provided, refund full amount
}

// Admin & Plans Types
export type PlanCode = 'free' | 'starter' | 'growth' | 'pro';

export type TenantPlanStatus = 'active' | 'past_due' | 'suspended';

export type AdminActionType =
  | 'set_plan'
  | 'suspend_tenant'
  | 'reactivate_tenant'
  | 'refund_override'
  | 'update_limits'
  | 'update_features';

export interface PlanLimits {
  maxProducts?: number;
  maxOrdersPerDay?: number;
  maxStorageMB?: number;
  maxStaff?: number;
  maxCustomers?: number;
  [key: string]: number | undefined;
}

export interface PlanFeatures {
  enableCOD?: boolean;
  enableWhatsApp?: boolean;
  enableDiscounts?: boolean;
  enableRefunds?: boolean;
  enableAnalytics?: boolean;
  enableCustomDomain?: boolean;
  [key: string]: boolean | undefined;
}

export interface Plan {
  $id: string;
  code: PlanCode;
  name: string;
  limits: PlanLimits;
  features: PlanFeatures;
  createdAt: string;
}

export interface TenantPlan {
  $id: string;
  tenantId: string;
  planCode: PlanCode;
  status: TenantPlanStatus;
  startedAt: string;
  renewAt: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt?: string;
}

export interface UsageCounter {
  $id: string;
  tenantId: string;
  dateKey: string; // YYYY-MM-DD or periodKey
  ordersCreated: number;
  productsActive: number;
  storageUsedMB?: number;
  updatedAt: string;
}

export interface FeatureOverride {
  $id: string;
  tenantId: string;
  overrides: PlanFeatures;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminAction {
  $id: string;
  actorId: string;
  actionType: AdminActionType;
  tenantId: string | null;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface RateLimitBucket {
  $id: string;
  scope: 'tenant' | 'user' | 'ip';
  scopeId: string;
  windowKey: string; // e.g., "2024-01-01T10:00"
  count: number;
  resetAt: string;
}

export interface SetTenantPlanInput {
  planCode: PlanCode;
  reason?: string;
}

export interface SuspendTenantInput {
  reason: string;
}

export interface AuditEvent {
  tenantId: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  meta: Record<string, unknown>;
  correlationId: string;
  requestId: string;
}

// System Hardening & Operations Types
export type JobType =
  | 'release_inventory_on_order_cancel'
  | 'retry_failed_webhook'
  | 'reconcile_payment_status'
  | 'expire_abandoned_cart'
  | 'sync_usage_counters'
  | 'cleanup_old_rate_limits';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type DeadLetterSource = 'webhook' | 'job' | 'payment' | 'order';

export interface Job {
  $id: string;
  tenantId: string | null;
  jobType: JobType;
  payload: Record<string, unknown>;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  nextRunAt: string;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
}

export interface DeadLetterEvent {
  $id: string;
  tenantId: string | null;
  source: DeadLetterSource;
  sourceId: string;
  payload: Record<string, unknown>;
  error: string;
  createdAt: string;
}

export interface Migration {
  $id: string;
  version: string;
  description: string;
  appliedAt: string;
}

export interface SystemHealth {
  $id: string;
  serviceName: string;
  status: 'healthy' | 'degraded' | 'down';
  meta: Record<string, unknown>;
  checkedAt: string;
}

export interface EnqueueJobInput {
  jobType: JobType;
  payload: Record<string, unknown>;
  tenantId?: string | null;
  maxAttempts?: number;
  delaySeconds?: number;
}

export interface ProcessJobResult {
  success: boolean;
  error?: string;
  retry?: boolean;
  retryAfter?: number;
}

// Analytics Types
export type AnalyticsEventType =
  | 'order.paid'
  | 'order.refunded'
  | 'order.created'
  | 'product.viewed'
  | 'product.add_to_cart'
  | 'product.purchased'
  | 'customer.created'
  | 'cart.abandoned';

export interface TenantDailyMetrics {
  $id: string;
  tenantId: string;
  dateKey: string; // YYYY-MM-DD
  ordersCount: number;
  revenue: number;
  refunds: number;
  newCustomers: number;
  updatedAt: string;
}

export interface TenantProductMetrics {
  $id: string;
  tenantId: string;
  productId: string;
  dateKey: string; // YYYY-MM-DD
  views: number;
  addToCart: number;
  purchases: number;
  updatedAt: string;
}

export interface PlatformDailyMetrics {
  $id: string;
  dateKey: string; // YYYY-MM-DD
  totalTenants: number;
  activeTenants: number;
  totalOrders: number;
  totalRevenue: number;
  updatedAt: string;
}

export interface EventStream {
  $id: string;
  tenantId: string | null;
  eventType: AnalyticsEventType;
  entityType: string;
  entityId: string | null;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface AnalyticsOverview {
  dateRange: {
    start: string;
    end: string;
  };
  orders: {
    total: number;
    revenue: number;
    averageOrderValue: number;
  };
  customers: {
    new: number;
    total: number;
  };
  products: {
    topSelling: Array<{
      productId: string;
      title: string;
      sales: number;
      revenue: number;
    }>;
  };
}

export interface PlatformMetrics {
  dateRange: {
    start: string;
    end: string;
  };
  tenants: {
    total: number;
    active: number;
    new: number;
  };
  orders: {
    total: number;
    revenue: number;
  };
  mrr: number; // Monthly Recurring Revenue
  churnRate: number;
}

