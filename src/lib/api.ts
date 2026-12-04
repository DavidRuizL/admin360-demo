import type { ApiResponse, Meta } from '@/types'

/**
 * Wrapper único de acceso a datos (regla C3: nunca fetch directo en componentes).
 * En el demo resuelve contra el backend simulado en el navegador; para conectar la API real
 * basta con reemplazar el cuerpo por el fetch a `${NEXT_PUBLIC_API_URL}/v1${path}`.
 */
export async function api<T>(path: string, options?: { method?: string; body?: string }): Promise<ApiResponse<T>> {
  const { handle } = await import('@/lib/mock/server')
  // Latencia simulada para que se vean los estados de carga
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 180))
  try {
    const body = options?.body ? (JSON.parse(options.body) as Record<string, unknown>) : undefined
    return (await handle(options?.method ?? 'GET', path, body)) as ApiResponse<T>
  } catch (e) {
    console.error(e)
    return { ok: false, error: { code: 'ERROR_INTERNO', message: 'Error inesperado en el servidor de demostración' } }
  }
}

export type ApiList<T> = { ok: true; data: T[]; meta: Meta }

/** Para listados paginados: lanza si falla (React Query maneja el error) */
export async function apiList<T>(path: string): Promise<ApiList<T>> {
  const res = await api<T[]>(path)
  if (!res.ok) throw new Error(res.error.message)
  return { ok: true, data: res.data, meta: res.meta ?? { page: 1, limit: res.data.length, total: res.data.length, totalPages: 1 } }
}

/** Para lecturas simples: devuelve data o lanza */
export async function apiData<T>(path: string): Promise<T> {
  const res = await api<T>(path)
  if (!res.ok) throw new Error(res.error.message)
  return res.data
}

export function getApiError(res: ApiResponse<unknown>, fallback = 'Ocurrió un error'): string {
  return res.ok ? fallback : res.error.message || fallback
}

export function qs(params: Record<string, string | number | undefined | null | false>): string {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}
