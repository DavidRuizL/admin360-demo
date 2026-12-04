'use client'

import { apiData } from '@/lib/api'
import { ROL_LABEL } from '@/lib/constants'
import type { Alerta } from '@/lib/mock/server'
import { setSession } from '@/lib/mock/db'
import { PAGE_TITLES, puedeVer } from '@/lib/nav'
import { cn } from '@/lib/utils'
import type { Usuario } from '@/types'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { Bell, Boxes, ChevronDown, ClipboardList, Cpu, FileText, Menu, MessageSquareWarning, Plus, User, Users, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Sidebar } from './Sidebar'

const ACCESOS_RAPIDOS = [
  { label: 'Nueva cotización', href: '/cotizaciones?nuevo=1', icon: FileText, base: '/cotizaciones' },
  { label: 'Recepción de lote', href: '/inventario?nuevo=1', icon: Boxes, base: '/inventario' },
  { label: 'Nuevo equipo', href: '/equipos?nuevo=1', icon: Cpu, base: '/equipos' },
  { label: 'Nuevo cliente', href: '/clientes?nuevo=1', icon: Users, base: '/clientes' },
  { label: 'Registrar queja', href: '/quejas?nuevo=1', icon: MessageSquareWarning, base: '/quejas' },
  { label: 'Ver casos en curso', href: '/casos', icon: ClipboardList, base: '/casos' },
]

const SEV = {
  ALTA: { bg: '#fdf0ef', color: '#e74c3c' },
  MEDIA: { bg: '#fef9ee', color: '#d68910' },
  BAJA: { bg: '#e6f2fa', color: '#0274be' },
}

function useClickOutside(ref: React.RefObject<HTMLElement | null>, handler: () => void) {
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) handler()
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [ref, handler])
}

