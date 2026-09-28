import axios from 'axios'
import { Preferences } from '@capacitor/preferences'
import { isNativePlatform, storageGetSync, storageRemove, storageSet } from '../storage/storage'

const TOKEN_KEY = 'auth_token'

export { TOKEN_KEY }

let cachedToken: string | null = null

export function getToken(): string | null {
  if (cachedToken !== null && cachedToken !== undefined) {
    return cachedToken
  }
  return storageGetSync(TOKEN_KEY)
}

export async function saveToken(token: string): Promise<void> {
  if (isNativePlatform()) {
    await Preferences.remove({ key: TOKEN_KEY })
    cachedToken = token
    return
  }

  cachedToken = token
  await storageSet(TOKEN_KEY, token)
}

export async function clearToken(): Promise<void> {
  cachedToken = null
  await storageRemove(TOKEN_KEY)
}

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

axiosClient.interceptors.request.use(
  (config) => {
    const token = getToken()

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    return config
  },
  (error) => Promise.reject(error),
)

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const currentPath = window.location?.pathname + (window.location?.search || '')
    const publicAuthPaths = [
      '/login',
      '/signup',
      '/forgot-password',
      '/reset-password',
      '/verify-email',
    ]
    const isAuthRoute = publicAuthPaths.includes(window.location?.pathname)

    const isAuthError =
      status === 401 ||
      (status === 403 &&
        typeof error?.response?.data === 'object' &&
        error?.response?.data !== null &&
        /unauthenticated|invalid token|expired|session/i.test(
          JSON.stringify(error.response.data),
        ))

    if (isAuthError && !isAuthRoute) {
      clearToken().catch(() => {})
      storageRemove('auth_user').catch(() => {})
      window.location.replace(`/login?redirect=${encodeURIComponent(currentPath)}`)
    }
    return Promise.reject(error)
  },
)

export default axiosClient