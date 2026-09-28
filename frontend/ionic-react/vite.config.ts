import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function isLocalDevelopmentHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')

  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return true
  }

  const octets = host.split('.').map(Number)
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false
  }

  return (
    octets[0] === 10 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168)
  )
}

function isSameOriginPath(value: string): boolean {
  return (
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    Array.from(value).every((character) => {
      const code = character.charCodeAt(0)
      return code >= 32 && code !== 127
    })
  )
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.')
  const apiUrl = env.VITE_API_URL?.trim() || '/api'
  const sameOriginPath = isSameOriginPath(apiUrl)
  const isDevelopment = mode === 'development' || mode === 'android-debug'
  const isAndroidProduction = mode === 'android-production'
  let parsedApiUrl: URL | null = null

  if (!sameOriginPath) {
    try {
      parsedApiUrl = new URL(apiUrl)
    } catch {
      throw new Error('VITE_API_URL must be a same-origin path or an HTTP(S) URL.')
    }

    if (!['http:', 'https:'].includes(parsedApiUrl.protocol)) {
      throw new Error('VITE_API_URL must use HTTP or HTTPS.')
    }

    if (parsedApiUrl.username || parsedApiUrl.password) {
      throw new Error('VITE_API_URL must not contain embedded credentials.')
    }

    if (parsedApiUrl.protocol === 'http:' && (!isDevelopment || !isLocalDevelopmentHost(parsedApiUrl.hostname))) {
      throw new Error('Production builds cannot use an HTTP VITE_API_URL.')
    }
  }

  if (isAndroidProduction && (!parsedApiUrl || parsedApiUrl.protocol !== 'https:')) {
    throw new Error('Android production builds require an absolute HTTPS VITE_API_URL.')
  }

  return {
    plugins: [react()],
    server: {
      host: true,
      port: 8100,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
        '/storage': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
      },
    },
  }
})
