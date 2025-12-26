import { http } from "../lib/http";

export type PlatformStats = {
  tenantsCount: number;
  activeTenantsCount: number;
  usersCount: number;
  mrr?: number;
};

export const dashboardApi = {
  getStats: (token: string) =>
    http.get<PlatformStats>("/platform/stats", { token }),
};

