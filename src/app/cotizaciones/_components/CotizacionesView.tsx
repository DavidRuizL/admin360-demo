'use client'

import {
  BotonPrimario, BotonSecundario, buildFechaParams, FilaVacia, FilasSkeleton, FilterSelect, KpiDot, labelPeriodo,
  LimpiarFiltros, Paginacion, PeriodoPicker, SearchInput, Td, Th, Badge,
} from '@/components/shared/ui'
import { api, apiData, apiList, qs } from '@/lib/api'
import { Bandera } from '@/components/shared/Bandera'
import { ESTADO_COTIZACION, LINEA, PAISES } from '@/lib/constants'
import { exportListado } from '@/lib/exportPdf'
import type { CotizacionView, ResumenMotivos } from '@/lib/mock/server'
import { MotivosFranja } from '@/components/shared/MotivosNoAprobacion'
import { formatCOP, formatDate, formatMoney, formatUSD } from '@/lib/utils'
import type { Cliente, Pais, Usuario } from '@/types'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { FileDown, Plus } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CotizacionDetalle } from './CotizacionDetalle'
import { NuevaCotizacionForm } from './NuevaCotizacionForm'

interface Resumen { total: number; cotizadas: number; aprobadas: number; no_aprobadas: number; valor_cotizado: number; valor_aprobado: number; valor_abierto: number; tasa_aprobacion: number; exportacion: number; valor_usd: number; motivos: ResumenMotivos }

