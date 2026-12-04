import type { DemoDB, Usuario } from '@/types'
import { DB_VERSION, generarDB } from './seed'

const DB_KEY = 'admin360-demo-db'
const SESSION_KEY = 'admin360-session'
export const SESSION_COOKIE = 'admin360_session'

let cache: DemoDB | null = null

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export function getDB(): DemoDB {
  if (cache) return cache
  const ls = storage()
  try {
    const raw = ls?.getItem(DB_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDB
      if (parsed.version === DB_VERSION) {
        cache = parsed
        return parsed
      }
    }
  } catch {
    // datos corruptos → se regeneran
  }
  cache = generarDB()
  saveDB()
  return cache
}

export function saveDB() {
  if (!cache) return
  try {
    storage()?.setItem(DB_KEY, JSON.stringify(cache))
  } catch {
    // sin persistencia (modo privado): el demo sigue funcionando en memoria
  }
}

export function resetDB(): DemoDB {
  cache = generarDB()
  saveDB()
  return cache
}

export function getSessionUser(): Usuario | null {
  try {
    const id = storage()?.getItem(SESSION_KEY)
    if (!id) return null
    return getDB().usuarios.find((u) => u.id === id) ?? null
  } catch {
    return null
  }
}

export function setSession(userId: string | null) {
  const ls = storage()
  try {
    if (userId) ls?.setItem(SESSION_KEY, userId)
    else ls?.removeItem(SESSION_KEY)
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    document.cookie = userId
      ? `${SESSION_COOKIE}=${userId}; path=/; max-age=${60 * 60 * 12}; samesite=lax`
      : `${SESSION_COOKIE}=; path=/; max-age=0`
  }
}
