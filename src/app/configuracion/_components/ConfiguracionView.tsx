'use client'

import { Badge, CardShell, FilterSelect, Paginacion, Td, Th } from '@/components/shared/ui'
import { useSession } from '@/hooks/use-session'
import { api, apiData, apiList, getApiError, qs } from '@/lib/api'
import { ETAPA, ETAPAS, ROL_LABEL } from '@/lib/constants'
import { AUTORIZADOS } from '@/lib/mock/catalogo'
import { formatDate } from '@/lib/utils'
import type { Auditoria, Usuario } from '@/types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

const ACCION = {
  CREATE: { label: 'Creación', bg: '#eafaf1', color: '#27ae60' },
  UPDATE: { label: 'Cambio', bg: '#e6f2fa', color: '#0274be' },
  SYNC: { label: 'Integración', bg: '#f4effb', color: '#8e44ad' },
} as const

export function ConfiguracionView() {
  const { usuario } = useSession()
  const queryClient = useQueryClient()
  const [modulo, setModulo] = useState('')
  const [page, setPage] = useState(1)
  const [inc, setInc] = useState<string | null>(null)
  const [rec, setRec] = useState<string | null>(null)
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => apiData<{ incremento_anual: number; recargo_exportacion: number; trm_actual: number; trm_referencia: number; eur_actual: number; eur_referencia: number; generado_en: string; anio_actual: number }>('/config') })
  const { data: usuarios = [] } = useQuery({ queryKey: ['usuarios'], queryFn: () => apiData<Usuario[]>('/usuarios') })
  const { data: aud } = useQuery({ queryKey: ['auditoria', modulo, page], queryFn: () => apiList<Auditoria & { usuario: string }>(`/auditoria${qs({ modulo, page, limit: 12 })}`) })
  const valorInc = inc ?? (config ? String(Math.round(config.incremento_anual * 1000) / 10) : '')
  const esGerencia = usuario?.rol === 'GERENCIA'
  const valorRec = rec ?? (config ? String(Math.round(config.recargo_exportacion * 1000) / 10) : '')

  async function guardarRec() {
    const v = parseFloat(valorRec.replace(',', '.'))
    if (!(v >= 0 && v <= 50)) return toast.error('El recargo debe estar entre 0 % y 50 %')
    const res = await api('/config', { method: 'PATCH', body: JSON.stringify({ recargo_exportacion: v / 100 }) })
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`Lista de exportación recalculada con ${v} % de recargo`)
    setRec(null)
    queryClient.invalidateQueries()
  }

  async function guardarInc() {
    const v = parseFloat(valorInc.replace(',', '.'))
    if (!(v >= 0 && v <= 30)) return toast.error('El incremento debe estar entre 0 % y 30 %')
    const res = await api('/config', { method: 'PATCH', body: JSON.stringify({ incremento_anual: v / 100 }) })
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`Listas de precios recalculadas con ${v} % anual`)
    setInc(null)
    queryClient.invalidateQueries()
  }

  async function reiniciar() {
    if (!window.confirm('¿Restablecer los datos de demostración? Se pierden los registros hechos en esta sesión.')) return
    await api('/demo/reset', { method: 'POST', body: '{}' })
    queryClient.invalidateQueries()
    toast.success('Datos de demostración regenerados')
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CardShell title="Parámetros de listas de precios" subtitle="Configurable, no programado">
          <div className="space-y-3 p-4">
            <div className="flex items-end gap-2">
              <div>
                <label className="mb-1 block text-xs text-gray-500">Incremento anual compuesto (%)</label>
                <input value={valorInc} onChange={(e) => setInc(e.target.value)} disabled={!esGerencia} className="h-9 w-28 rounded-md border border-gray-200 px-3 text-sm outline-none focus:border-[#0274be] focus:ring-1 focus:ring-[#0274be] disabled:bg-gray-50" />
              </div>
              {esGerencia && inc !== null && <button onClick={guardarInc} className="h-9 rounded-md bg-[#0274be] px-3 text-sm font-medium text-white hover:bg-[#025e9a]">Aplicar</button>}
            </div>
            <p className="text-xs text-gray-500">Se aplica a la lista vigente {config?.anio_actual} y a las nuevas cotizaciones. Las cotizaciones emitidas conservan su precio.</p>
            <div className="flex items-end gap-2 border-t border-gray-50 pt-3">
              <div>
                <label className="mb-1 block text-xs text-gray-500">Recargo listas de exportación USD y EUR (%)</label>
                <input value={valorRec} onChange={(e) => setRec(e.target.value)} disabled={!esGerencia} className="h-9 w-28 rounded-md border border-gray-200 px-3 text-sm outline-none focus:border-[#0274be] focus:ring-1 focus:ring-[#0274be] disabled:bg-gray-50" />
              </div>
              {esGerencia && rec !== null && <button onClick={guardarRec} className="h-9 rounded-md bg-[#0274be] px-3 text-sm font-medium text-white hover:bg-[#025e9a]">Aplicar</button>}
            </div>
            <p className="text-xs text-gray-500">Cubre flete internacional, seguro y mantenimiento de registros sanitarios. TRM de referencia {config?.anio_actual}: <b>$ {config?.trm_referencia.toLocaleString('es-CO')}</b> · TRM hoy: <b>$ {config?.trm_actual.toLocaleString('es-CO')}</b> · EUR referencia: <b>$ {config?.eur_referencia.toLocaleString('es-CO')}</b> · EUR hoy: <b>$ {config?.eur_actual.toLocaleString('es-CO')}</b> (simuladas).</p>
          </div>
        </CardShell>
        <CardShell title="Datos de demostración" subtitle={config ? `Generados ${formatDate(config.generado_en.slice(0, 10))}` : undefined}>
          <div className="space-y-3 p-4">
            <p className="text-xs text-gray-500">Clientes e instituciones de Colombia vienen de la fuente comercial 2023–2024 con sus proporciones. Pacientes, especialistas, personal, contactos, distribuidores de exportación y TRM son simulados. Los precios parten de la fuente comercial 2022–2024 y se llevan al año actual. Lo que registres se guarda en este navegador.</p>
            {esGerencia && (
              <button onClick={reiniciar} className="flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
                <RotateCcw className="h-3.5 w-3.5" /> Restablecer datos
              </button>
            )}
          </div>
        </CardShell>
      </div>

      <CardShell title="Usuarios, roles y personal autorizado por proceso">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Usuario</Th><Th>Rol</Th><Th className="hidden md:table-cell">Ejecuta</Th><Th className="hidden md:table-cell">Verifica</Th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <Td><p className="font-medium text-[#1d3461]">{u.nombre}</p><p className="text-xs text-gray-400">{u.cargo}</p></Td>
                  <Td><Badge cfg={{ label: ROL_LABEL[u.rol], bg: '#e6f2fa', color: '#0274be' }} /></Td>
                  <Td className="hidden md:table-cell"><div className="flex flex-wrap gap-1">{ETAPAS.filter((e) => AUTORIZADOS[e].ejecuta.includes(u.id)).map((e) => <span key={e} className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: ETAPA[e].bg, color: ETAPA[e].color }}>{ETAPA[e].corto}</span>)}</div></Td>
                  <Td className="hidden md:table-cell"><div className="flex flex-wrap gap-1">{ETAPAS.filter((e) => AUTORIZADOS[e].verifica.includes(u.id)).map((e) => <span key={e} className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: ETAPA[e].bg, color: ETAPA[e].color }}>{ETAPA[e].corto}</span>)}</div></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardShell>

      <CardShell title="Bitácora de auditoría" subtitle="Inmutable: quién, qué módulo, qué acción y cuándo" action={<FilterSelect value={modulo} onChange={(v) => { setModulo(v); setPage(1) }} placeholder="Todos los módulos" options={['Cotizaciones', 'Casos', 'Producción', 'Calidad', 'Inventario', 'Equipos', 'Cartera', 'Integración Siigo', 'Clientes', 'Configuración'].map((m) => ({ value: m, label: m }))} />}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Fecha</Th><Th>Usuario</Th><Th className="hidden md:table-cell">Módulo</Th><Th>Acción</Th><Th>Detalle</Th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {aud?.data.map((a) => (
                <tr key={a.id}>
                  <Td className="whitespace-nowrap text-xs text-gray-500">{formatDate(a.fecha.slice(0, 10))} {a.fecha.slice(11, 16)}</Td>
                  <Td className="whitespace-nowrap text-xs text-[#1d3461]">{a.usuario}</Td>
                  <Td className="hidden text-xs text-gray-500 md:table-cell">{a.modulo}</Td>
                  <Td><Badge cfg={ACCION[a.accion as keyof typeof ACCION] ?? { label: a.accion, bg: '#f1f2f6', color: '#636e72' }} /></Td>
                  <Td className="text-xs text-gray-600">{a.detalle}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {aud?.meta && <Paginacion page={aud.meta.page} totalPages={aud.meta.totalPages} total={aud.meta.total} etiqueta="registros" onChange={setPage} />}
      </CardShell>
    </div>
  )
}