export function CotizacionesView() {
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('')
  const [linea, setLinea] = useState('')
  const [periodo, setPeriodo] = useState('')
  const [clienteId, setClienteId] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [comercialId, setComercialId] = useState('')
  const [pais, setPais] = useState('')
  const [clienteInicial, setClienteInicial] = useState<string | undefined>()
  const [cuentaInicial, setCuentaInicial] = useState<string | undefined>()
  const [page, setPage] = useState(1)
  const [seleccionadaId, setSeleccionadaId] = useState<string | null>(null)
  const [nuevaOpen, setNuevaOpen] = useState(false)
  const [exportando, setExportando] = useState(false)

  const searchParams = useSearchParams()
  const router = useRouter()
  useEffect(() => {
    if (searchParams.get('nuevo') === '1') {
      setClienteInicial(searchParams.get('cliente') ?? undefined)
      setCuentaInicial(searchParams.get('cuenta') ?? undefined)
      setNuevaOpen(true)
      router.replace('/cotizaciones')
    }
    const id = searchParams.get('cotizacion')
    if (id) setSeleccionadaId(id)
  }, [searchParams, router])

  const filtros = { search, linea, cliente_id: clienteId, ciudad, comercial_id: comercialId, pais, ...buildFechaParams(periodo) }

  const { data: resumen } = useQuery({
    queryKey: ['cotizaciones', 'resumen', filtros],
    queryFn: () => apiData<Resumen>(`/cotizaciones/resumen${qs(filtros)}`),
    placeholderData: keepPreviousData,
  })
  const { data, isLoading } = useQuery({
    queryKey: ['cotizaciones', { ...filtros, estado, page }],
    queryFn: () => apiList<CotizacionView>(`/cotizaciones${qs({ ...filtros, estado, page, limit: 15 })}`),
    placeholderData: keepPreviousData,
  })
  const { data: clientes = [] } = useQuery({ queryKey: ['clientes', 'lista'], queryFn: () => apiData<Cliente[]>('/clientes'), staleTime: 5 * 60_000 })
  const { data: ciudades = [] } = useQuery({ queryKey: ['ciudades'], queryFn: () => apiData<string[]>('/ciudades'), staleTime: Infinity })
  const { data: usuarios = [] } = useQuery({ queryKey: ['usuarios'], queryFn: () => apiData<Usuario[]>('/usuarios'), staleTime: Infinity })

  const hayFiltros = !!(estado || linea || periodo || clienteId || ciudad || comercialId || pais)
  function limpiar() {
    setEstado(''); setLinea(''); setPeriodo(''); setClienteId(''); setCiudad(''); setComercialId(''); setPais(''); setPage(1)
  }
  const set = (fn: (v: string) => void) => (v: string) => { fn(v); setPage(1) }

  async function handleExport() {
    setExportando(true)
    const res = await api<CotizacionView[]>(`/cotizaciones${qs({ ...filtros, estado, limit: 200 })}`)
    setExportando(false)
    if (!res.ok) return toast.error('Error al exportar')
    const partes = [
      estado && `Estado: ${ESTADO_COTIZACION[estado as keyof typeof ESTADO_COTIZACION].label}`,
      linea && `Línea: ${LINEA[linea as keyof typeof LINEA].label}`,
      periodo && `Período: ${labelPeriodo(periodo)}`,
      ciudad && `Ciudad: ${ciudad}`,
      pais && `País: ${PAISES[pais as Pais].nombre}`,
      clienteId && `Cliente: ${clientes.find((c) => c.id === clienteId)?.nombre}`,
    ].filter(Boolean) as string[]
    await exportListado(
      'Cotizaciones',
      partes.join(' · ') || undefined,
      ['Número', 'Fecha', 'Paciente', 'Producto', 'Cliente', 'Ciudad', 'Valor', 'Estado'],
      res.data.map((c) => [c.numero, formatDate(c.fecha), c.paciente.nombre, c.producto.nombre, c.cuenta_final ? `${c.cliente.nombre} → ${c.cuenta_final.nombre}` : c.cliente.nombre, `${c.ciudad} (${PAISES[c.cliente.pais].corto})`, formatMoney(c.total_moneda, c.moneda), ESTADO_COTIZACION[c.estado].label]),
      'cotizaciones.pdf',
    )
  }

  const filas = data?.data ?? []
  const meta = data?.meta

  return (
    <>
      <div className="flex flex-col gap-4">
        {/* KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <KpiDot label="Cotizaciones" value={resumen?.total ?? '--'} dot="#0274be" sub={resumen ? formatCOP(resumen.valor_cotizado, true) : undefined} />
          <KpiDot label="Aprobadas" value={resumen?.aprobadas ?? '--'} dot="#27ae60" sub={resumen ? formatCOP(resumen.valor_aprobado, true) : undefined} />
          <KpiDot label="En seguimiento" value={resumen?.cotizadas ?? '--'} dot="#f39c12" sub={resumen ? formatCOP(resumen.valor_abierto, true) : undefined} />
          <KpiDot label="No aprobadas" value={resumen?.no_aprobadas ?? '--'} dot="#e74c3c" />
          <KpiDot label="Tasa de aprobación" value={resumen ? `${resumen.tasa_aprobacion}%` : '--'} dot="#2c4e9e" sub={resumen?.exportacion ? `${resumen.exportacion} export. · ${formatUSD(resumen.valor_usd, true)}` : undefined} />
        </div>

        {/* Filtros */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={set(setSearch)} placeholder="Buscar número, paciente, distribuidor o cliente final..." />
            <FilterSelect value={estado} onChange={set(setEstado)} placeholder="Todos los estados" options={Object.entries(ESTADO_COTIZACION).map(([value, c]) => ({ value, label: c.label }))} />
            <FilterSelect value={pais} onChange={set(setPais)} placeholder="Todos los países" options={(Object.keys(PAISES) as Pais[]).map((p) => ({ value: p, label: PAISES[p].nombre }))} />
            <FilterSelect value={linea} onChange={set(setLinea)} placeholder="Todas las líneas" options={Object.entries(LINEA).map(([value, c]) => ({ value, label: c.label }))} />
            <PeriodoPicker value={periodo} onChange={set(setPeriodo)} />
            <div className="ml-auto flex items-center gap-2">
              <LimpiarFiltros visible={hayFiltros} onClick={limpiar} />
              <BotonSecundario onClick={handleExport} disabled={exportando} title="Exportar PDF con los filtros actuales">
                <FileDown className="h-3.5 w-3.5" /> {exportando ? '...' : 'PDF'}
              </BotonSecundario>
              <BotonPrimario onClick={() => setNuevaOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Nueva
              </BotonPrimario>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect value={clienteId} onChange={set(setClienteId)} placeholder="Todos los clientes" options={clientes.map((c) => ({ value: c.id, label: c.nombre }))} />
            <FilterSelect value={ciudad} onChange={set(setCiudad)} placeholder="Todas las ciudades" options={ciudades.map((c) => ({ value: c, label: c }))} />
            <FilterSelect value={comercialId} onChange={set(setComercialId)} placeholder="Todos los ejecutivos" options={usuarios.filter((u) => u.rol === 'COMERCIAL').map((u) => ({ value: u.id, label: u.nombre }))} />
          </div>
        </div>

        {/* Por qué no se aprueban (respeta los filtros) */}
        {resumen?.motivos && <MotivosFranja r={resumen.motivos} />}

        {/* Tabla */}
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50 bg-gray-50/60">
                  <Th>Cotización</Th>
                  <Th>Paciente</Th>
                  <Th className="hidden lg:table-cell">Producto</Th>
                  <Th className="hidden md:table-cell">Cliente</Th>
                  <Th className="hidden 2xl:table-cell">Ciudad</Th>
                  <Th className="text-right">Valor</Th>
                  <Th>Estado</Th>
                  <Th className="hidden md:table-cell">Caso</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {isLoading ? (
                  <FilasSkeleton columnas={8} />
                ) : filas.length === 0 ? (
                  <FilaVacia columnas={8} texto="No hay cotizaciones con estos filtros" />
                ) : (
                  filas.map((c) => (
                    <tr key={c.id} onClick={() => setSeleccionadaId(c.id)} className="cursor-pointer transition-colors hover:bg-gray-50/80">
                      <Td className="whitespace-nowrap">
                        <p className="font-medium text-[#1d3461]">{c.numero}</p>
                        <p className="text-xs text-gray-400">{formatDate(c.fecha)}</p>
                      </Td>
                      <Td className="max-w-[210px]">
                        <p className="truncate font-medium text-[#1d3461]" title={c.paciente.nombre}>{c.paciente.nombre}</p>
                        <p className="truncate text-xs text-gray-400">{c.paciente.documento} · {c.paciente.edad} años</p>
                      </Td>
                      <Td className="hidden max-w-[240px] lg:table-cell">
                        <p className="truncate text-gray-600">{c.producto.nombre}</p>
                        <p className="text-xs" style={{ color: LINEA[c.producto.linea].color }}>{LINEA[c.producto.linea].label}{c.items.length > 1 ? ` · +${c.items.length - 1} ítem` : ''}</p>
                      </Td>
                      <Td className="hidden max-w-[200px] md:table-cell"><span className="flex items-center gap-1.5 text-gray-500"><Bandera pais={c.cliente.pais} /><span className="truncate">{c.cliente.nombre}{c.cuenta_final && <span className="text-gray-400"> → {c.cuenta_final.nombre}</span>}</span></span></Td>
                      <Td className="hidden whitespace-nowrap text-gray-500 2xl:table-cell">{c.ciudad}</Td>
                      <Td className="whitespace-nowrap text-right font-medium text-[#1d3461]">{formatMoney(c.total_moneda, c.moneda)}{c.moneda !== 'COP' && <p className="text-[10px] font-normal text-gray-400">≈ {formatCOP(c.total, true)}</p>}</Td>
                      <Td><Badge cfg={ESTADO_COTIZACION[c.estado]} /></Td>
                      <Td className="hidden md:table-cell">
                        {c.caso ? <span className="rounded-full bg-[#e6f2fa] px-2 py-0.5 text-xs font-medium text-[#0274be]">{c.caso.codigo}</span> : <span className="text-xs text-gray-300">—</span>}
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {meta && <Paginacion page={meta.page} totalPages={meta.totalPages} total={meta.total} etiqueta="cotizaciones" onChange={setPage} />}
        </div>
      </div>

      <CotizacionDetalle id={seleccionadaId} onClose={() => setSeleccionadaId(null)} />
      <NuevaCotizacionForm open={nuevaOpen} clienteInicial={clienteInicial} cuentaInicial={cuentaInicial} onClose={() => { setNuevaOpen(false); setClienteInicial(undefined); setCuentaInicial(undefined) }} onCreada={(id) => setSeleccionadaId(id)} />
    </>
  )
}
