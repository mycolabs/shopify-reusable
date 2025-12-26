import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import type { Role, AuthUser } from "./storage";
import {
  getStoredToken,
  getStoredUser,
  setStoredToken,
  setStoredUser,
  clearStoredAuth,
} from "./storage";

interface AuthContextType {
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (input: { email: string; password: string }) => Promise<void>;
  logout: () => void;
  hasRole: (role: Role) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  // Restore auth state from storage on mount
  useEffect(() => {
    const storedToken = getStoredToken();
    const storedUser = getStoredUser();

    if (storedToken && storedUser) {
      setToken(storedToken);
      setUser(storedUser);
    }
  }, []);

  const isAuthenticated = token !== null && user !== null;

  /**
   * Frontend-only stub login implementation.
   * Validates email pattern and assigns platform_admin role.
   * Will be replaced with real API call in Phase F5.
   */
  const login = async (input: { email: string; password: string }): Promise<void> => {
    const { email } = input;

    // Check if email is authorized for Platform Admin access
    const isAuthorized =
      email.endsWith("@yourcompany.com") || email === "admin@example.com";

    if (!isAuthorized) {
      throw new Error("Not authorized for Platform Admin");
    }

    // Generate mock token
    const mockToken = `mock_token_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    // Create user object with platform_admin role
    const authUser: AuthUser = {
      id: `user_${Date.now()}`,
      email,
      role: "platform_admin",
    };

    // Save to storage
    setStoredToken(mockToken);
    setStoredUser(authUser);

    // Update context state
    setToken(mockToken);
    setUser(authUser);
  };

  /**
   * Logout: clear storage and reset context state.
   */
  const logout = (): void => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
  };

  /**
   * Check if the current user has a specific role.
   */
  const hasRole = (role: Role): boolean => {
    return user?.role === role;
  };

  const value: AuthContextType = {
    token,
    user,
    isAuthenticated,
    login,
    logout,
    hasRole,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Hook to access auth context.
 * Throws error if used outside AuthProvider.
 */
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

