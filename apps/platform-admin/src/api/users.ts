import { http } from "../lib/http";

export type PlatformUserRole = "platform_admin" | "support" | "viewer";

export type PlatformUser = {
  id: string;
  email: string;
  role: PlatformUserRole;
  status: "active" | "blocked";
  createdAt: string;
};

export type ListUsersParams = {
  q?: string;
  role?: "all" | PlatformUserRole;
  status?: "all" | "active" | "blocked";
  limit?: number;
  offset?: number;
};

export type ListUsersResponse = {
  items: PlatformUser[];
  total: number;
};

export const usersApi = {
  list: (token: string, params: ListUsersParams = {}) =>
    http.get<ListUsersResponse>("/platform/users", {
      token,
      query: {
        q: params.q ?? "",
        role: params.role ?? "all",
        status: params.status ?? "all",
        limit: params.limit ?? 25,
        offset: params.offset ?? 0,
      },
    }),
  blockUser: (token: string, userId: string) =>
    http.patch<PlatformUser>(`/platform/users/${userId}/block`, undefined, { token }),
  unblockUser: (token: string, userId: string) =>
    http.patch<PlatformUser>(`/platform/users/${userId}/unblock`, undefined, { token }),
  updateUserRole: (token: string, userId: string, role: PlatformUserRole) =>
    http.patch<PlatformUser>(`/platform/users/${userId}/role`, { role }, { token }),
};

