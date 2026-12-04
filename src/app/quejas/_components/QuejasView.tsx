'use client'

import { FiltroCiudad } from '@/components/shared/FiltroCiudad'
import { Bandera } from '@/components/shared/Bandera'
import { SearchSelect } from '@/components/shared/SearchSelect'
import {
  Badge, Barra, BotonCancelar, BotonGuardar, BotonPrimario, buildFechaParams, CardShell, Chips, Dato, Field, FilaVacia, FilasSkeleton,
  FilterSelect, inputCls, KpiDot, LimpiarFiltros, Modal, Paginacion, PeriodoPicker, SearchInput, Section, Segmentado, SidePanel, Td, Th,
} from '@/components/shared/ui'
import { api, apiData, apiList, getApiError, qs } from '@/lib/api'
import { CANAL_QUEJA, CHART, ESTADO_QUEJA, ESTADOS_QUEJA, MESES, PAISES, SEVERIDAD_QUEJA, TIPO_QUEJA } from '@/lib/constants'
import type { CasoView, ClienteView, QuejaDetalle, QuejaView, SlaQueja } from '@/lib/mock/server'
import { cn, formatDate } from '@/lib/utils'
import type { CanalQueja, Pais, SeveridadQueja, TipoQueja, Usuario } from '@/types'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Plus, ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'

interface Resumen {
  abiertas: number
  criticas_abiertas: number
  vencidas: number
  sin_acuse: number
  reportes_pendientes: number
  recibidas_12m: number
  cierre_promedio: number | null
  cumplimiento_sla: number | null
  satisfaccion: number | null
  por_tipo: { tipo: TipoQueja; n: number }[]
  por_cliente: { id: string; nombre: string; pais: Pais; n: number; abiertas: number }[]
  serie: { mes: string; recibidas: number; cerradas: number }[]
}

type Mercado = '' | 'CO' | 'INT'

const mesCorto = (m: string) => `${(MESES[parseInt(m.slice(5), 10) - 1] ?? '').slice(0, 3)}`

export const SLA_CFG: Record<SlaQueja, { label: string; bg: string; color: string }> = {
  EN_TIEMPO: { label: 'En plazo', bg: '#eafaf1', color: '#27ae60' },
  POR_VENCER: { label: 'Por vencer', bg: '#fef9ee', color: '#d68910' },
  VENCIDA: { label: 'Fuera de plazo', bg: '#fdf0ef', color: '#e74c3c' },
  CUMPLIDA: { label: 'Cerrada en plazo', bg: '#eafaf1', color: '#27ae60' },
  INCUMPLIDA: { label: 'Cerrada fuera de plazo', bg: '#fef9ee', color: '#d68910' },
}

