'use client'

import { FiltroCiudad } from '@/components/shared/FiltroCiudad'
import {
  Badge, buildFechaParams, FilaVacia, FilasSkeleton, FilterSelect, KpiDot, LimpiarFiltros, Paginacion, PeriodoPicker, SearchInput, Td, Th,
} from '@/components/shared/ui'
import { apiData, apiList, qs } from '@/lib/api'
import { ESTADO_CALIDAD, ETAPA, ETAPAS, LINEA } from '@/lib/constants'
import { Bandera } from '@/components/shared/Bandera'
import type { CasoView } from '@/lib/mock/server'
import { cn, diasEntre, formatDate } from '@/lib/utils'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { CasoDetalle } from './CasoDetalle'

interface Resumen { abiertos: number; atrasados: number; entregados_mes: number; con_calidad: number; por_etapa: Record<string, number> }

export function EtapaBadge({ caso }: { caso: Pick<CasoView, 'etapa' | 'entregado'> }) {
  if (caso.entregado) return <Badge cfg={{ label: 'Entregado', bg: '#eafaf1', color: '#27ae60' }} />
  return <Badge cfg={ETAPA[caso.etapa]} />
}

export function MiniRuta({ caso }: { caso: Pick<CasoView, 'ruta' | 'etapa' | 'entregado'> }) {
  const actual = caso.entregado ? caso.ruta.length : caso.ruta.indexOf(caso.etapa)
  return (
    <div className="flex items-center gap-0.5" title={caso.ruta.map((e) => ETAPA[e].corto).join(' → ')}>
      {caso.ruta.map((e, i) => (
        <span key={e} className={cn('h-1.5 w-4 rounded-full', i < actual ? 'bg-[#27ae60]' : i === actual ? 'bg-[#0274be]' : 'bg-gray-200')} />
      ))}
    </div>
  )
}