export function Topbar({ usuario }: { usuario: Usuario }) {
  const router = useRouter()
  const pathname = usePathname()
  const [nuevoOpen, setNuevoOpen] = useState(false)
  const [usuarioOpen, setUsuarioOpen] = useState(false)
  const [alertasOpen, setAlertasOpen] = useState(false)
  const [menuMovil, setMenuMovil] = useState(false)
  const nuevoRef = useRef<HTMLDivElement>(null)
  const usuarioRef = useRef<HTMLDivElement>(null)
  const alertasRef = useRef<HTMLDivElement>(null)
  useClickOutside(nuevoRef, () => setNuevoOpen(false))
  useClickOutside(usuarioRef, () => setUsuarioOpen(false))
  useClickOutside(alertasRef, () => setAlertasOpen(false))

  const { data: alertas = [] } = useQuery({ queryKey: ['alertas'], queryFn: () => apiData<Alerta[]>('/alertas'), staleTime: 30_000 })

  const segment = '/' + (pathname.split('/')[1] ?? '')
  const titulo = PAGE_TITLES[segment] ?? 'Admin 360'
  const hoy = format(new Date(), 'EEEE d MMM yyyy', { locale: es })
  const accesos = ACCESOS_RAPIDOS.filter((a) => puedeVer(usuario.rol, a.base))
  const altas = alertas.filter((a) => a.severidad === 'ALTA').length

  function salir() {
    setSession(null)
    window.location.href = '/login'
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b bg-white px-4 md:px-6">
      {/* Móvil */}
      <div className="flex items-center gap-3 md:hidden">
        <button onClick={() => setMenuMovil(true)} className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-gray-100" aria-label="Abrir menú">
          <Menu className="h-5 w-5" />
        </button>
        <span className="font-semibold text-[#1d3461]">{titulo}</span>
      </div>
      {menuMovil && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuMovil(false)} />
          <div className="absolute inset-y-0 left-0 w-64 bg-[#eef2f7] shadow-xl">
            <button onClick={() => setMenuMovil(false)} className="absolute right-2 top-3 rounded-md p-1.5 hover:bg-slate-200" aria-label="Cerrar menú">
              <X className="h-4 w-4 text-slate-500" />
            </button>
            <Sidebar rol={usuario.rol} onNavigate={() => setMenuMovil(false)} />
          </div>
        </div>
      )}

      {/* Desktop */}
      <div className="hidden md:block">
        <p className="text-lg font-bold text-[#1d3461]">{titulo}</p>
        <p className="text-xs capitalize text-gray-400">{hoy}</p>
      </div>

      <div className="flex items-center gap-2">
        {/* Alertas */}
        <div ref={alertasRef} className="relative">
          <button onClick={() => setAlertasOpen((o) => !o)} className="relative rounded-md p-2 hover:bg-gray-100" aria-label="Alertas">
            <Bell className="h-4.5 w-4.5 h-[18px] w-[18px] text-gray-500" />
            {alertas.length > 0 && (
              <span className={cn('absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white', altas ? 'bg-[#e74c3c]' : 'bg-[#f39c12]')}>
                {alertas.length}
              </span>
            )}
          </button>
          {alertasOpen && (
            <div className="absolute right-0 top-full z-50 mt-1 w-[22rem] max-w-[calc(100vw-2rem)] rounded-lg border border-gray-100 bg-white shadow-lg">
              <div className="flex items-center justify-between px-3 py-2">
                <p className="text-xs font-semibold text-[#1d3461]">Alertas activas</p>
                <span className="text-[10px] text-gray-400">{alertas.length} en total</span>
              </div>
              <div className="h-px bg-gray-100" />
              <div className="max-h-96 overflow-y-auto py-1">
                {alertas.length === 0 && <p className="px-3 py-6 text-center text-xs text-gray-400">Sin alertas</p>}
                {alertas.map((a) => (
                  <Link key={a.id} href={a.href} onClick={() => setAlertasOpen(false)} className="flex items-start gap-2 px-3 py-2 hover:bg-gray-50">
                    <span className="mt-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: SEV[a.severidad].bg, color: SEV[a.severidad].color }}>
                      {a.severidad}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-[#1d3461]">{a.titulo}</span>
                      <span className="block truncate text-[11px] text-gray-400">{a.detalle}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Creación rápida */}
        {accesos.length > 0 && (
          <div ref={nuevoRef} className="relative">
            <button onClick={() => setNuevoOpen((o) => !o)} className="flex items-center gap-1.5 rounded-md bg-[#0274be] px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-[#025e9a]">
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo</span>
            </button>
            {nuevoOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 w-52 rounded-lg border border-gray-100 bg-white py-1 shadow-lg">
                <p className="px-3 py-1.5 text-xs font-medium text-gray-400">Creación rápida</p>
                <div className="my-1 h-px bg-gray-100" />
                {accesos.map((item) => {
                  const Icon = item.icon
                  return (
                    <button key={item.href} onClick={() => { setNuevoOpen(false); router.push(item.href) }} className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
                      <Icon className="h-4 w-4 text-gray-400" />
                      {item.label}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Usuario */}
        <div ref={usuarioRef} className="relative">
          <button onClick={() => setUsuarioOpen((o) => !o)} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-gray-100">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1d3461] text-white">
              <User className="h-4 w-4" />
            </div>
            <div className="hidden text-left md:block">
              <p className="text-sm font-medium leading-none">{usuario.nombre}</p>
              <p className="text-xs text-gray-500">{ROL_LABEL[usuario.rol]}</p>
            </div>
            <ChevronDown className="h-4 w-4 text-gray-400" />
          </button>
          {usuarioOpen && (
            <div className="absolute right-0 top-full z-50 mt-1 min-w-48 rounded-lg border border-gray-100 bg-white py-1 shadow-lg">
              <p className="px-3 py-1.5 text-xs font-medium text-gray-400">{usuario.cargo}</p>
              <div className="my-1 h-px bg-gray-100" />
              <button onClick={salir} className="flex w-full items-center px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
                Cambiar de rol
              </button>
              <button onClick={salir} className="flex w-full items-center px-3 py-1.5 text-sm text-red-600 hover:bg-red-50">
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
