/**
 * Order number generation utility
 * Generates human-readable order numbers
 */

export function generateOrderNumber(tenantId: string): string {
  // Format: ORD-{tenantPrefix}-{timestamp}-{random}
  const tenantPrefix = tenantId.substring(0, 4).toUpperCase();
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  
  return `ORD-${tenantPrefix}-${timestamp}-${random}`;
}

