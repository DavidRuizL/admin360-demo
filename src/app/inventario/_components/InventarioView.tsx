'use client'

import {
  Badge, BotonCancelar, BotonGuardar, BotonPrimario, buildFechaParams, Field, FilaVacia, FilasSkeleton, FilterSelect, inputCls,
  LimpiarFiltros, Modal, Paginacion, PeriodoPicker, SearchInput, Td, Th,
} from '@/components/shared/ui'
import { api, apiData, apiList, getApiError, qs } from '@/lib/api'
import type { BadgeCfg } from '@/lib/constants'
import { MATERIAL_LOGISTICA } from '@/lib/mock/catalogo'
import type { EstadoLote, MaterialView } from '@/lib/mock/server'
import { cn, formatCOP, formatDate, formatNum } from '@/lib/utils'
import type { Lote, Movimiento } from '@/types'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { addMonths, format } from 'date-fns'
import { AlertTriangle, GitBranch, PackagePlus, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

type LoteView = Lote & { material: string; estado: EstadoLote; usado_en: number }
type MovView = Movimiento & { lote: string; material: string; usuario: string; caso: string | null; valor: number }

export const ESTADO_LOTE: Record<EstadoLote, BadgeCfg> = {
  VIGENTE: { label: 'Vigente', bg: '#eafaf1', color: '#27ae60' },
  POR_VENCER: { label: 'Por vencer', bg: '#fef9ee', color: '#d68910' },
  VENCIDO: { label: 'Vencido', bg: '#fdf0ef', color: '#e74c3c' },
  AGOTADO: { label: 'Agotado', bg: '#f1f2f6', color: '#95a5a6' },
  PENDIENTE: { label: 'Sin inspección', bg: '#f4effb', color: '#8e44ad' },
}

type Tab = 'materiales' | 'lotes' | 'kardex'

export function InventarioView() {
  const [tab, setTab] = useState<Tab>('materiales')
  const [materialId, setMaterialId] = useState('')
  const [estado, setEstado] = useState('')
  const [search, setSearch] = useState('')
  const [loteId, setLoteId] = useState('')
  const [tipo, setTipo] = useState('')
  const [periodo, setPeriodo] = useState('')
  const [page, setPage] = useState(1)
  const [nuevoOpen, setNuevoOpen] = useState(false)
  const queryClient = useQueryClient()

  const searchParams = useSearchParams()
  const router = useRouter()
  useEffect(() => {
    if (searchParams.get('nuevo') === '1') { setNuevoOpen(true); router.replace('/inventario') }
    const l = searchParams.get('lote')
    if (l) { setTab('lotes'); setLoteId(l) }
  }, [searchParams, router])

  const { data: materiales = [], isLoading: cargandoMat } = useQuery({ queryKey: ['inventario', 'materiales'], queryFn: () => apiData<MaterialView[]>('/inventario/materiales') })
  const { data: lotes, isLoading: cargandoLotes } = useQuery({
    queryKey: ['inventario', 'lotes', { materialId, estado, search, loteId, page }],
    queryFn: () => apiList<LoteView>(`/inventario/lotes${qs({ material_id: materialId, estado, search, id: loteId, page, limit: 15 })}`),
    enabled: tab === 'lotes',
    placeholderData: keepPreviousData,
  })
  const { data: movs, isLoading: cargandoMovs } = useQuery({
    queryKey: ['inventario', 'kardex', { materialId, tipo, periodo, page }],
    queryFn: () => apiList<MovView>(`/inventario/movimientos${qs({ material_id: materialId, tipo, ...buildFechaParams(periodo), page, limit: 20 })}`),
    enabled: tab === 'kardex',
    placeholderData: keepPreviousData,
  })

  async function inspeccionar(l: LoteView) {
    const res = await api(`/inventario/lotes/${l.id}/inspeccion`, { method: 'POST', body: '{}' })
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`Lote ${l.codigo} liberado para producción`)
    for (const k of ['inventario', 'alertas', 'caso']) queryClient.invalidateQueries({ queryKey: [k] })
  }

  const cambiarTab = (t: Tab) => { setTab(t); setPage(1) }
  const matOpts = materiales.map((m) => ({ value: m.id, label: m.nombre }))
  const valorTotal = materiales.reduce((s, m) => s + m.valor_inventario, 0)

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-gray-200 bg-white p-0.5">
            {(['materiales', 'lotes', 'kardex'] as Tab[]).map((t) => (
              <button key={t} onClick={() => cambiarTab(t)} className={cn('rounded-md px-3 py-1 text-sm font-medium capitalize transition-colors', tab === t ? 'bg-[#0274be] text-white' : 'text-gray-500 hover:text-[#1d3461]')}>
                {t === 'kardex' ? 'Kárdex' : t}
              </button>
            ))}
          </div>
          <span className="text-xs text-gray-400">Valor del inventario utilizable: <b className="text-[#1d3461]">{formatCOP(valorTotal)}</b></span>
          <div className="ml-auto">
            <BotonPrimario onClick={() => setNuevoOpen(true)}><PackagePlus className="h-3.5 w-3.5" /> Recepción de lote</BotonPrimario>
          </div>
        </div>

        {tab === 'materiales' && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {cargandoMat && Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-48 animate-pulse rounded-xl border border-gray-100 bg-white" />)}
            {materiales.map((m) => {
              const pct = Math.min(100, Math.round((m.stock_g / Math.max(1, m.stock_minimo_g * 3)) * 100))
              const minPct = Math.round((m.stock_minimo_g / Math.max(1, m.stock_minimo_g * 3)) * 100)
              return (
                <div key={m.id} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1d3461]">{m.nombre}</p>
                      <p className="text-[11px] text-gray-400">{m.codigo} · {m.tipo} · {m.proveedor}</p>
                    </div>
                    {m.bajo_minimo ? <Badge cfg={{ label: 'Bajo mínimo', bg: '#fdf0ef', color: '#e74c3c' }} /> : <Badge cfg={{ label: 'OK', bg: '#eafaf1', color: '#27ae60' }} />}
                  </div>
                  <p className="mt-3 text-2xl font-bold text-[#1d3461]">{formatNum(m.stock_g)} <span className="text-sm font-medium text-gray-400">g</span></p>
                  <div className="relative mt-2 h-2 rounded-full bg-gray-100">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: m.bajo_minimo ? '#e74c3c' : '#0274be' }} />
                    <div className="absolute -top-1 h-4 w-0.5 bg-[#1d3461]" style={{ left: `${minPct}%` }} title="Stock mínimo" />
                  </div>
                  <p className="mt-1 text-[11px] text-gray-400">Mínimo {formatNum(m.stock_minimo_g)} g{m.stock_bloqueado_g > 0 ? ` · ${formatNum(m.stock_bloqueado_g)} g bloqueados` : ''}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-50 pt-3 text-[11px]">
                    <div><p className="text-gray-400">Costo/g {new Date().getFullYear()}</p><p className="font-medium text-[#1d3461]">{formatCOP(m.costo_g_vigente)}</p></div>
                    <div><p className="text-gray-400">Valor en stock</p><p className="font-medium text-[#1d3461]">{formatCOP(m.valor_inventario, true)}</p></div>
                    <div><p className="text-gray-400">Consumo 90 días</p><p className="font-medium text-[#1d3461]">{formatNum(m.consumo_90d)} g</p></div>
                    <div><p className="text-gray-400">Cobertura</p><p className={cn('font-medium', m.cobertura_dias !== null && m.cobertura_dias < 30 ? 'text-[#e74c3c]' : 'text-[#1d3461]')}>{m.cobertura_dias === null ? '—' : `${m.cobertura_dias} días`}</p></div>
                  </div>
                  <button onClick={() => { setMaterialId(m.id); cambiarTab('lotes') }} className="mt-3 text-xs font-medium text-[#0274be] hover:underline">Ver {m.lotes_activos} lote(s) activos →</button>
                </div>
              )
            })}
          </div>
        )}

        {tab === 'lotes' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput value={search} onChange={(v) => { setSearch(v); setLoteId(''); setPage(1) }} placeholder="Lote, certificado o proveedor..." />
              <FilterSelect value={materialId} onChange={(v) => { setMaterialId(v); setPage(1) }} placeholder="Todos los materiales" options={matOpts} />
              <FilterSelect value={estado} onChange={(v) => { setEstado(v); setPage(1) }} placeholder="Todos los estados" options={Object.entries(ESTADO_LOTE).map(([value, c]) => ({ value, label: c.label }))} />
              {loteId && <span className="flex h-8 items-center gap-1.5 rounded-md border border-[#0274be] bg-[#e6f2fa] px-2 text-xs font-medium text-[#0274be]">Lote seleccionado <button onClick={() => setLoteId('')} className="text-gray-400">✕</button></span>}
              <div className="ml-auto"><LimpiarFiltros visible={!!(materialId || estado || loteId)} onClick={() => { setMaterialId(''); setEstado(''); setLoteId(''); setPage(1) }} /></div>
            </div>
            <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-50 bg-gray-50/60">
                      <Th>Lote</Th><Th>Material</Th><Th className="hidden lg:table-cell">Certificado / OC</Th><Th className="hidden md:table-cell">Recepción</Th><Th>Vence</Th><Th className="text-right">Disponible</Th><Th className="hidden md:table-cell text-right">Costo/g</Th><Th>Estado</Th><Th />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {cargandoLotes ? <FilasSkeleton columnas={9} /> : !lotes?.data.length ? <FilaVacia columnas={9} texto="No hay lotes" /> : lotes.data.map((l) => (
                      <tr key={l.id} className={cn('transition-colors hover:bg-gray-50/80', loteId === l.id && 'bg-[#e6f2fa]/50')}>
                        <Td><p className="font-medium text-[#1d3461]">{l.codigo}</p><p className="text-xs text-gray-400">{l.proveedor}</p></Td>
                        <Td className="max-w-[200px] truncate text-gray-600">{l.material}</Td>
                        <Td className="hidden lg:table-cell"><p className="font-mono text-xs text-gray-600">{l.certificado}</p><p className="text-xs text-gray-400">{l.orden_compra}</p></Td>
                        <Td className="hidden text-gray-500 md:table-cell">{formatDate(l.recepcion)}</Td>
                        <Td className={cn('whitespace-nowrap', l.estado === 'VENCIDO' ? 'text-[#e74c3c]' : l.estado === 'POR_VENCER' ? 'text-[#d68910]' : 'text-gray-500')}>{formatDate(l.vencimiento)}</Td>
                        <Td className="whitespace-nowrap text-right"><p className="font-medium text-[#1d3461]">{formatNum(l.gramos_disponibles)} g</p><p className="text-[11px] text-gray-400">de {formatNum(l.gramos_iniciales)} g</p></Td>
                        <Td className="hidden whitespace-nowrap text-right text-gray-500 md:table-cell">{formatCOP(l.costo_g)}</Td>
                        <Td><Badge cfg={ESTADO_LOTE[l.estado]} /></Td>
                        <Td>
                          {l.estado === 'PENDIENTE' ? (
                            <button onClick={() => inspeccionar(l)} className="flex items-center gap-1 whitespace-nowrap rounded-md bg-[#8e44ad] px-2 py-1 text-[11px] font-medium text-white hover:opacity-90"><ShieldCheck className="h-3 w-3" /> Aprobar inspección</button>
                          ) : (
                            <Link href={`/trazabilidad?lote=${l.id}`} title="Trazabilidad hacia adelante" className="flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[#0274be] hover:underline"><GitBranch className="h-3 w-3" /> {l.usado_en} caso(s)</Link>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {lotes?.meta && <Paginacion page={lotes.meta.page} totalPages={lotes.meta.totalPages} total={lotes.meta.total} etiqueta="lotes" onChange={setPage} />}
            </div>
          </>
        )}

        {tab === 'kardex' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect value={materialId} onChange={(v) => { setMaterialId(v); setPage(1) }} placeholder="Todos los materiales" options={matOpts} />
              <FilterSelect value={tipo} onChange={(v) => { setTipo(v); setPage(1) }} placeholder="Todos los movimientos" options={[{ value: 'ENTRADA', label: 'Entradas' }, { value: 'CONSUMO', label: 'Consumos' }]} />
              <PeriodoPicker value={periodo} onChange={(v) => { setPeriodo(v); setPage(1) }} />
              <div className="ml-auto"><LimpiarFiltros visible={!!(materialId || tipo || periodo)} onClick={() => { setMaterialId(''); setTipo(''); setPeriodo(''); setPage(1) }} /></div>
            </div>
            <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Fecha</Th><Th>Movimiento</Th><Th>Lote</Th><Th className="hidden lg:table-cell">Material</Th><Th className="text-right">Gramos</Th><Th className="hidden md:table-cell text-right">Valor</Th><Th className="hidden md:table-cell">Caso</Th><Th className="hidden xl:table-cell">Usuario</Th></tr></thead>
                  <tbody className="divide-y divide-gray-50">
                    {cargandoMovs ? <FilasSkeleton columnas={8} /> : !movs?.data.length ? <FilaVacia columnas={8} texto="Sin movimientos" /> : movs.data.map((m) => (
                      <tr key={m.id} className="hover:bg-gray-50/80">
                        <Td className="whitespace-nowrap text-gray-500">{formatDate(m.fecha.slice(0, 10))}</Td>
                        <Td><Badge cfg={m.tipo === 'ENTRADA' ? { label: 'Entrada', bg: '#eafaf1', color: '#27ae60' } : { label: 'Consumo', bg: '#e6f2fa', color: '#0274be' }} /></Td>
                        <Td className="font-medium text-[#1d3461]">{m.lote}</Td>
                        <Td className="hidden max-w-[200px] truncate text-gray-500 lg:table-cell">{m.material}</Td>
                        <Td className={cn('whitespace-nowrap text-right font-medium', m.gramos > 0 ? 'text-[#27ae60]' : 'text-[#1d3461]')}>{m.gramos > 0 ? '+' : ''}{formatNum(m.gramos)} g</Td>
                        <Td className="hidden whitespace-nowrap text-right text-gray-500 md:table-cell">{formatCOP(m.valor)}</Td>
                        <Td className="hidden md:table-cell">{m.caso ? <Link href={`/casos?caso=${m.caso_id}`} className="text-xs font-medium text-[#0274be] hover:underline">{m.caso}</Link> : <span className="text-xs text-gray-300">—</span>}</Td>
                        <Td className="hidden text-xs text-gray-500 xl:table-cell">{m.usuario}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {movs?.meta && <Paginacion page={movs.meta.page} totalPages={movs.meta.totalPages} total={movs.meta.total} etiqueta="movimientos" onChange={setPage} />}
            </div>
          </>
        )}
      </div>
      <RecepcionLote open={nuevoOpen} onClose={() => setNuevoOpen(false)} materiales={materiales} />
    </>
  )
}

const FORM = { material_id: '', gramos: '', certificado: '', proveedor: '', orden_compra: '', vencimiento: '', inspeccion: 'APROBADA' }
type Errors = Partial<Record<keyof typeof FORM, string>>

function RecepcionLote({ open, onClose, materiales }: { open: boolean; onClose: () => void; materiales: MaterialView[] }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(FORM)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const mat = materiales.find((m) => m.id === form.material_id)

  function set(field: keyof typeof FORM, value: string) {
    setForm((p) => ({ ...p, [field]: value }))
    if (errors[field]) setErrors((p) => { const n = { ...p }; delete n[field]; return n })
  }
  function elegirMaterial(id: string) {
    const m = materiales.find((x) => x.id === id)
    const log = MATERIAL_LOGISTICA[id]
    setForm((p) => ({ ...p, material_id: id, proveedor: m?.proveedor ?? '', gramos: log ? String(log.compra_g) : '', vencimiento: log ? format(addMonths(new Date(), log.vida_meses), 'yyyy-MM-dd') : '' }))
    setErrors({})
  }
  function cerrar() { setForm(FORM); setErrors({}); onClose() }

  async function guardar() {
    const e: Errors = {}
    if (!form.material_id) e.material_id = 'Selecciona el material'
    if (!(parseInt(form.gramos, 10) > 0)) e.gramos = 'Ingresa los gramos recibidos'
    if (!form.certificado.trim()) e.certificado = 'El número de certificado es obligatorio'
    if (!form.vencimiento) e.vencimiento = 'Ingresa la fecha de vencimiento'
    else if (form.vencimiento <= new Date().toISOString().slice(0, 10)) e.vencimiento = 'No se puede recibir un lote vencido'
    if (Object.keys(e).length) { setErrors(e); toast.error(Object.values(e)[0]); return }
    setSaving(true)
    const res = await api<Lote>('/inventario/lotes', { method: 'POST', body: JSON.stringify({ ...form, gramos: parseInt(form.gramos, 10) }) })
    setSaving(false)
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`Lote ${res.data.codigo} recibido${res.data.inspeccion === 'PENDIENTE' ? ' (bloqueado hasta inspección)' : ''}`)
    for (const k of ['inventario', 'alertas', 'caso']) queryClient.invalidateQueries({ queryKey: [k] })
    cerrar()
  }

  return (
    <Modal open={open} onClose={cerrar} titulo="Recepción de lote" footer={<><BotonCancelar onClick={cerrar} /><BotonGuardar onClick={guardar} cargando={saving}>Registrar recepción</BotonGuardar></>}>
      <Field label="Material *" error={errors.material_id}>
        <select value={form.material_id} onChange={(e) => elegirMaterial(e.target.value)} className={inputCls(!!errors.material_id)}>
          <option value="">Selecciona...</option>
          {materiales.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
      </Field>
      {mat && <p className="-mt-2 text-xs text-[#0274be]">Costo de compra {new Date().getFullYear()}: {formatCOP(mat.costo_g_vigente)} por gramo</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Gramos recibidos *" error={errors.gramos}>
          <input value={form.gramos} onChange={(e) => set('gramos', e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={inputCls(!!errors.gramos)} />
        </Field>
        <Field label="Vencimiento *" error={errors.vencimiento}>
          <input type="date" value={form.vencimiento} onChange={(e) => set('vencimiento', e.target.value)} className={inputCls(!!errors.vencimiento)} />
        </Field>
        <Field label="N.º certificado del proveedor *" error={errors.certificado}>
          <input value={form.certificado} onChange={(e) => set('certificado', e.target.value)} placeholder="CoA-000000" className={inputCls(!!errors.certificado)} />
        </Field>
        <Field label="Orden de compra">
          <input value={form.orden_compra} onChange={(e) => set('orden_compra', e.target.value)} placeholder="Se genera si se deja vacío" className={inputCls(false)} />
        </Field>
      </div>
      <Field label="Proveedor">
        <input value={form.proveedor} onChange={(e) => set('proveedor', e.target.value)} className={inputCls(false)} />
      </Field>
      <label className="flex items-start gap-2 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5 text-sm">
        <input type="checkbox" checked={form.inspeccion === 'APROBADA'} onChange={(e) => set('inspeccion', e.target.checked ? 'APROBADA' : 'PENDIENTE')} className="mt-0.5 accent-[#0274be]" />
        <span>
          <span className="font-medium text-[#1d3461]">Inspección de recepción aprobada</span>
          <span className="block text-xs text-gray-500">Si no se marca, el lote queda bloqueado para producción hasta que Calidad lo apruebe.</span>
        </span>
      </label>
      {mat && form.gramos && (
        <p className="flex items-center gap-1.5 text-xs text-gray-500"><AlertTriangle className="h-3.5 w-3.5 text-gray-400" /> Valor de la recepción: <b className="text-[#1d3461]">{formatCOP(parseInt(form.gramos, 10) * mat.costo_g_vigente)}</b></p>
      )}
    </Modal>
  )
}
