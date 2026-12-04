'use client'

import { ROL_LABEL } from '@/lib/constants'
import { getDB, setSession } from '@/lib/mock/db'
import { inicioPorRol } from '@/lib/nav'
import { iniciales } from '@/lib/utils'
import type { Usuario } from '@/types'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'

const DESCRIPCION_ROL: Record<string, string> = {
  GERENCIA: 'Todo el sistema: comercial, producción, cartera y analítica',
  COMERCIAL: 'Clientes 360 por mercado, cotizaciones y listas de precios',
  PRODUCCION: 'Casos por etapas, consumos de material, inventario y equipos',
  CALIDAD: 'Liberación, trazabilidad, equipos, bitácora y estado de calidad',
  CARTERA: 'Facturas de Siigo, recaudos y cartera por edades (sin datos de pacientes)',
}

export default function LoginPage() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([])

  useEffect(() => {
    // Genera (o carga) la base de demostración en el navegador
    const db = getDB()
    const vistos = new Set<string>()
    setUsuarios(db.usuarios.filter((u) => (vistos.has(u.rol) ? false : (vistos.add(u.rol), true))))
  }, [])

  function entrar(u: Usuario) {
    setSession(u.id)
    window.location.href = inicioPorRol(u.rol)
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f2f5f7] lg:flex-row">
      {/* Panel de marca */}
      <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#1d3461] via-[#2c4e9e] to-[#0274be] px-8 py-10 text-white lg:w-[44%] lg:px-12">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#7db3e1]/20" />
        <div className="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-white/5" />
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-innmetec-blanco.png" alt="Innmetec" className="h-16 w-auto" />
        </div>
        <div className="relative my-10">
          <p className="text-3xl font-bold leading-tight md:text-4xl">Admin 360</p>
          <p className="mt-3 max-w-md text-sm text-white/80">
            Operación por casos con trazabilidad de punta a punta y seguimiento 360 de cada cliente (EPS, IPS y distribuidores), en Colombia y en los mercados de exportación.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-white/85">
            {['Clientes 360: ventas, cartera, quejas, salud y relación con cada cliente', 'Exportación a Perú, Ecuador, Rep. Dominicana, Dubái (USD) y España (EUR)', 'Batch record por etapa con lotes, equipos y personal', 'Listas de precios con versión anual (+5 %) y cartera conciliada con Siigo'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#7db3e1]" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-[11px] text-white/60">Demostración funcional · pacientes, clientes y personal simulados</p>
      </div>

      {/* Selección de rol */}
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <p className="text-xl font-bold text-[#1d3461]">Ingresar</p>
          <p className="mt-1 text-sm text-gray-500">Elige un perfil para recorrer el sistema. Cada rol ve solo los módulos que le corresponden.</p>
          <div className="mt-6 space-y-2">
            {usuarios.length === 0 &&
              Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-[68px] animate-pulse rounded-xl border border-gray-100 bg-white" />)}
            {usuarios.map((u) => (
              <button key={u.id} onClick={() => entrar(u)} className="group flex w-full items-center gap-3 rounded-xl border border-gray-100 bg-white px-4 py-3 text-left shadow-sm transition-colors hover:border-[#0274be] hover:bg-[#e6f2fa]/40">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1d3461] text-xs font-bold text-white">{iniciales(u.nombre)}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#1d3461]">
                    {ROL_LABEL[u.rol]} <span className="font-normal text-gray-400">· {u.nombre}</span>
                  </p>
                  <p className="truncate text-xs text-gray-500">{DESCRIPCION_ROL[u.rol]}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-gray-300 transition-colors group-hover:text-[#0274be]" />
              </button>
            ))}
          </div>
          <p className="mt-6 flex items-center gap-1.5 text-[11px] text-gray-400">
            <ShieldCheck className="h-3.5 w-3.5" /> Los datos de pacientes se enmascaran para roles sin autorización.
          </p>
        </div>
      </div>
    </div>
  )
}
