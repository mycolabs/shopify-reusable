import { http } from "../lib/http";

export type Plan = {
  id: string;
  name: string;
  priceMonthly: number;
  status: "active" | "archived";
  createdAt: string;
};

export type ListPlansResponse = {
  items: Plan[];
  total: number;
};

export const plansApi = {
  list: (token: string) =>
    http.get<ListPlansResponse>("/platform/plans", { token }),
  archivePlan: (token: string, planId: string) =>
    http.patch<Plan>(`/platform/plans/${planId}/archive`, undefined, { token }),
  restorePlan: (token: string, planId: string) =>
    http.patch<Plan>(`/platform/plans/${planId}/restore`, undefined, { token }),
};

