import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { TOKEN_KEY, clearToken, getToken, saveToken } from '../api/axiosClient'
import { USER_KEY, getMe } from '../services/authService'
import * as authService from '../services/authService'
import { storageGet, storageRemove, storageSet } from '../storage/storage'
import type { User } from '../types'

interface AuthContextValue {
  isAuthenticated: boolean
  loading: boolean
  user: User | null
  login: (email: string, password: string) => Promise<void>
  register: (data: Record<string, string>) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  isAuthenticated: false,
  loading: true,
  user: null,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  refresh: async () => {},
})

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<User | null>(null)

  /**
   * Sync user + token state from storage into React state.
   * Always revalidates against getMe() when a token exists; clears auth
   * state on invalid/expired tokens, and falls back to the cached user
   * when the API is unreachable (offline).
   */
  const refresh = useCallback(async () => {
    const token = getToken() ?? (await storageGet(TOKEN_KEY))

    if (!token) {
      setIsAuthenticated(false)
      setUser(null)
      return
    }

    // Ensure the in-memory axios cache is populated for request interceptors.
    await saveToken(token)

    try {
      const freshUser = await getMe()
      await storageSet(USER_KEY, JSON.stringify(freshUser))
      setUser(freshUser)
      setIsAuthenticated(true)
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response
        ?.status

      if (status === 401 || status === 403) {
        // Invalid/expired token — clear auth state gracefully.
        await clearToken()
        await storageRemove(USER_KEY)
        setIsAuthenticated(false)
        setUser(null)
        return
      }

      // Network/other failure — fall back to the cached user (offline mode).
      const cachedUser = JSON.parse((await storageGet(USER_KEY)) || '{}') as User
      if (cachedUser && cachedUser.id) {
        setUser(cachedUser)
        setIsAuthenticated(true)
      } else {
        setIsAuthenticated(false)
        setUser(null)
      }
    }
  }, [])

  // Hydrate on mount.
  useEffect(() => {
    let active = true

    const hydrate = async () => {
      try {
        if (active) await refresh()
      } catch (error) {
        await clearToken()
        await storageRemove(USER_KEY)
        if (active) {
          setIsAuthenticated(false)
          setUser(null)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    hydrate()

    return () => {
      active = false
    }
  }, [refresh])

  const login = useCallback(
    async (email: string, password: string) => {
      await authService.login({ email, password })
      await refresh()
    },
    [refresh],
  )

  const register = useCallback(async (data: Record<string, string>) => {
    await authService.register(data)
  }, [])

  const logout = useCallback(async () => {
    await authService.logout()
    setIsAuthenticated(false)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ isAuthenticated, loading, user, login, register, logout, refresh }),
    [isAuthenticated, loading, user, login, register, logout, refresh],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)