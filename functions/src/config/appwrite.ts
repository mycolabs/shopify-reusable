/**
 * Appwrite client configuration
 * Environment variables are set by Appwrite Functions runtime
 */

export const getAppwriteConfig = () => {
  const endpoint = process.env.APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1';
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;

  if (!projectId) {
    throw new Error('APPWRITE_FUNCTION_PROJECT_ID is not set');
  }

  if (!apiKey) {
    throw new Error('APPWRITE_API_KEY is not set');
  }

  return {
    endpoint,
    projectId,
    apiKey,
  };
};

/**
 * Collection IDs (must match Appwrite collection IDs)
 */
export const COLLECTIONS = {
  TENANTS: 'tenants',
  MEMBERSHIPS: 'memberships',
  PRODUCTS: 'products',
  PRODUCT_VARIANTS: 'product_variants',
  INVENTORY_LOG: 'inventory_log',
  CARTS: 'carts',
  CART_ITEMS: 'cart_items',
  ORDERS: 'orders',
  ORDER_ITEMS: 'order_items',
  ORDER_EVENTS: 'order_events',
  PAYMENT_INTENTS: 'payment_intents',
  PAYMENTS: 'payments',
  PAYMENT_EVENTS: 'payment_events',
  WEBHOOKS_LOG: 'webhooks_log',
  PLANS: 'plans',
  TENANT_PLANS: 'tenant_plans',
  USAGE_COUNTERS: 'usage_counters',
  FEATURE_OVERRIDES: 'feature_overrides',
  ADMIN_ACTIONS: 'admin_actions',
  RATE_LIMIT_BUCKETS: 'rate_limit_buckets',
  JOBS: 'jobs',
  DEAD_LETTER_EVENTS: 'dead_letter_events',
  MIGRATIONS: 'migrations',
  SYSTEM_HEALTH: 'system_health',
  TENANT_DAILY_METRICS: 'tenant_daily_metrics',
  TENANT_PRODUCT_METRICS: 'tenant_product_metrics',
  PLATFORM_DAILY_METRICS: 'platform_daily_metrics',
  EVENT_STREAM: 'event_stream',
} as const;

/**
 * Platform admin user IDs (stored in environment variable, comma-separated)
 */
export const getPlatformAdminIds = (): string[] => {
  const admins = process.env.PLATFORM_ADMIN_IDS || '';
  return admins.split(',').filter((id) => id.trim().length > 0);
};

