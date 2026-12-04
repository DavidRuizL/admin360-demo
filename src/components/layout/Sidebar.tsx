'use client'

import { setSession } from '@/lib/mock/db'
import { NAV } from '@/lib/nav'
import { cn } from '@/lib/utils'
import type { Rol } from '@/types'
import { LogOut } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

interface SidebarProps {
  rol: Rol
  className?: string
  onNavigate?: () => void
}

export function Sidebar({ rol, className, onNavigate }: SidebarProps) {
  const pathname = usePathname()

  function handleLogout() {
    setSession(null)
    window.location.href = '/login'
  }

  return (
    <div className={cn('flex h-full flex-col', className)}>
      {/* Logo */}
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-[#cbd2de] px-4">
        {/* Isotipo con fondo transparente: se integra al color de la barra */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/isotipo-innmetec.png" alt="Innmetec" className="h-8 w-8 shrink-0 object-contain" />
        <span className="text-[15px] font-bold leading-tight text-[#1d3461]">
          Admin 360
          <br />
          <span className="text-[11px] font-medium tracking-wide text-[#2c4e9e]">Innmetec</span>
        </span>
      </div>

      {/* Navegación */}
      <nav className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {NAV.map((group) => {
          const visibles = group.items.filter((item) => item.roles.includes(rol))
          if (visibles.length === 0) return null
          return (
            <div key={group.label} className="mb-4">
              <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">{group.label}</p>
              <div className="space-y-0.5">
                {visibles.map((item) => {
                  const activo = pathname === item.href || pathname.startsWith(`${item.href}/`)
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                        activo ? 'bg-[#0274be]/10 text-[#0274be]' : 'text-slate-500 hover:bg-slate-200/70 hover:text-[#1d3461]',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      {/* Pie */}
      <div className="shrink-0 border-t border-[#cbd2de] px-3 py-2">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-[#1d3461]"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Cerrar sesión
        </button>
        <p className="mt-1 px-3 text-[10px] text-slate-400">v0.1 — Demo · datos simulados</p>
      </div>
    </div>
  )
}
