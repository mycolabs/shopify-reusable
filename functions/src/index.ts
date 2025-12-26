/**
 * Main entry point for Appwrite Functions
 * Routes requests to appropriate handlers based on path
 */

import { createTenant, getTenantBySlug, addMember, listMembers } from './routes/tenants.routes';
import {
  createProduct,
  updateProduct,
  archiveProduct,
  listProducts,
  getProduct,
  createVariant,
  updateVariant,
  updateInventory,
  getVariants,
} from './routes/products.routes';
import { getCatalog, getProductBySlug } from './routes/catalog.routes';
import {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
} from './routes/cart.routes';
import {
  checkout,
  listOrders,
  getOrder,
  listOrdersForStaff,
  updateOrderStatus,
} from './routes/orders.routes';
import {
  createPaymentSession,
  handleWebhook,
  initiateRefund,
} from './routes/payments.routes';
import {
  listTenants,
  getTenant,
  suspendTenant,
  reactivateTenant,
  setTenantPlan,
  listPlans,
  getAuditLog,
} from './routes/admin.routes';
import {
  getTenantPlan,
  getTenantUsage,
  getTenantFeatures,
} from './routes/billing.routes';

/**
 * Appwrite Function handler
 * 
 * Request structure:
 * - req.method: HTTP method (GET, POST, etc.)
 * - req.path: Request path (e.g., "/tenants/by-slug/my-store")
 * - req.headers: Request headers (including X-User-Id, X-Tenant-Id)
 * - req.payload: Request body (JSON string)
 * - req.variables: Path variables (if using Appwrite routing)
 */
