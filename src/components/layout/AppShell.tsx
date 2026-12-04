'use client'

import { useSession } from '@/hooks/use-session'
import { inicioPorRol, puedeVer } from '@/lib/nav'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

/** Layout autenticado (equivalente al (dashboard)/layout.tsx de C3) */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { usuario, cargando } = useSession()
  const esLogin = pathname === '/login'
  const segment = '/' + (pathname.split('/')[1] ?? '')

  useEffect(() => {
    if (esLogin || cargando) return
    if (!usuario) router.replace('/login')
    else if (segment === '/' || !puedeVer(usuario.rol, segment)) router.replace(inicioPorRol(usuario.rol))
  }, [esLogin, cargando, usuario, segment, router])

  if (esLogin) return <>{children}</>
  if (cargando || !usuario) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#f2f5f7]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0274be] border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="hidden w-64 shrink-0 border-r border-[#cbd2de] bg-[#eef2f7] md:block">
        <Sidebar rol={usuario.rol} className="h-full" />
      </aside>
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar usuario={usuario} />
        <main className="flex-1 overflow-y-auto bg-gray-50 p-4 md:p-6">{children}</main>
      </div>
    </div>
  )
}
