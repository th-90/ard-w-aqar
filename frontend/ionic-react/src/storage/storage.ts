import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'

const memoryCache = new Map<string, string>()

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform()
}

export function storageGetSync(key: string): string | null {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) ?? null
  }

  try {
    if (isNativePlatform()) {
      return null
    }
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export async function storageGet(key: string): Promise<string | null> {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) ?? null
  }

  try {
    if (isNativePlatform()) {
      const { value } = await Preferences.get({ key })
      return value
    }
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export async function storageSet(key: string, value: string): Promise<void> {
  memoryCache.set(key, value)

  try {
    if (isNativePlatform()) {
      await Preferences.set({ key, value })
    } else {
      window.localStorage.setItem(key, value)
    }
  } catch {
    // Best-effort persistence; the memory cache still serves sync reads.
  }
}

export async function storageRemove(key: string): Promise<void> {
  memoryCache.delete(key)

  try {
    if (isNativePlatform()) {
      await Preferences.remove({ key })
    } else {
      window.localStorage.removeItem(key)
    }
  } catch {
    // Best-effort; the memory cache is already cleared.
  }
}