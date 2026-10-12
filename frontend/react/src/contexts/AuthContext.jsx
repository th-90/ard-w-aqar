import { createContext, useCallback, useContext, useRef, useState } from "react";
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
 *
 * `setUser` also accepts an updater function `(prev) => next`, applied to the
 * latest user. Prefer that form in any flow that awaits a request, so a change
 * made while it was in flight is not overwritten by a stale snapshot.
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(() => getUser());
  // Latest user, readable synchronously. Without it a writer that runs after an
  // `await` (e.g. a fetched profile landing after a concurrent role toggle)
  // would build its update from the render closure it started in and revert
  // whatever changed meanwhile.
  const userRef = useRef(user);

  const setUser = useCallback((nextUser) => {
    const resolved =
      typeof nextUser === "function" ? nextUser(userRef.current) : nextUser;
    userRef.current = resolved;
    localStorage.setItem("auth_user", JSON.stringify(resolved));
    setUserState(resolved);
  }, []);

  const refreshUser = useCallback(() => {
    const next = getUser();
    userRef.current = next;
    setUserState(next);
  }, []);

  const clearUser = useCallback(() => {
    userRef.current = {};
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