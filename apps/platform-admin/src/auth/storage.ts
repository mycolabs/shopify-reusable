export type Role = "platform_admin" | "staff" | "viewer";

export type AuthUser = {
  id: string;
  email: string;
  role: Role;
};

const TOKEN_KEY = "platform_access_token";
const USER_KEY = "platform_user";

/**
 * Get the stored access token from localStorage.
 * @returns The token string or null if not found.
 */
export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/**
 * Store the access token in localStorage.
 * @param token The token string to store.
 */
export function setStoredToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch (error) {
    console.error("Failed to store token:", error);
  }
}

/**
 * Remove the stored access token from localStorage.
 */
export function clearStoredToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch (error) {
    console.error("Failed to clear token:", error);
  }
}

/**
 * Get the stored user from localStorage.
 * Safely handles JSON parsing errors.
 * @returns The AuthUser object or null if not found or invalid.
 */
export function getStoredUser(): AuthUser | null {
  try {
    const stored = localStorage.getItem(USER_KEY);
    if (!stored) {
      return null;
    }
    const parsed = JSON.parse(stored) as AuthUser;
    // Basic validation
    if (parsed && typeof parsed.id === "string" && typeof parsed.email === "string" && parsed.role) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Store the user object in localStorage.
 * @param user The AuthUser object to store.
 */
export function setStoredUser(user: AuthUser): void {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch (error) {
    console.error("Failed to store user:", error);
  }
}

/**
 * Remove the stored user from localStorage.
 */
export function clearStoredUser(): void {
  try {
    localStorage.removeItem(USER_KEY);
  } catch (error) {
    console.error("Failed to clear user:", error);
  }
}

/**
 * Clear both token and user from localStorage.
 * Useful for logout operations.
 */
export function clearStoredAuth(): void {
  clearStoredToken();
  clearStoredUser();
}