export function CasosView() {
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('ABIERTOS')
  const [etapa, setEtapa] = useState('')
  const [linea, setLinea] = useState('')
  const [periodo, setPeriodo] = useState('')
  const [calidad, setCalidad] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [page, setPage] = useState(1)
  const [seleccionado, setSeleccionado] = useState<string | null>(null)

  const searchParams = useSearchParams()
  useEffect(() => {
    const id = searchParams.get('caso')
    if (id) setSeleccionado(id)
  }, [searchParams])

  const { data: resumen } = useQuery({ queryKey: ['casos', 'resumen', ciudad], queryFn: () => apiData<Resumen>(`/casos/resumen${qs({ ciudad })}`) })
  const filtros = { search, estado, etapa, linea, calidad, ciudad, ...buildFechaParams(periodo) }
  const { data, isLoading } = useQuery({
    queryKey: ['casos', { ...filtros, page }],
    queryFn: () => apiList<CasoView>(`/casos${qs({ ...filtros, page, limit: 15 })}`),
    placeholderData: keepPreviousData,
  })
  const set = (fn: (v: string) => void) => (v: string) => { fn(v); setPage(1) }
  const hayFiltros = !!(etapa || linea || periodo || calidad || ciudad || estado !== 'ABIERTOS')
  const filas = data?.data ?? []

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiDot label="Casos en curso" value={resumen?.abiertos ?? '--'} dot="#0274be" />
          <KpiDot label="Atrasados vs. cirugía" value={resumen?.atrasados ?? '--'} dot="#e74c3c" />
          <KpiDot label="Entregados este mes" value={resumen?.entregados_mes ?? '--'} dot="#27ae60" />
          <KpiDot label="Con estado de calidad" value={resumen?.con_calidad ?? '--'} dot="#f39c12" />
        </div>

        {/* Embudo por etapa (clic para filtrar) */}
        <div className="grid grid-cols-3 gap-2 md:grid-cols-6">
          {ETAPAS.map((e) => {
            const n = resumen?.por_etapa[e] ?? 0
            const activo = etapa === e
            return (
              <button
                key={e}
                onClick={() => { setEtapa(activo ? '' : e); setEstado(activo ? 'ABIERTOS' : ''); setPage(1) }}
                className={cn('rounded-lg border px-3 py-2 text-left transition-colors', activo ? 'border-[#0274be] bg-[#e6f2fa]' : 'border-gray-100 bg-white hover:border-gray-200')}
              >
                <p className="text-lg font-bold" style={{ color: ETAPA[e].color }}>{n}</p>
                <p className="truncate text-[11px] text-gray-500">{ETAPA[e].label}</p>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={set(setSearch)} placeholder="Buscar caso, paciente o cliente..." />
          <FilterSelect value={estado} onChange={(v) => { setEstado(v); setEtapa(''); setPage(1) }} placeholder="Todos los casos" options={[{ value: 'ABIERTOS', label: 'En curso' }, { value: 'ATRASADOS', label: 'Atrasados' }, { value: 'ENTREGADOS', label: 'Entregados' }]} />
          <FilterSelect value={linea} onChange={set(setLinea)} placeholder="Todas las líneas" options={Object.entries(LINEA).map(([value, l]) => ({ value, label: l.label }))} />
          <FilterSelect value={calidad} onChange={set(setCalidad)} placeholder="Calidad: todos" options={[{ value: '1', label: 'Con estado de calidad' }]} />
          <FiltroCiudad value={ciudad} onChange={set(setCiudad)} />
          <PeriodoPicker value={periodo} onChange={set(setPeriodo)} />
          <div className="ml-auto">
            <LimpiarFiltros visible={hayFiltros} onClick={() => { setEstado('ABIERTOS'); setEtapa(''); setLinea(''); setPeriodo(''); setCalidad(''); setCiudad(''); setPage(1) }} />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50 bg-gray-50/60">
                  <Th>Caso</Th>
                  <Th>Paciente</Th>
                  <Th className="hidden lg:table-cell">Producto</Th>
                  <Th className="hidden 2xl:table-cell">Institución</Th>
                  <Th>Etapa</Th>
                  <Th className="hidden md:table-cell">Ruta</Th>
                  <Th className="hidden md:table-cell">Cirugía</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {isLoading ? (
                  <FilasSkeleton columnas={7} />
                ) : filas.length === 0 ? (
                  <FilaVacia columnas={7} texto="No hay casos con estos filtros" />
                ) : (
                  filas.map((c) => {
                    const dias = c.fecha_cirugia ? diasEntre(new Date().toISOString().slice(0, 10), c.fecha_cirugia) : null
                    return (
                      <tr key={c.id} onClick={() => setSeleccionado(c.id)} className="cursor-pointer transition-colors hover:bg-gray-50/80">
                        <Td className="whitespace-nowrap">
                          <p className="font-medium text-[#1d3461]">{c.codigo}</p>
                          <p className="text-xs text-gray-400">Abierto {formatDate(c.apertura)}</p>
                        </Td>
                        <Td className="max-w-[220px]">
                          <p className="truncate font-medium text-[#1d3461]" title={c.paciente.nombre}>{c.paciente.nombre}</p>
                          <p className="flex items-center gap-1 truncate text-xs text-gray-400"><Bandera pais={c.cliente.pais} className="h-2.5 w-[15px]" /><span className="truncate">{c.cliente.nombre}{c.cuenta_final && <span className="text-gray-400"> → {c.cuenta_final.nombre}</span>}</span></p>
                        </Td>
                        <Td className="hidden max-w-[240px] lg:table-cell">
                          <p className="truncate text-gray-600">{c.producto.nombre}</p>
                          <p className="text-xs" style={{ color: LINEA[c.producto.linea].color }}>{LINEA[c.producto.linea].label}</p>
                        </Td>
                        <Td className="hidden max-w-[180px] truncate text-gray-500 2xl:table-cell">{c.institucion.nombre}</Td>
                        <Td>
                          <div className="flex flex-col items-start gap-1">
                            <EtapaBadge caso={c} />
                            {c.estado_calidad && <Badge cfg={ESTADO_CALIDAD[c.estado_calidad]} />}
                            {c.quejas_abiertas > 0 && <Badge cfg={{ label: `Queja abierta${c.quejas_abiertas > 1 ? ` (${c.quejas_abiertas})` : ""}`, bg: "#fef9ee", color: "#d68910" }} />}
                          </div>
                        </Td>
                        <Td className="hidden md:table-cell"><MiniRuta caso={c} /></Td>
                        <Td className="hidden md:table-cell">
                          <p className={cn('whitespace-nowrap text-sm', c.atrasado ? 'font-semibold text-[#e74c3c]' : 'text-gray-500')}>
                            {c.atrasado && <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />}
                            {formatDate(c.fecha_cirugia)}
                          </p>
                          {!c.entregado && dias !== null && <p className="text-[11px] text-gray-400">{dias >= 0 ? `en ${dias} días` : `hace ${-dias} días`}</p>}
                        </Td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          {data?.meta && <Paginacion page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} etiqueta="casos" onChange={setPage} />}
        </div>
      </div>
      <CasoDetalle id={seleccionado} onClose={() => setSeleccionado(null)} />
    </>
  )
}
