import { createContext, useCallback, useContext, useState } from "react";
import { getUser } from "../services/authService";

/**
 * AuthContext — the single source of truth for the signed-in user.
 *
 * Previously every component read `localStorage.getItem("auth_user")` during
 * render, so a role change (host toggle) did not propagate until a page
 * navigation remounted the readers. `setUser` writes localStorage AND updates
 * context state, so all consumers re-render instantly.
 *
 * `refreshUser` re-reads localStorage — call it after a flow that writes the
 * user there directly (login, social callback). `clearUser` drops the user on
 * logout.
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(() => getUser());

  const setUser = useCallback((nextUser) => {
    localStorage.setItem("auth_user", JSON.stringify(nextUser));
    setUserState(nextUser);
  }, []);

  const refreshUser = useCallback(() => {
    setUserState(getUser());
  }, []);

  const clearUser = useCallback(() => {
    localStorage.removeItem("auth_user");
    setUserState({});
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, refreshUser, clearUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}