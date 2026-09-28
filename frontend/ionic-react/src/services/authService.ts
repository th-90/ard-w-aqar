import axiosClient, { clearToken, getToken, saveToken } from '../api/axiosClient'
import { storageGetSync, storageRemove, storageSet } from '../storage/storage'
import type { User } from '../types'

const USER_KEY = 'auth_user'

export { USER_KEY }

export interface LoginCredentials {
  email: string
  password: string
  device_name?: string
}

function storeUser(user: User): void {
  storageSet(USER_KEY, JSON.stringify(user))
}

function normalizeUser(data: unknown): User {
  if (data && typeof data === 'object') {
    return data as User
  }
  return {} as User
}

/**
 * Log in with email and password.
 * Saves the token and user data to storage.
 * Returns the raw response data.
 */
export async function login(credentials: LoginCredentials): Promise<unknown> {
  const response = await axiosClient.post('/auth/login', {
    email: credentials.email,
    password: credentials.password,
    device_name: credentials.device_name || 'react-app',
  })

  const token = response.data.access_token ?? response.data.token

  if (!token) {
    throw new Error('No access token returned from login.')
  }

  await saveToken(token)

  const userData = response.data.data || response.data.user || response.data
  storeUser(normalizeUser(userData))

  return response.data
}

/**
 * Register a new user.
 * Does not auto-login (user must log in afterwards).
 */
export async function register(userData: Record<string, unknown>): Promise<unknown> {
  const response = await axiosClient.post('/auth/register', userData)
  return response.data
}

/**
 * Fetch the current authenticated user's profile from the API.
 */
export async function getMe(): Promise<User> {
  const response = await axiosClient.get('/auth/profile')
  return response.data.data
}

/**
 * Log out the current user.
 * Revokes the token on the backend, then clears storage.
 */
export async function logout(): Promise<void> {
  try {
    await axiosClient.post('/auth/logout')
  } catch (error) {
    console.error('Logout request failed:', error)
  } finally {
    await clearToken()
    await storageRemove(USER_KEY)
  }
}

/**
 * Synchronous check: is there a token in storage?
 */
export function isLoggedIn(): boolean {
  return getToken() !== null
}

/**
 * Get the current user object from storage (sync).
 */
export function getUser(): User {
  try {
    return JSON.parse(storageGetSync(USER_KEY) || '{}') as User
  } catch {
    return {} as User
  }
}

/**
 * Get the current user's role slug.
 */
export function getUserRole(): string | undefined {
  return getUser().role
}

export interface PasswordResetPayload {
  token: string
  email: string
  password: string
  passwordConfirmation: string
}

/**
 * Request a password reset link.
 * The backend deliberately returns the same response whether or not the
 * email exists, so this never reveals whether an account is registered.
 */
export async function requestPasswordReset(email: string): Promise<unknown> {
  const response = await axiosClient.post('/auth/password/forgot', { email })
  return response.data
}

/**
 * Submit a new password using the token from the emailed reset link.
 * On success the backend revokes every active API token for that account,
 * so the user must sign in again with the new password.
 */
export async function resetPassword(payload: PasswordResetPayload): Promise<unknown> {
  const response = await axiosClient.post('/auth/password/reset', {
    token: payload.token,
    email: payload.email,
    password: payload.password,
    password_confirmation: payload.passwordConfirmation,
  })

  return response.data
}

/**
 * Ask the backend to email a fresh verification link to the current user.
 */
export async function requestEmailVerificationLink(): Promise<unknown> {
  const response = await axiosClient.post('/auth/email/verification-link')
  return response.data
}