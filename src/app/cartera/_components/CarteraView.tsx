'use client'

import { FiltroCiudad } from '@/components/shared/FiltroCiudad'
import {
  Badge, buildFechaParams, Dato, Field, FilaVacia, FilasSkeleton, FilterSelect, inputCls, KpiCard, LimpiarFiltros, Paginacion,
  PeriodoPicker, SearchInput, Section, Segmentado, SidePanel, SkeletonCard, Td, Th,
} from '@/components/shared/ui'
import { Bandera } from '@/components/shared/Bandera'
import { api, apiData, apiList, getApiError, qs } from '@/lib/api'
import type { BadgeCfg } from '@/lib/constants'
import type { CasoView, EstadoFactura, FacturaView } from '@/lib/mock/server'
import { cn, formatCOP, formatDate, formatMoney, formatUSD } from '@/lib/utils'
import type { Cliente } from '@/types'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

const ESTADO: Record<EstadoFactura, BadgeCfg> = {
  PAGADA: { label: 'Pagada', bg: '#eafaf1', color: '#27ae60' },
  AL_DIA: { label: 'Al día', bg: '#e6f2fa', color: '#0274be' },
  VENCIDA: { label: 'Vencida', bg: '#fdf0ef', color: '#e74c3c' },
}

interface Resumen {
  facturado_anio: number
  recaudado_anio: number
  saldo: number
  vencido: number
  facturas_pendientes: number
  saldo_usd: number
  vencido_usd: number
  trm_actual: number
  buckets: { label: string; valor: number; facturas: number; color: string; min: number; max: number }[]
  sin_factura: CasoView[]
}

const EDAD_KEY: Record<string, string> = { '1–30 días': '1-30', '31–60 días': '31-60', '61–90 días': '61-90', '+90 días': '90+' }