export default async function handler(req: any, res: any): Promise<void> {
  const method = req.method || 'GET';
  const path = req.path || '';

  try {
    // Route based on path
    if (path.startsWith('/tenants/by-slug/')) {
      if (method === 'GET') {
        await getTenantBySlug(req, res);
        return;
      }
    }

    if (path.startsWith('/tenants/') && path.includes('/members')) {
      if (method === 'POST') {
        await addMember(req, res);
        return;
      }
      if (method === 'GET') {
        await listMembers(req, res);
        return;
      }
    }

    if (path === '/tenants' || path.startsWith('/tenants')) {
      if (method === 'POST') {
        await createTenant(req, res);
        return;
      }
    }

    // Product routes (server-only, requires auth)
    if (path === '/products' && method === 'GET') {
      await listProducts(req, res);
      return;
    }

    if (path === '/products' && method === 'POST') {
      await createProduct(req, res);
      return;
    }

    if (path.startsWith('/products/') && path.endsWith('/archive')) {
      if (method === 'POST') {
        await archiveProduct(req, res);
        return;
      }
    }

    if (path.startsWith('/products/') && path.includes('/variants')) {
      if (method === 'POST') {
        await createVariant(req, res);
        return;
      }
      if (method === 'GET') {
        await getVariants(req, res);
        return;
      }
    }

    if (path.startsWith('/products/') && !path.includes('/variants') && !path.endsWith('/archive')) {
      if (method === 'GET') {
        await getProduct(req, res);
        return;
      }
      if (method === 'PATCH') {
        await updateProduct(req, res);
        return;
      }
    }

    // Variant routes
    if (path.startsWith('/variants/') && path.includes('/inventory')) {
      if (method === 'POST') {
        await updateInventory(req, res);
        return;
      }
    }

    if (path.startsWith('/variants/') && !path.includes('/inventory')) {
      if (method === 'PATCH') {
        await updateVariant(req, res);
        return;
      }
    }

    // Catalog routes (public, read-only)
    if (path.startsWith('/catalog/') && path.includes('/products/')) {
      if (method === 'GET') {
        await getProductBySlug(req, res);
        return;
      }
    }

    if (path.startsWith('/catalog/')) {
      if (method === 'GET') {
        await getCatalog(req, res);
        return;
      }
    }

    // Cart routes (public, guest-friendly)
    if (path === '/cart' && method === 'GET') {
      await getCart(req, res);
      return;
    }

    if (path === '/cart' && method === 'DELETE') {
      await clearCart(req, res);
      return;
    }

    if (path.startsWith('/cart/items/')) {
      if (method === 'PATCH') {
        await updateCartItem(req, res);
        return;
      }
      if (method === 'DELETE') {
        await removeCartItem(req, res);
        return;
      }
    }

    if (path === '/cart/items' && method === 'POST') {
      await addCartItem(req, res);
      return;
    }

    // Order routes (customer)
    if (path === '/checkout' && method === 'POST') {
      await checkout(req, res);
      return;
    }

    if (path === '/orders' && method === 'GET') {
      await listOrders(req, res);
      return;
    }

    if (path.startsWith('/orders/') && !path.includes('/status')) {
      if (method === 'GET') {
        await getOrder(req, res);
        return;
      }
    }

    // Order routes (staff/admin)
    if (path.startsWith('/admin/orders/') && path.endsWith('/status')) {
      if (method === 'PATCH') {
        await updateOrderStatus(req, res);
        return;
      }
    }

    if (path === '/admin/orders' && method === 'GET') {
      await listOrdersForStaff(req, res);
      return;
    }

    // Payment routes
    if (path === '/payments/session' && method === 'POST') {
      await createPaymentSession(req, res);
      return;
    }

    if (path.startsWith('/payments/webhook/')) {
      if (method === 'POST') {
        await handleWebhook(req, res);
        return;
      }
    }

    if (path === '/payments/refund' && method === 'POST') {
      await initiateRefund(req, res);
      return;
    }

    // Admin routes (platform admin only)
    if (path === '/admin/tenants' && method === 'GET') {
      await listTenants(req, res);
      return;
    }

    if (path.startsWith('/admin/tenants/') && path.endsWith('/suspend')) {
      if (method === 'POST') {
        await suspendTenant(req, res);
        return;
      }
    }

    if (path.startsWith('/admin/tenants/') && path.endsWith('/reactivate')) {
      if (method === 'POST') {
        await reactivateTenant(req, res);
        return;
      }
    }

    if (path.startsWith('/admin/tenants/') && path.endsWith('/plan')) {
      if (method === 'POST') {
        await setTenantPlan(req, res);
        return;
      }
    }

    if (path.startsWith('/admin/tenants/') && !path.includes('/suspend') && !path.includes('/reactivate') && !path.includes('/plan')) {
      if (method === 'GET') {
        await getTenant(req, res);
        return;
      }
    }

    if (path === '/admin/plans' && method === 'GET') {
      await listPlans(req, res);
      return;
    }

    if (path === '/admin/audit' && method === 'GET') {
      await getAuditLog(req, res);
      return;
    }

    // Billing routes (tenant owner/staff)
    if (path === '/billing/plan' && method === 'GET') {
      await getTenantPlan(req, res);
      return;
    }

    if (path === '/billing/usage' && method === 'GET') {
      await getTenantUsage(req, res);
      return;
    }

    if (path === '/billing/features' && method === 'GET') {
      await getTenantFeatures(req, res);
      return;
    }

    // Operations routes (platform admin only)
    if (path === '/admin/system/health' && method === 'GET') {
      await getSystemHealth(req, res);
      return;
    }

    if (path === '/admin/jobs' && method === 'GET') {
      await listJobs(req, res);
      return;
    }

    if (path.startsWith('/admin/jobs/') && path.endsWith('/retry')) {
      if (method === 'POST') {
        await retryJob(req, res);
        return;
      }
    }

    if (path === '/admin/jobs/process' && method === 'POST') {
      await processNextJob(req, res);
      return;
    }

    if (path === '/admin/dead-letter' && method === 'GET') {
      await listDeadLetters(req, res);
      return;
    }

    if (path.startsWith('/admin/dead-letter/') && path.endsWith('/replay')) {
      if (method === 'POST') {
        await replayDeadLetter(req, res);
        return;
      }
    }

    // Analytics routes (tenant)
    if (path === '/analytics/overview' && method === 'GET') {
      await getTenantOverview(req, res);
      return;
    }

    if (path === '/analytics/products' && method === 'GET') {
      await getTenantProducts(req, res);
      return;
    }

    // Analytics routes (platform admin)
    if (path === '/admin/analytics/platform' && method === 'GET') {
      await getPlatformAnalytics(req, res);
      return;
    }

    if (path === '/admin/analytics/tenants' && method === 'GET') {
      await getTenantsAnalytics(req, res);
      return;
    }

    // No matching route
    res.json(
      {
        success: false,
        error: 'Route not found',
        code: 'NOT_FOUND',
      },
      404
    );
  } catch (error) {
    // Fallback error handler
    res.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
        code: 'INTERNAL_ERROR',
      },
      500
    );
  }
}

