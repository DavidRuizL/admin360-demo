'use client'

import { getSessionUser } from '@/lib/mock/db'
import type { Usuario } from '@/types'
import { useEffect, useState } from 'react'

/** Usuario de la sesión de demo (se lee del navegador tras montar para evitar desajustes de hidratación) */
export function useSession(): { usuario: Usuario | null; cargando: boolean } {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [cargando, setCargando] = useState(true)
  useEffect(() => {
    setUsuario(getSessionUser())
    setCargando(false)
  }, [])
  return { usuario, cargando }
}