export function CarteraView() {
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('')
  const [clienteId, setClienteId] = useState('')
  const [edad, setEdad] = useState('')
  const [periodo, setPeriodo] = useState('')
  const [mercado, setMercado] = useState<'' | 'CO' | 'INT'>('')
  const [ciudad, setCiudad] = useState('')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<string | null>(null)
  const [sincronizando, setSincronizando] = useState(false)
  const queryClient = useQueryClient()
  const searchParams = useSearchParams()
  useEffect(() => {
    const f = searchParams.get('factura')
    if (f) setSel(f)
  }, [searchParams])

  const { data: r } = useQuery({ queryKey: ['cartera', 'resumen', mercado, ciudad], queryFn: () => apiData<Resumen>(`/cartera/resumen${qs({ mercado, ciudad })}`) })
  const filtros = { search, estado, cliente_id: clienteId, edad, mercado, ciudad, ...buildFechaParams(periodo) }
  const { data, isLoading } = useQuery({
    queryKey: ['cartera', 'facturas', { ...filtros, page }],
    queryFn: () => apiList<FacturaView>(`/facturas${qs({ ...filtros, page, limit: 15 })}`),
    placeholderData: keepPreviousData,
  })
  const { data: clientes = [] } = useQuery({ queryKey: ['clientes', 'lista'], queryFn: () => apiData<Cliente[]>('/clientes'), staleTime: 5 * 60_000 })
  const seleccionada = data?.data.find((f) => f.id === sel)
  const { data: facSel } = useQuery({
    queryKey: ['cartera', 'factura', sel],
    queryFn: async () => (await apiList<FacturaView>(`/facturas${qs({ limit: 200 })}`)).data.find((f) => f.id === sel) ?? null,
    enabled: !!sel && !seleccionada,
  })
  const factura = seleccionada ?? facSel ?? null

  const totalBuckets = Math.max(1, r?.buckets.reduce((s, b) => s + b.valor, 0) ?? 1)
  const set = (fn: (v: string) => void) => (v: string) => { fn(v); setPage(1) }

  async function sincronizar() {
    setSincronizando(true)
    const res = await api<{ vinculadas: number; facturas: string[] }>('/siigo/sincronizar', { method: 'POST', body: '{}' })
    setSincronizando(false)
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(res.data.vinculadas ? `${res.data.vinculadas} factura(s) leída(s) de Siigo y vinculada(s): ${res.data.facturas.join(', ')}` : 'Sin facturas nuevas en Siigo')
    for (const k of ['cartera', 'alertas', 'dashboard', 'caso', 'casos', 'clientes']) queryClient.invalidateQueries({ queryKey: [k] })
  }

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {!r ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />) : (
            <>
              <KpiCard label={`Facturado ${new Date().getFullYear()}`} value={formatCOP(r.facturado_anio, true)} sub="Leído de Siigo Nube" accent="#2c4e9e" />
              <KpiCard label={`Recaudado ${new Date().getFullYear()}`} value={formatCOP(r.recaudado_anio, true)} sub={`${r.facturado_anio ? Math.round((r.recaudado_anio / r.facturado_anio) * 100) : 0}% de lo facturado`} subColor="text-[#27ae60]" accent="#27ae60" />
              <KpiCard label="Saldo por cobrar" value={formatCOP(r.saldo, true)} sub={r.saldo_usd ? `${r.facturas_pendientes} abiertas · incluye ${formatUSD(r.saldo_usd, true)} export. (equiv.)` : `${r.facturas_pendientes} facturas abiertas`} subColor="text-[#0274be]" accent="#0274be" />
              <KpiCard label="Cartera vencida" value={formatCOP(r.vencido, true)} sub={`${r.saldo ? Math.round((r.vencido / r.saldo) * 100) : 0}% del saldo${r.vencido_usd ? ` · ${formatUSD(r.vencido_usd, true)} export.` : ''}`} subColor="text-[#e74c3c]" accent="#e74c3c" />
            </>
          )}
        </div>

        {/* Edades */}
        {r && (
          <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-[#1d3461]">Cartera por edades</p>
              <p className="text-[11px] text-gray-400">Clic en un rango para filtrar</p>
            </div>
            <div className="flex h-3 overflow-hidden rounded-full bg-gray-100">
              {r.buckets.map((b) => <div key={b.label} style={{ width: `${(b.valor / totalBuckets) * 100}%`, background: b.color }} title={`${b.label}: ${formatCOP(b.valor)}`} />)}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-5">
              {r.buckets.map((b) => {
                const key = b.label === 'Al día' ? 'AL_DIA' : EDAD_KEY[b.label] ?? ''
                const activo = key === 'AL_DIA' ? estado === 'AL_DIA' : edad === key
                return (
                  <button key={b.label} onClick={() => { if (key === 'AL_DIA') { setEstado(activo ? '' : 'AL_DIA'); setEdad('') } else { setEdad(activo ? '' : key); setEstado('') } setPage(1) }} className={cn('rounded-lg border px-3 py-2 text-left transition-colors', activo ? 'border-[#0274be] bg-[#e6f2fa]' : 'border-gray-100 hover:border-gray-200')}>
                    <p className="flex items-center gap-1.5 text-[11px] text-gray-500"><span className="h-2 w-2 rounded-full" style={{ background: b.color }} />{b.label}</p>
                    <p className="text-sm font-bold text-[#1d3461]">{formatCOP(b.valor, true)}</p>
                    <p className="text-[10px] text-gray-400">{b.facturas} facturas</p>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Integración Siigo */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#0274be]/20 bg-[#e6f2fa]/50 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#1d3461]">Integración de solo lectura con Siigo Nube</p>
            <p className="text-xs text-gray-500">
              {r?.sin_factura.length ? `${r.sin_factura.length} caso(s) entregado(s) aún sin factura: ${r.sin_factura.map((c) => c.codigo).join(', ')}` : 'Todos los casos entregados tienen factura vinculada por código de caso.'}
            </p>
          </div>
          <button onClick={sincronizar} disabled={sincronizando} className="flex items-center gap-1.5 rounded-md bg-[#0274be] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#025e9a] disabled:opacity-50">
            <RefreshCw className={cn('h-3.5 w-3.5', sincronizando && 'animate-spin')} /> {sincronizando ? 'Leyendo Siigo...' : 'Sincronizar ahora'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={set(setSearch)} placeholder="Factura, cliente o caso..." />
          <Segmentado<'' | 'CO' | 'INT'> value={mercado} onChange={(v) => { setMercado(v); setPage(1) }} opciones={[{ value: '', label: 'Todas' }, { value: 'CO', label: <><Bandera pais="CO" /> COP</> }, { value: 'INT', label: 'Exportación USD / EUR' }]} />
          <FilterSelect value={estado} onChange={(v) => { setEstado(v); setEdad(''); setPage(1) }} placeholder="Todos los estados" options={Object.entries(ESTADO).map(([value, c]) => ({ value, label: c.label }))} />
          <FilterSelect value={clienteId} onChange={set(setClienteId)} placeholder="Todos los clientes" options={clientes.map((c) => ({ value: c.id, label: c.nombre }))} />
          <FiltroCiudad value={ciudad} onChange={set(setCiudad)} mercado={mercado} />
          <PeriodoPicker value={periodo} onChange={set(setPeriodo)} />
          <div className="ml-auto"><LimpiarFiltros visible={!!(estado || clienteId || edad || periodo || mercado || ciudad)} onClick={() => { setEstado(''); setClienteId(''); setEdad(''); setPeriodo(''); setMercado(''); setCiudad(''); setPage(1) }} /></div>
        </div>

        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Factura</Th><Th>Cliente</Th><Th className="hidden lg:table-cell">Caso</Th><Th className="hidden md:table-cell">Vence</Th><Th className="text-right">Valor</Th><Th className="text-right">Saldo</Th><Th>Estado</Th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {isLoading ? <FilasSkeleton columnas={7} /> : !data?.data.length ? <FilaVacia columnas={7} texto="Sin facturas" /> : data.data.map((f) => (
                  <tr key={f.id} onClick={() => setSel(f.id)} className="cursor-pointer hover:bg-gray-50/80">
                    <Td><p className="font-medium text-[#1d3461]">{f.numero}</p><p className="text-xs text-gray-400">{formatDate(f.fecha)}</p></Td>
                    <Td className="max-w-[240px]"><p className="flex items-center gap-1.5 text-gray-600"><Bandera pais={f.cliente.pais} /><span className="truncate">{f.cliente.nombre}</span></p><p className="truncate text-xs text-gray-400">{f.moneda !== 'COP' ? `Exportación · tasa ${f.trm.toLocaleString('es-CO')}` : f.cuenta_final ? `Nacional · cirugía de ${f.cuenta_final.nombre}` : 'Nacional'}</p></Td>
                    <Td className="hidden lg:table-cell"><p className="text-xs font-medium text-[#0274be]">{f.caso.codigo}</p><p className="max-w-[200px] truncate text-[11px] text-gray-400">{f.caso.producto}</p></Td>
                    <Td className="hidden whitespace-nowrap text-gray-500 md:table-cell">{formatDate(f.vence)}</Td>
                    <Td className="whitespace-nowrap text-right text-gray-600">{formatMoney(f.valor_moneda, f.moneda)}</Td>
                    <Td className={cn('whitespace-nowrap text-right font-medium', f.saldo_moneda > 0 ? 'text-[#1d3461]' : 'text-gray-300')}>{formatMoney(f.saldo_moneda, f.moneda)}{f.moneda === 'USD' && f.saldo_moneda > 0 && <p className="text-[10px] font-normal text-gray-400">≈ {formatCOP(f.saldo, true)}</p>}</Td>
                    <Td><Badge cfg={ESTADO[f.estado]} />{f.dias_vencida > 0 && <p className="mt-0.5 text-[10px] text-[#e74c3c]">{f.dias_vencida} días</p>}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.meta && <Paginacion page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} etiqueta="facturas" onChange={setPage} />}
        </div>
      </div>
      <FacturaDetalle factura={factura} onClose={() => setSel(null)} />
    </>
  )
}

function FacturaDetalle({ factura: f, onClose }: { factura: FacturaView | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [valor, setValor] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  useEffect(() => { setValor(f ? String(f.saldo_moneda) : ''); setError(undefined) }, [f?.id, f?.saldo_moneda, f])
  const usd = !!f && f.moneda !== 'COP'

  async function registrar() {
    if (!f) return
    const v = usd ? parseFloat(valor) : parseInt(valor, 10)
    if (!(v > 0)) { setError('Ingresa un valor mayor a 0'); toast.error('Ingresa un valor mayor a 0'); return }
    if (v > f.saldo_moneda) { setError('El valor supera el saldo'); toast.error('El valor supera el saldo'); return }
    setSaving(true)
    const res = await api<FacturaView>(`/facturas/${f.id}/recaudos`, { method: 'POST', body: JSON.stringify({ valor: v }) })
    setSaving(false)
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`Recibo de caja aplicado: ${formatMoney(v, f.moneda)}`)
    for (const k of ['cartera', 'alertas', 'dashboard', 'clientes', 'cliente', 'caso']) queryClient.invalidateQueries({ queryKey: [k] })
  }

  return (
    <SidePanel open={!!f} onClose={onClose} titulo={f ? `${f.numero} · ${f.cliente.nombre}` : ''} subtitulo={f ? <span className="flex items-center gap-2"><Badge cfg={ESTADO[f.estado]} />{usd && <Badge cfg={{ label: 'Exportación · USD', bg: '#e6f2fa', color: '#0274be' }} />}</span> : null}>
      {f && (
        <>
          <Section label="Factura (Siigo Nube)">
            <div className="grid grid-cols-2 gap-3">
              <Dato label="Fecha" value={formatDate(f.fecha)} />
              <Dato label="Vence" value={formatDate(f.vence)} />
              <Dato label="Valor" value={formatMoney(f.valor_moneda, f.moneda)} />
              <Dato label="Saldo" value={<span className="font-semibold">{formatMoney(f.saldo_moneda, f.moneda)}</span>} />
              {usd && <Dato label={f.moneda === 'EUR' ? 'Tasa EUR de la factura' : 'TRM de la factura'} value={formatCOP(f.trm)} />}
              {usd && <Dato label="Equivalente COP" value={`${formatCOP(f.valor)} · saldo ${formatCOP(f.saldo, true)}`} />}
              <Dato label="Cliente" value={<Link href={`/clientes/${f.cliente.id}`} className="flex items-center gap-1.5 text-[#0274be] hover:underline"><Bandera pais={f.cliente.pais} /><span className="truncate">Ver 360</span></Link>} />
              <Dato label="Caso vinculado" value={<Link href={`/casos?caso=${f.caso.id}`} className="text-[#0274be] hover:underline">{f.caso.codigo}</Link>} />
              <Dato label="Producto" value={f.caso.producto} className="col-span-2" />
            </div>
          </Section>
          <Section label={`Recibos de caja (${f.recaudos.length})`}>
            <div className="divide-y divide-gray-50 rounded-lg border border-gray-100">
              {f.recaudos.length === 0 && <p className="px-3 py-4 text-center text-xs text-gray-400">Sin recaudos</p>}
              {f.recaudos.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-3 py-2">
                  <span><span className="text-xs font-medium text-[#1d3461]">{r.recibo}</span><span className="ml-2 text-[11px] text-gray-400">{formatDate(r.fecha)}</span></span>
                  <span className="text-sm font-medium text-[#27ae60]">{formatMoney(r.valor_moneda, f.moneda)}</span>
                </div>
              ))}
            </div>
          </Section>
          {f.saldo_moneda > 0 && (
            <Section label="Aplicar recaudo">
              <p className="text-[11px] text-gray-400">En producción los recibos se leen de Siigo; aquí se simula la lectura de un recibo de caja.{usd ? ' El pago de exportación se registra en USD a la TRM de la factura.' : ''}</p>
              <Field label={`Valor recibido (${f.moneda}) *`} error={error}>
                <input value={valor} onChange={(e) => { setValor(usd ? e.target.value.replace(/[^\d.]/g, '') : e.target.value.replace(/\D/g, '')); setError(undefined) }} inputMode="decimal" className={inputCls(!!error)} />
              </Field>
              <button onClick={registrar} disabled={saving} className="w-full rounded-md bg-[#27ae60] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">{saving ? 'Aplicando...' : `Aplicar ${valor ? formatMoney(parseFloat(valor) || 0, f.moneda) : ''}`}</button>
            </Section>
          )}
        </>
      )}
    </SidePanel>
  )
}
