import { http } from "../lib/http";

export type TenantStatus = "active" | "suspended";

export type Tenant = {
  id: string;
  name: string;
  status: TenantStatus;
  createdAt: string;
};

export type ListTenantsParams = {
  q?: string;
  status?: "all" | TenantStatus;
  limit?: number;
  offset?: number;
};

export type ListTenantsResponse = {
  items: Tenant[];
  total: number;
};

export const tenantsApi = {
  list: (token: string, params: ListTenantsParams = {}) =>
    http.get<ListTenantsResponse>("/platform/tenants", {
      token,
      query: {
        q: params.q ?? "",
        status: params.status ?? "all",
        limit: params.limit ?? 25,
        offset: params.offset ?? 0,
      },
    }),
  suspendTenant: (token: string, tenantId: string) =>
    http.patch<Tenant>(`/platform/tenants/${tenantId}/suspend`, undefined, { token }),
  activateTenant: (token: string, tenantId: string) =>
    http.patch<Tenant>(`/platform/tenants/${tenantId}/activate`, undefined, { token }),
};

