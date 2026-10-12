import axiosClient, { saveToken, clearToken, getToken } from "../api/axiosClient";

/**
 * Log in with email and password.
 * Saves the token and user data to localStorage.
 * Returns the raw response data.
 */
export async function login(credentials) {
  const response = await axiosClient.post("/auth/login", {
    email: credentials.email,
    password: credentials.password,
    device_name: credentials.device_name || "react-app",
  });

  const token = response.data.access_token ?? response.data.token;

  if (!token) {
    throw new Error("No access token returned from login.");
  }

  saveToken(token);

  const userData = response.data.data || response.data.user || response.data;
  localStorage.setItem("auth_user", JSON.stringify(userData));

  return response.data;
}

/**
 * Register a new user.
 * Does not auto-login (user must log in afterwards).
 */
export async function register(userData) {
  const response = await axiosClient.post("/auth/register", userData);
  return response.data;
}

/**
 * Fetch the current authenticated user's profile from the API.
 */
export async function getMe() {
  const response = await axiosClient.get("/auth/profile");
  return response.data.data;
}

/**
 * Log out the current user.
 * Revokes the token on the backend, then clears local storage.
 */
export async function logout() {
  try {
    await axiosClient.post("/auth/logout");
  } catch (error) {
    console.error("Logout request failed:", error);
  } finally {
    clearToken();
    localStorage.removeItem("auth_user");
  }
}

/**
 * Synchronous check: is there a token in localStorage?
 */
export function isLoggedIn() {
  return getToken() !== null;
}

/**
 * Get the current user object from localStorage.
 */
export function getUser() {
  return JSON.parse(localStorage.getItem("auth_user") || "{}");
}

/**
 * Toggle the current user between the 'user' and 'host' roles.
 * Refreshes the cached user so the new role propagates app-wide.
 * Returns the raw response data ({ message, data }).
 */
export async function toggleRole() {
  const response = await axiosClient.post("/auth/role/toggle");

  localStorage.setItem("auth_user", JSON.stringify(response.data.data));

  return response.data;
}

/**
 * Request a password reset link.
 * The backend deliberately returns the same response whether or not the
 * email exists, so this never reveals whether an account is registered.
 */
export async function requestPasswordReset(email) {
  const response = await axiosClient.post("/auth/password/forgot", { email });
  return response.data;
}

/**
 * Submit a new password using the token from the emailed reset link.
 * On success the backend revokes every active API token for that account,
 * so the user must sign in again with the new password.
 */
export async function resetPassword({ token, email, password, passwordConfirmation }) {
  const response = await axiosClient.post("/auth/password/reset", {
    token,
    email,
    password,
    password_confirmation: passwordConfirmation,
  });

  return response.data;
}

/**
 * Ask the backend to email a fresh verification link to the current user.
 */
export async function requestEmailVerificationLink() {
  const response = await axiosClient.post("/auth/email/verification-link");
  return response.data;
}

/**
 * Fetch the current user's profile. Deliberately does NOT persist it: it is a
 * full snapshot that may be older than a concurrent role/profile change, so the
 * caller decides what to merge (see EmailVerificationBanner).
 */
export async function refreshCurrentUser() {
  return getMe();
}