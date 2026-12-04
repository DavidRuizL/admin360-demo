'use client'

import { Badge, CardShell, Dato, Td, Th } from '@/components/shared/ui'
import { apiData, qs } from '@/lib/api'
import { ETAPA } from '@/lib/constants'
import type { CasoDetalle, EstadoLote, PacienteView } from '@/lib/mock/server'
import { formatDate, formatNum } from '@/lib/utils'
import type { Lote } from '@/types'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Boxes, ClipboardList, Search } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ESTADO_LOTE } from '../../inventario/_components/InventarioView'

interface Busqueda {
  lotes: { id: string; codigo: string; material: string; certificado: string; estado: EstadoLote }[]
  casos: { id: string; codigo: string; paciente: string; producto: string }[]
}
interface TrazaLote {
  lote: Lote & { material: string; estado: EstadoLote }
  usos: { caso_id: string; caso: string; fecha: string; gramos: number; paciente: PacienteView; producto: string; cliente: string; institucion: string; entregado: boolean }[]
}

export function TrazabilidadView() {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<{ tipo: 'lote' | 'caso'; id: string } | null>(null)
  const searchParams = useSearchParams()
  useEffect(() => {
    const l = searchParams.get('lote')
    const c = searchParams.get('caso')
    if (l) setSel({ tipo: 'lote', id: l })
    else if (c) setSel({ tipo: 'caso', id: c })
  }, [searchParams])

  const { data: res, isFetching } = useQuery({ queryKey: ['trazabilidad', 'buscar', q], queryFn: () => apiData<Busqueda>(`/trazabilidad/buscar${qs({ q })}`), enabled: q.trim().length >= 2 })
  const { data: traza } = useQuery({ queryKey: ['trazabilidad', 'lote', sel?.id], queryFn: () => apiData<TrazaLote>(`/trazabilidad/lote/${sel?.id}`), enabled: sel?.tipo === 'lote' })
  const { data: caso } = useQuery({ queryKey: ['caso', sel?.id], queryFn: () => apiData<CasoDetalle>(`/casos/${sel?.id}`), enabled: sel?.tipo === 'caso' })

  const pacientesUnicos = traza ? new Set(traza.usos.map((u) => u.paciente.id)).size : 0

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <p className="text-sm font-semibold text-[#1d3461]">Consulta de trazabilidad</p>
        <p className="text-xs text-gray-400">Hacia adelante: lote → casos y pacientes (clave ante una alerta o retiro de producto). Hacia atrás: caso → lotes, equipos, condiciones y personas.</p>
        <div className="relative mt-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escribe un lote (PK-…), certificado (CoA-…), caso (INN-…), paciente o documento" className="h-10 w-full rounded-lg border border-gray-200 pl-9 pr-3 text-sm outline-none focus:border-[#0274be] focus:ring-1 focus:ring-[#0274be]" />
        </div>
        {q.trim().length >= 2 && (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400"><Boxes className="h-3 w-3" /> Lotes</p>
              {isFetching && !res ? <div className="h-8 animate-pulse rounded bg-gray-100" /> : res?.lotes.length ? res.lotes.map((l) => (
                <button key={l.id} onClick={() => setSel({ tipo: 'lote', id: l.id })} className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-gray-50">
                  <span className="min-w-0"><span className="block text-xs font-medium text-[#1d3461]">{l.codigo} · <span className="font-mono font-normal text-gray-500">{l.certificado}</span></span><span className="block truncate text-[11px] text-gray-400">{l.material}</span></span>
                  <Badge cfg={ESTADO_LOTE[l.estado]} />
                </button>
              )) : <p className="px-2 text-xs text-gray-400">Sin lotes</p>}
            </div>
            <div>
              <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400"><ClipboardList className="h-3 w-3" /> Casos</p>
              {isFetching && !res ? <div className="h-8 animate-pulse rounded bg-gray-100" /> : res?.casos.length ? res.casos.map((c) => (
                <button key={c.id} onClick={() => setSel({ tipo: 'caso', id: c.id })} className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-gray-50">
                  <span className="block text-xs font-medium text-[#1d3461]">{c.codigo} · {c.paciente}</span>
                  <span className="block truncate text-[11px] text-gray-400">{c.producto}</span>
                </button>
              )) : <p className="px-2 text-xs text-gray-400">Sin casos</p>}
            </div>
          </div>
        )}
      </div>

      {!sel && (
        <div className="rounded-xl border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-400">
          Busca un lote o un caso para ver su trazabilidad. Prueba con <button onClick={() => setQ('PK-')} className="font-medium text-[#0274be] hover:underline">PK-</button> (lotes de PEEK) o <button onClick={() => setQ('INN-')} className="font-medium text-[#0274be] hover:underline">INN-</button>.
        </div>
      )}

      {sel?.tipo === 'lote' && traza && (
        <CardShell title={`Hacia adelante · lote ${traza.lote.codigo}`} subtitle={traza.lote.material} action={<Badge cfg={ESTADO_LOTE[traza.lote.estado]} />}>
          <div className="grid grid-cols-2 gap-3 border-b border-gray-50 p-4 md:grid-cols-6">
            <Dato label="Proveedor" value={traza.lote.proveedor} className="col-span-2" />
            <Dato label="Certificado" value={<span className="font-mono text-xs">{traza.lote.certificado}</span>} />
            <Dato label="Recepción" value={formatDate(traza.lote.recepcion)} />
            <Dato label="Vencimiento" value={formatDate(traza.lote.vencimiento)} />
            <Dato label="Consumido" value={`${formatNum(traza.lote.gramos_iniciales - traza.lote.gramos_disponibles)} de ${formatNum(traza.lote.gramos_iniciales)} g`} />
          </div>
          <div className="flex items-center gap-2 bg-[#e6f2fa]/50 px-4 py-2 text-xs text-[#0274be]">
            <ArrowRight className="h-3.5 w-3.5" /> Usado en <b>{traza.usos.length}</b> caso(s) de <b>{pacientesUnicos}</b> paciente(s)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Caso</Th><Th>Paciente</Th><Th className="hidden md:table-cell">Producto</Th><Th className="hidden lg:table-cell">Institución</Th><Th className="text-right">Gramos</Th><Th>Fecha</Th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {traza.usos.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-gray-400">Este lote aún no se ha consumido</td></tr>}
                {traza.usos.map((u, i) => (
                  <tr key={i} className="hover:bg-gray-50/80">
                    <Td><button onClick={() => setSel({ tipo: 'caso', id: u.caso_id })} className="font-medium text-[#0274be] hover:underline">{u.caso}</button></Td>
                    <Td><p className="text-[#1d3461]">{u.paciente.nombre}</p><p className="text-xs text-gray-400">{u.paciente.documento}</p></Td>
                    <Td className="hidden max-w-[240px] truncate text-gray-600 md:table-cell">{u.producto}</Td>
                    <Td className="hidden text-gray-500 lg:table-cell">{u.institucion}</Td>
                    <Td className="text-right font-medium text-[#1d3461]">{formatNum(u.gramos)} g</Td>
                    <Td className="whitespace-nowrap text-gray-500">{formatDate(u.fecha.slice(0, 10))}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardShell>
      )}

      {sel?.tipo === 'caso' && caso && (
        <CardShell title={`Hacia atrás · caso ${caso.codigo}`} subtitle={`${caso.paciente.nombre} · ${caso.producto.nombre}`} action={<Link href={`/casos?caso=${caso.id}`} className="text-xs font-medium text-[#0274be] hover:underline">Abrir batch record</Link>}>
          <div className="flex items-center gap-2 bg-[#e6f2fa]/50 px-4 py-2 text-xs text-[#0274be]"><ArrowLeft className="h-3.5 w-3.5" /> Etapas, equipos, personas y lotes con los que se fabricó</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Etapa</Th><Th className="hidden md:table-cell">Fecha</Th><Th>Equipo</Th><Th className="hidden lg:table-cell">Ejecuta / verifica</Th><Th>Lotes</Th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {caso.registros.map((r) => (
                  <tr key={r.etapa}>
                    <Td><Badge cfg={ETAPA[r.etapa]} /></Td>
                    <Td className="hidden whitespace-nowrap text-gray-500 md:table-cell">{formatDate(r.fin.slice(0, 10))}</Td>
                    <Td className="text-gray-600">{r.equipo ? <Link href={`/equipos?equipo=${r.equipo.id}`} className="text-[#0274be] hover:underline">{r.equipo.codigo}</Link> : '—'}</Td>
                    <Td className="hidden text-xs text-gray-500 lg:table-cell">{r.ejecuta}<br />{r.verifica}</Td>
                    <Td>{r.consumos.length ? r.consumos.map((k) => <button key={k.lote_id} onClick={() => setSel({ tipo: 'lote', id: k.lote_id })} className="mr-1 rounded-full bg-[#e6f2fa] px-2 py-0.5 text-[11px] font-medium text-[#0274be] hover:bg-[#d4e9f7]">{k.lote} · {formatNum(k.gramos)} g</button>) : <span className="text-xs text-gray-300">—</span>}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardShell>
      )}
    </div>
  )
}