export function QuejasView() {
  const [search, setSearch] = useState('')
  const [mercado, setMercado] = useState<Mercado>('')
  const [estado, setEstado] = useState('ABIERTAS')
  const [tipo, setTipo] = useState('')
  const [severidad, setSeveridad] = useState('')
  const [clienteId, setClienteId] = useState('')
  const [periodo, setPeriodo] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<string | null>(null)
  const [nuevaOpen, setNuevaOpen] = useState(false)
  const [inicial, setInicial] = useState<{ cliente?: string | undefined; caso?: string | undefined }>({})
  const searchParams = useSearchParams()
  const router = useRouter()

  useEffect(() => {
    if (searchParams.get('nuevo') === '1') {
      setInicial({ cliente: searchParams.get('cliente') ?? undefined, caso: searchParams.get('caso') ?? undefined })
      setNuevaOpen(true)
      router.replace('/quejas')
    }
    const q = searchParams.get('queja')
    if (q) setSel(q)
  }, [searchParams, router])

  const filtros = { search, mercado, estado, tipo, severidad, cliente_id: clienteId, ciudad, ...buildFechaParams(periodo) }
  const { data: r } = useQuery({ queryKey: ['quejas', 'resumen', mercado, ciudad], queryFn: () => apiData<Resumen>(`/quejas/resumen${qs({ mercado, ciudad })}`) })
  const { data, isLoading } = useQuery({ queryKey: ['quejas', 'lista', { ...filtros, page }], queryFn: () => apiList<QuejaView>(`/quejas${qs({ ...filtros, page, limit: 15 })}`), placeholderData: keepPreviousData })
  const { data: clientes = [] } = useQuery({ queryKey: ['clientes', 'lista'], queryFn: () => apiData<ClienteView[]>('/clientes'), staleTime: 5 * 60_000 })

  const set = (fn: (v: string) => void) => (v: string) => { fn(v); setPage(1) }
  const hayFiltros = !!(mercado || estado !== 'ABIERTAS' || tipo || severidad || clienteId || periodo || ciudad)
  const maxTipo = Math.max(1, ...(r?.por_tipo.map((x) => x.n) ?? [1]))

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <KpiDot label="Abiertas" value={r?.abiertas ?? '--'} dot="#e74c3c" sub={r ? `${r.criticas_abiertas} críticas` : undefined} />
          <KpiDot label="Fuera de plazo" value={r?.vencidas ?? '--'} dot="#e67e22" sub={r ? `${r.sin_acuse} sin acuse` : undefined} />
          <KpiDot label="Cumplimiento de plazo" value={r?.cumplimiento_sla !== null && r ? `${r.cumplimiento_sla}%` : '--'} dot="#27ae60" sub="cerradas 12 m" />
          <KpiDot label="Tiempo de cierre" value={r?.cierre_promedio !== null && r ? `${r.cierre_promedio} días` : '--'} dot="#0274be" sub="promedio 12 m" />
          <KpiDot label="Satisfacción" value={r?.satisfaccion !== null && r ? `${r.satisfaccion.toLocaleString('es-CO')} / 5` : '--'} dot="#2c4e9e" sub="respuesta al cliente" />
        </div>

        {r && r.reportes_pendientes > 0 && (
          <button onClick={() => { setEstado('ABIERTAS'); setSeveridad('CRITICA'); setPage(1) }} className="flex items-center gap-2 rounded-xl border border-red-200 bg-[#fdf0ef] px-4 py-2.5 text-left text-sm text-[#c0392b] hover:bg-red-50">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span><b>{r.reportes_pendientes} posible(s) evento(s) adverso(s) sin reportar</b> a la autoridad sanitaria. Tecnovigilancia exige reportar dentro de las 72 horas.</span>
          </button>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <CardShell title="Recibidas y cerradas" subtitle="Últimos 12 meses" className="lg:col-span-2">
            <div className="h-44 p-2">
              {r && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={r.serie} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f2f5" vertical={false} />
                    <XAxis dataKey="mes" tickFormatter={mesCorto} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} labelFormatter={(l: string) => mesCorto(l)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                    <Bar dataKey="recibidas" name="Recibidas" fill={CHART.rojo} radius={[3, 3, 0, 0]} maxBarSize={16} />
                    <Bar dataKey="cerradas" name="Cerradas" fill={CHART.verde} radius={[3, 3, 0, 0]} maxBarSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardShell>
          <CardShell title="Por tipo y por cliente" subtitle={r ? `${r.recibidas_12m} quejas en 12 meses` : undefined}>
            <div className="space-y-2 px-4 pt-3">
              {r?.por_tipo.map((t) => (
                <button key={t.tipo} onClick={() => { setTipo(tipo === t.tipo ? '' : t.tipo); setPage(1) }} className="flex w-full items-center gap-3">
                  <span className={cn('w-20 text-right text-xs', tipo === t.tipo ? 'font-semibold text-[#0274be]' : 'text-gray-500')}>{TIPO_QUEJA[t.tipo].label}</span>
                  <Barra valor={t.n} max={maxTipo} color={TIPO_QUEJA[t.tipo].color} />
                  <span className="w-5 text-right text-xs font-medium text-[#1d3461]">{t.n}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 divide-y divide-gray-50 border-t border-gray-50">
              {r?.por_cliente.slice(0, 3).map((c) => (
                <Link key={c.id} href={`/clientes/${c.id}`} className="flex items-center gap-2 px-4 py-1.5 text-xs hover:bg-gray-50">
                  <Bandera pais={c.pais} />
                  <span className="min-w-0 flex-1 truncate text-gray-600">{c.nombre}</span>
                  <span className="text-gray-400">{c.n}{c.abiertas ? <span className="text-[#e74c3c]"> · {c.abiertas} abiertas</span> : ''}</span>
                </Link>
              ))}
            </div>
          </CardShell>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={set(setSearch)} placeholder="Código, cliente, caso o texto..." />
            <Segmentado<Mercado> value={mercado} onChange={(v) => { setMercado(v); setPage(1) }} opciones={[{ value: '', label: 'Todos' }, { value: 'CO', label: <><Bandera pais="CO" /> Colombia</> }, { value: 'INT', label: 'Internacional' }]} />
            <FilterSelect value={estado} onChange={set(setEstado)} placeholder="Todos los estados" options={[{ value: 'ABIERTAS', label: 'Abiertas' }, ...ESTADOS_QUEJA.map((e) => ({ value: e, label: ESTADO_QUEJA[e].label }))]} />
            <div className="ml-auto flex items-center gap-2">
              <LimpiarFiltros visible={hayFiltros} onClick={() => { setMercado(''); setEstado('ABIERTAS'); setTipo(''); setSeveridad(''); setClienteId(''); setPeriodo(''); setCiudad(''); setPage(1) }} />
              <BotonPrimario onClick={() => { setInicial({}); setNuevaOpen(true) }}><Plus className="h-3.5 w-3.5" /> Registrar queja</BotonPrimario>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect value={tipo} onChange={set(setTipo)} placeholder="Todos los tipos" options={Object.entries(TIPO_QUEJA).map(([value, t]) => ({ value, label: t.label }))} />
            <FilterSelect value={severidad} onChange={set(setSeveridad)} placeholder="Toda severidad" options={Object.entries(SEVERIDAD_QUEJA).map(([value, s]) => ({ value, label: s.label }))} />
            <FilterSelect value={clienteId} onChange={set(setClienteId)} placeholder="Todos los clientes" options={clientes.map((c) => ({ value: c.id, label: c.nombre }))} />
            <FiltroCiudad value={ciudad} onChange={set(setCiudad)} mercado={mercado} />
            <PeriodoPicker value={periodo} onChange={set(setPeriodo)} />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50 bg-gray-50/60">
                  <Th>Queja</Th><Th>Cliente</Th><Th className="hidden lg:table-cell">Descripción</Th><Th>Severidad</Th><Th>Estado</Th><Th className="hidden md:table-cell">Plazo</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {isLoading ? <FilasSkeleton columnas={6} /> : !data?.data.length ? <FilaVacia columnas={6} texto="Sin quejas con estos filtros" /> : data.data.map((x) => (
                  <tr key={x.id} onClick={() => setSel(x.id)} className="cursor-pointer hover:bg-gray-50/80">
                    <Td className="whitespace-nowrap">
                      <p className="flex items-center gap-1.5 font-medium text-[#1d3461]">{x.codigo}{x.evento_adverso && <ShieldAlert className="h-3.5 w-3.5 text-[#e74c3c]" />}</p>
                      <p className="text-xs text-gray-400">{formatDate(x.fecha)}</p>
                    </Td>
                    <Td className="max-w-[220px]">
                      <p className="flex items-center gap-1.5 text-gray-600"><Bandera pais={x.cliente.pais} /><span className="truncate">{x.cliente.nombre}{x.cuenta_final && <span className="text-gray-400"> → {x.cuenta_final.nombre}</span>}</span></p>
                      <p className="truncate text-xs text-gray-400">{x.caso ? x.caso.codigo : 'Sin caso'} · {CANAL_QUEJA[x.canal].toLowerCase()}</p>
                    </Td>
                    <Td className="hidden max-w-[340px] lg:table-cell">
                      <p className="text-xs font-medium" style={{ color: TIPO_QUEJA[x.tipo].color }}>{TIPO_QUEJA[x.tipo].label}</p>
                      <p className="truncate text-gray-600" title={x.descripcion}>{x.descripcion}</p>
                    </Td>
                    <Td><Badge cfg={SEVERIDAD_QUEJA[x.severidad]} /></Td>
                    <Td><Badge cfg={ESTADO_QUEJA[x.estado]} /><p className="mt-0.5 truncate text-[10px] text-gray-400">{x.responsable}</p></Td>
                    <Td className="hidden whitespace-nowrap md:table-cell">
                      <Badge cfg={SLA_CFG[x.sla]} />
                      <p className="mt-0.5 text-[10px] text-gray-400">{x.estado === 'CERRADA' ? `cerrada en ${x.dias} d` : `${x.dias} d · límite ${formatDate(x.limite, 'dd MMM')}`}</p>
                      {x.acuse_vencido && <p className="text-[10px] font-medium text-[#e74c3c]">sin acuse</p>}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.meta && <Paginacion page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} etiqueta="quejas" onChange={setPage} />}
        </div>
      </div>

      <DetalleQueja id={sel} onClose={() => setSel(null)} />
      <NuevaQueja open={nuevaOpen} inicial={inicial} onClose={() => setNuevaOpen(false)} onCreada={(id) => setSel(id)} />
    </>
  )
}

// ── Detalle y gestión ───────────────────────────────────────────────────────
const FORM_AV = { responsable_id: '', nota: '', investigacion: '', causa_raiz: '', accion_correctiva: '', respuesta_cliente: '', satisfaccion: '' }
type ErrAv = Partial<Record<keyof typeof FORM_AV | 'reporte', string>>

function DetalleQueja({ id, onClose }: { id: string | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(FORM_AV)
  const [errors, setErrors] = useState<ErrAv>({})
  const [saving, setSaving] = useState(false)
  const [nota, setNota] = useState('')
  const [reporte, setReporte] = useState('')
  const { data: q } = useQuery({ queryKey: ['queja', id], queryFn: () => apiData<QuejaDetalle>(`/quejas/${id}`), enabled: !!id })
  const { data: usuarios = [] } = useQuery({ queryKey: ['usuarios'], queryFn: () => apiData<Usuario[]>('/usuarios'), staleTime: Infinity })

  useEffect(() => { setForm({ ...FORM_AV, responsable_id: q?.responsable_id ?? '' }); setErrors({}); setNota(''); setReporte('') }, [q?.id, q?.estado, q?.responsable_id])

  function set(k: keyof typeof FORM_AV, v: string) {
    setForm((p) => ({ ...p, [k]: v }))
    if (errors[k]) setErrors((p) => { const n = { ...p }; delete n[k]; return n })
  }
  function refrescar() {
    for (const k of ['quejas', 'queja', 'alertas', 'dashboard', 'cliente', 'clientes', 'caso', 'casos']) queryClient.invalidateQueries({ queryKey: [k] })
  }
  async function post(path: string, body: Record<string, unknown>, ok: string) {
    setSaving(true)
    const res = await api<QuejaDetalle>(`/quejas/${id}/${path}`, { method: 'POST', body: JSON.stringify(body) })
    setSaving(false)
    if (!res.ok) { toast.error(getApiError(res)); return false }
    toast.success(ok)
    refrescar()
    return true
  }

  async function avanzar() {
    if (!q) return
    const e: ErrAv = {}
    if (q.estado === 'EN_INVESTIGACION') {
      if (form.investigacion.trim().length < 15) e.investigacion = 'Describe la investigación (mínimo 15 caracteres)'
      if (form.causa_raiz.trim().length < 10) e.causa_raiz = 'Indica la causa raíz'
      if (q.reporte_pendiente) e.reporte = 'Registra primero el reporte a la autoridad'
    }
    if (q.estado === 'ACCION_CORRECTIVA') {
      if (form.accion_correctiva.trim().length < 15) e.accion_correctiva = 'Describe la acción correctiva (mínimo 15 caracteres)'
      if (form.respuesta_cliente.trim().length < 15) e.respuesta_cliente = 'Registra la respuesta enviada al cliente'
    }
    if (Object.keys(e).length) { setErrors(e); toast.error(Object.values(e)[0]); return }
    const sig = ESTADOS_QUEJA[ESTADOS_QUEJA.indexOf(q.estado) + 1]
    await post('avanzar', form, sig ? `${q.codigo} pasa a ${ESTADO_QUEJA[sig].label.toLowerCase()}` : 'Queja actualizada')
  }

  async function registrarReporte() {
    if (reporte.trim().length < 4) { setErrors((p) => ({ ...p, reporte: 'Indica el número de radicado' })); toast.error('Indica el número de radicado'); return }
    if (await post('reporte', { numero: reporte.trim() }, 'Reporte de tecnovigilancia registrado')) setReporte('')
  }

  const paso = q ? ESTADOS_QUEJA.indexOf(q.estado) : 0
  const autoridad = q ? PAISES[q.cliente.pais].autoridad : ''

  return (
    <SidePanel
      open={!!id}
      onClose={onClose}
      ancho="max-w-xl"
      titulo={q ? `${q.codigo} · ${q.cliente.nombre}` : 'Cargando...'}
      subtitulo={q ? <span className="flex flex-wrap items-center gap-1.5"><Badge cfg={ESTADO_QUEJA[q.estado]} /><Badge cfg={SEVERIDAD_QUEJA[q.severidad]} /><Badge cfg={TIPO_QUEJA[q.tipo]} /><Badge cfg={SLA_CFG[q.sla]} /></span> : null}
    >
      {q && (
        <>
          {/* Flujo */}
          <div className="flex items-center">
            {ESTADOS_QUEJA.map((e, i) => (
              <div key={e} className="flex flex-1 items-center last:flex-none">
                <div className="flex flex-col items-center gap-1">
                  <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold', i < paso || q.estado === 'CERRADA' ? 'bg-[#27ae60] text-white' : i === paso ? 'bg-[#0274be] text-white' : 'bg-gray-100 text-gray-400')}>
                    {i < paso || q.estado === 'CERRADA' ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className={cn('whitespace-nowrap text-[10px]', i === paso ? 'font-semibold text-[#0274be]' : 'text-gray-400')}>{ESTADO_QUEJA[e].corto}</span>
                </div>
                {i < ESTADOS_QUEJA.length - 1 && <div className={cn('mx-1 mb-4 h-0.5 flex-1', i < paso ? 'bg-[#27ae60]' : 'bg-gray-100')} />}
              </div>
            ))}
          </div>

          {q.evento_adverso && (
            <div className={cn('rounded-lg border px-3 py-2.5 text-xs', q.reporte_autoridad ? 'border-gray-100 bg-gray-50 text-gray-600' : 'border-red-200 bg-[#fdf0ef] text-[#c0392b]')}>
              <p className="flex items-center gap-1.5 font-semibold"><ShieldAlert className="h-4 w-4" /> Posible evento adverso · tecnovigilancia {autoridad}</p>
              {q.reporte_autoridad ? (
                <p className="mt-1">Reportado el {formatDate(q.reporte_autoridad.fecha)} · radicado <b>{q.reporte_autoridad.numero}</b></p>
              ) : (
                <>
                  <p className="mt-1">Debe reportarse a {autoridad} dentro de las 72 horas y antes de cerrar la queja.</p>
                  {q.puede_gestionar && (
                    <div className="mt-2 flex gap-2">
                      <input value={reporte} onChange={(e) => { setReporte(e.target.value); setErrors((p) => { const n = { ...p }; delete n.reporte; return n }) }} placeholder={`Radicado ${autoridad}`} className={cn(inputCls(!!errors.reporte), 'bg-white')} />
                      <button onClick={registrarReporte} disabled={saving} className="shrink-0 rounded-md bg-[#e74c3c] px-3 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50">Registrar reporte</button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <Section label="Queja">
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-[#1d3461]">{q.descripcion}</p>
            <div className="grid grid-cols-2 gap-3">
              <Dato label="Cliente" value={<Link href={`/clientes/${q.cliente.id}`} className="flex items-center gap-1.5 text-[#0274be] hover:underline"><Bandera pais={q.cliente.pais} /><span className="truncate">Ver 360</span></Link>} />
              <Dato label="Caso" value={q.caso ? <Link href={`/casos?caso=${q.caso.id}`} className="text-[#0274be] hover:underline">{q.caso.codigo}</Link> : 'Sin caso'} />
              <Dato label="Reportada por" value={`${q.reportado_por} (${CANAL_QUEJA[q.canal].toLowerCase()})`} className="col-span-2" />
              <Dato label="Recibida" value={formatDate(q.fecha)} />
              <Dato label="Acuse de recibo" value={q.acuse_fecha ? formatDate(q.acuse_fecha) : <span className={q.acuse_vencido ? 'font-medium text-[#e74c3c]' : 'text-gray-400'}>{q.acuse_vencido ? 'Vencido' : 'Pendiente'}</span>} />
              <Dato label="Plazo de cierre" value={<span className={q.sla === 'VENCIDA' ? 'font-medium text-[#e74c3c]' : ''}>{formatDate(q.limite)} ({SEVERIDAD_QUEJA[q.severidad].plazo} días)</span>} />
              <Dato label="Responsable" value={q.responsable} />
            </div>
          </Section>

          {q.lotes.length > 0 && (
            <Section label="Lotes involucrados (trazabilidad)">
              <div className="divide-y divide-gray-50 rounded-lg border border-gray-100">
                {q.lotes.map((l) => (
                  <Link key={l.id} href={`/trazabilidad?lote=${l.id}`} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-gray-50">
                    <span className="min-w-0"><span className="block text-xs font-medium text-[#0274be]">{l.codigo}</span><span className="block truncate text-[11px] text-gray-400">{l.material}</span></span>
                    <span className={cn('shrink-0 text-[11px]', l.otros_casos ? 'font-medium text-[#d68910]' : 'text-gray-400')}>{l.otros_casos} caso(s) más con este lote</span>
                  </Link>
                ))}
              </div>
              {q.tipo === 'PRODUCTO' && <p className="text-[11px] text-gray-400">Si la causa es de material, revisa los demás casos que usaron estos lotes.</p>}
            </Section>
          )}

          {(q.investigacion || q.causa_raiz || q.accion_correctiva) && (
            <Section label={`Análisis${q.capa ? ` · ${q.capa}` : ''}`}>
              <div className="space-y-2 text-sm">
                {q.investigacion && <Dato label="Investigación" value={q.investigacion} />}
                {q.causa_raiz && <Dato label="Causa raíz" value={q.causa_raiz} />}
                {q.accion_correctiva && <Dato label="Acción correctiva" value={q.accion_correctiva} />}
                {q.respuesta_cliente && <Dato label="Respuesta al cliente" value={q.respuesta_cliente} />}
                {q.satisfaccion && <Dato label="Satisfacción del cliente" value={`${'★'.repeat(q.satisfaccion)}${'☆'.repeat(5 - q.satisfaccion)} (${q.satisfaccion}/5)`} />}
              </div>
            </Section>
          )}

          {q.estado !== 'CERRADA' && (
            q.puede_gestionar ? (
              <Section label={ESTADO_QUEJA[q.estado].verbo}>
                <div className="space-y-3 rounded-lg border border-[#0274be]/20 bg-[#e6f2fa]/30 p-3">
                  {q.estado === 'RECIBIDA' && (
                    <>
                      <Field label="Responsable de la investigación">
                        <select value={form.responsable_id} onChange={(e) => set('responsable_id', e.target.value)} className={inputCls(false)}>
                          {usuarios.filter((x) => x.rol !== 'CARTERA' || q.tipo === 'FACTURACION').map((x) => <option key={x.id} value={x.id}>{x.nombre} · {x.cargo}</option>)}
                        </select>
                      </Field>
                      <Field label="Nota para el acuse (opcional)"><input value={form.nota} onChange={(e) => set('nota', e.target.value)} placeholder="Ej. Se solicitó la pieza de retención al distribuidor" className={inputCls(false)} /></Field>
                    </>
                  )}
                  {q.estado === 'EN_INVESTIGACION' && (
                    <>
                      <Field label="Investigación realizada *" error={errors.investigacion}><textarea value={form.investigacion} onChange={(e) => set('investigacion', e.target.value)} rows={2} placeholder="Qué se revisó: batch record, lotes, equipos, documentos, transporte..." className={cn(inputCls(!!errors.investigacion), 'resize-none')} /></Field>
                      <Field label="Causa raíz *" error={errors.causa_raiz}><textarea value={form.causa_raiz} onChange={(e) => set('causa_raiz', e.target.value)} rows={2} className={cn(inputCls(!!errors.causa_raiz), 'resize-none')} /></Field>
                      {errors.reporte && <p className="text-xs text-red-500">{errors.reporte}</p>}
                    </>
                  )}
                  {q.estado === 'ACCION_CORRECTIVA' && (
                    <>
                      <Field label="Acción correctiva *" error={errors.accion_correctiva}><textarea value={form.accion_correctiva} onChange={(e) => set('accion_correctiva', e.target.value)} rows={2} className={cn(inputCls(!!errors.accion_correctiva), 'resize-none')} /></Field>
                      <Field label="Respuesta enviada al cliente *" error={errors.respuesta_cliente}><textarea value={form.respuesta_cliente} onChange={(e) => set('respuesta_cliente', e.target.value)} rows={2} className={cn(inputCls(!!errors.respuesta_cliente), 'resize-none')} /></Field>
                      <Field label="Satisfacción del cliente con la respuesta">
                        <Chips value={form.satisfaccion} onChange={(v) => set('satisfaccion', v === form.satisfaccion ? '' : v)} opciones={['1', '2', '3', '4', '5'].map((v) => ({ value: v, label: `${v} ★` }))} />
                      </Field>
                    </>
                  )}
                  <button onClick={avanzar} disabled={saving} className="w-full rounded-md bg-[#0274be] px-4 py-2 text-sm font-medium text-white hover:bg-[#025e9a] disabled:opacity-50">{saving ? 'Guardando...' : ESTADO_QUEJA[q.estado].verbo}</button>
                </div>
              </Section>
            ) : (
              <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-500">La gestionan Calidad, Gerencia o el responsable asignado ({q.responsable}). Puedes dejar notas de seguimiento.</p>
            )
          )}

          <Section label={`Seguimiento (${q.seguimientos_view.length})`}>
            <div className="flex gap-2">
              <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Agregar nota de seguimiento..." className={inputCls(false)} />
              <button onClick={async () => { if (nota.trim().length < 5) return toast.error('Escribe la nota de seguimiento'); if (await post('seguimiento', { nota }, 'Seguimiento registrado')) setNota('') }} disabled={saving} className="shrink-0 rounded-md border border-gray-200 px-3 text-xs font-medium text-gray-600 hover:bg-gray-50">Agregar</button>
            </div>
            <ol className="relative space-y-3 border-l border-gray-100 pl-4">
              {q.seguimientos_view.map((s, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: ESTADO_QUEJA[s.estado].color }} />
                  <p className="text-[10px] text-gray-400">{formatDate(s.fecha.slice(0, 10))} {s.fecha.slice(11, 16)} · {s.usuario}</p>
                  <p className="text-xs text-[#1d3461]">{s.nota}</p>
                </li>
              ))}
            </ol>
          </Section>
        </>
      )}
    </SidePanel>
  )
}

// ── Registro ────────────────────────────────────────────────────────────────
const FORM = { cliente_id: '', caso_id: '', canal: '' as CanalQueja | '', reportado_por: '', tipo: '' as TipoQueja | '', severidad: '' as SeveridadQueja | '', evento_adverso: false, descripcion: '' }
type Err = Partial<Record<keyof typeof FORM, string>>

export function NuevaQueja({ open, inicial, onClose, onCreada }: { open: boolean; inicial: { cliente?: string | undefined; caso?: string | undefined }; onClose: () => void; onCreada: (id: string) => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(FORM)
  const [errors, setErrors] = useState<Err>({})
  const [saving, setSaving] = useState(false)
  const { data: clientes = [] } = useQuery({ queryKey: ['clientes', 'lista'], queryFn: () => apiData<ClienteView[]>('/clientes'), enabled: open, staleTime: 5 * 60_000 })
  const { data: casos } = useQuery({ queryKey: ['casos', { cliente_id: form.cliente_id, limit: 60 }], queryFn: () => apiList<CasoView>(`/casos${qs({ cliente_id: form.cliente_id, limit: 60 })}`), enabled: open && !!form.cliente_id })
  const cliente = clientes.find((c) => c.id === form.cliente_id)

  useEffect(() => {
    if (open) setForm((p) => ({ ...p, cliente_id: inicial.cliente ?? p.cliente_id, caso_id: inicial.caso ?? p.caso_id }))
  }, [open, inicial.cliente, inicial.caso])
  // Desde un caso: completa el cliente automáticamente
  const { data: casoInicial } = useQuery({ queryKey: ['caso', inicial.caso], queryFn: () => apiData<CasoView>(`/casos/${inicial.caso}`), enabled: open && !!inicial.caso && !inicial.cliente })
  useEffect(() => { if (casoInicial) setForm((p) => ({ ...p, cliente_id: casoInicial.cliente.id })) }, [casoInicial])

  function set<K extends keyof typeof FORM>(k: K, v: (typeof FORM)[K]) {
    setForm((p) => {
      const n = { ...p, [k]: v }
      if (k === 'cliente_id' && v !== p.cliente_id) n.caso_id = ''
      if (k === 'tipo' && v !== 'PRODUCTO') n.evento_adverso = false
      if (k === 'evento_adverso' && v) n.severidad = 'CRITICA'
      if (k === 'canal' && v === 'DISTRIBUIDOR' && !p.reportado_por) n.reportado_por = cliente?.contactos.find((c) => c.principal)?.nombre ?? ''
      return n
    })
    if (errors[k]) setErrors((p) => { const n = { ...p }; delete n[k]; return n })
  }
  function cerrar() { setForm(FORM); setErrors({}); onClose() }

  async function guardar() {
    const e: Err = {}
    if (!form.cliente_id) e.cliente_id = 'Selecciona el cliente'
    if (!form.canal) e.canal = 'Selecciona el canal'
    if (!form.reportado_por.trim()) e.reportado_por = 'Indica quién reporta'
    if (!form.tipo) e.tipo = 'Selecciona el tipo'
    if (!form.severidad) e.severidad = 'Selecciona la severidad'
    if (form.descripcion.trim().length < 15) e.descripcion = 'Describe la queja (mínimo 15 caracteres)'
    if (Object.keys(e).length) { setErrors(e); toast.error(Object.values(e)[0]); return }
    setSaving(true)
    const res = await api<QuejaView>('/quejas', { method: 'POST', body: JSON.stringify({ ...form, caso_id: form.caso_id || undefined }) })
    setSaving(false)
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`Queja ${res.data.codigo} registrada · responsable ${res.data.responsable}`)
    for (const k of ['quejas', 'alertas', 'dashboard', 'cliente', 'clientes', 'caso', 'casos']) queryClient.invalidateQueries({ queryKey: [k] })
    onCreada(res.data.id)
    cerrar()
  }

  return (
    <Modal open={open} onClose={cerrar} titulo="Registrar queja o reclamo" ancho="max-w-2xl" footer={<><BotonCancelar onClick={cerrar} /><BotonGuardar onClick={guardar} cargando={saving}>Registrar queja</BotonGuardar></>}>
      <Section label="Origen">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Cliente *" error={errors.cliente_id}>
            <SearchSelect opciones={clientes.map((c) => ({ id: c.id, label: c.nombre, sub: `${PAISES[c.pais].nombre} · ${c.ciudad}` }))} value={form.cliente_id} onChange={(id) => set('cliente_id', id)} placeholder="Buscar cliente o distribuidor..." error={!!errors.cliente_id} />
          </Field>
          <Field label="Caso relacionado" hint={form.caso_id ? 'Se vincularán los lotes del caso para la trazabilidad' : undefined}>
            <select value={form.caso_id} onChange={(e) => set('caso_id', e.target.value)} disabled={!form.cliente_id} className={inputCls(false)}>
              <option value="">{form.cliente_id ? 'Sin caso (queja general)' : 'Selecciona primero el cliente'}</option>
              {casos?.data.map((k) => <option key={k.id} value={k.id}>{k.codigo} · {k.producto.nombre}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Canal *" error={errors.canal}>
          <Chips<CanalQueja> value={form.canal} onChange={(v) => set('canal', v)} opciones={Object.entries(CANAL_QUEJA).map(([value, label]) => ({ value: value as CanalQueja, label }))} error={!!errors.canal} />
        </Field>
        <Field label="Reportada por *" error={errors.reportado_por}>
          <input value={form.reportado_por} onChange={(e) => set('reportado_por', e.target.value)} placeholder="Nombre de quien reporta" className={inputCls(!!errors.reportado_por)} />
        </Field>
      </Section>
      <Section label="Clasificación">
        <Field label="Tipo *" error={errors.tipo}>
          <Chips<TipoQueja> value={form.tipo} onChange={(v) => set('tipo', v)} opciones={Object.entries(TIPO_QUEJA).map(([value, t]) => ({ value: value as TipoQueja, label: t.label }))} error={!!errors.tipo} />
        </Field>
        <Field label="Severidad *" error={errors.severidad} hint={form.severidad ? `Plazo de cierre: ${SEVERIDAD_QUEJA[form.severidad].plazo} días · acuse en 2 días` : undefined}>
          <Chips<SeveridadQueja> value={form.severidad} onChange={(v) => set('severidad', v)} opciones={Object.entries(SEVERIDAD_QUEJA).map(([value, s]) => ({ value: value as SeveridadQueja, label: s.label }))} error={!!errors.severidad} />
        </Field>
        {form.tipo === 'PRODUCTO' && (
          <label className="flex items-start gap-2 rounded-lg border border-red-100 bg-[#fdf0ef]/60 px-3 py-2 text-xs text-gray-600">
            <input type="checkbox" checked={form.evento_adverso} onChange={(e) => set('evento_adverso', e.target.checked)} className="mt-0.5" />
            <span><b className="text-[#c0392b]">Posible evento adverso</b> (daño o riesgo para el paciente). Se marca como crítica y exige reporte a {cliente ? PAISES[cliente.pais].autoridad : 'la autoridad sanitaria'} antes de cerrar.</span>
          </label>
        )}
        <Field label="Descripción *" error={errors.descripcion}>
          <textarea value={form.descripcion} onChange={(e) => set('descripcion', e.target.value)} rows={3} placeholder="Qué pasó, cuándo y qué impacto tuvo en la cirugía o en el cliente" className={cn(inputCls(!!errors.descripcion), 'resize-none')} />
        </Field>
      </Section>
    </Modal>
  )
}

