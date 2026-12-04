'use client'

import {
  Badge, BotonCancelar, BotonGuardar, BotonPrimario, Chips, Dato, Field, FilaVacia, FilasSkeleton, FilterSelect, inputCls, KpiDot,
  LimpiarFiltros, Modal, SearchInput, Section, SidePanel, Td, Th,
} from '@/components/shared/ui'
import { useSession } from '@/hooks/use-session'
import { api, apiData, getApiError } from '@/lib/api'
import type { BadgeCfg } from '@/lib/constants'
import { ETAPA } from '@/lib/constants'
import type { EquipoView, EstadoEquipo, MaterialView } from '@/lib/mock/server'
import { cn, formatDate, hoyISO } from '@/lib/utils'
import type { Etapa } from '@/types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Gauge, Lock, Plus, Wrench } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

const ESTADO: Record<EstadoEquipo, BadgeCfg> = {
  APTO: { label: 'Apto', bg: '#eafaf1', color: '#27ae60' },
  POR_VENCER: { label: 'Por vencer', bg: '#fef9ee', color: '#d68910' },
  NO_APTO: { label: 'No apto', bg: '#fdf0ef', color: '#e74c3c' },
}

const TIPOS_EQUIPO = ['Impresora FFF', 'Impresora SLA', 'CNC', 'Moldeo', 'Esterilización', 'Metrología', 'Software / estación', 'Otro']
const PROCESOS_EQUIPO: Etapa[] = ['DISENO', 'PLANEACION', 'FABRICACION', 'ESTERILIZACION', 'LIBERACION']
/** Procesos sugeridos según el tipo (se pueden ajustar) */
const PROCESOS_POR_TIPO: Record<string, Etapa[]> = {
  'Impresora FFF': ['FABRICACION'], 'Impresora SLA': ['FABRICACION'], CNC: ['FABRICACION'], Moldeo: ['FABRICACION'],
  'Esterilización': ['ESTERILIZACION'], 'Metrología': ['LIBERACION'], 'Software / estación': ['DISENO', 'PLANEACION'],
}
const FRECUENCIAS = [{ value: '90', label: 'Trimestral' }, { value: '180', label: 'Semestral' }, { value: '365', label: 'Anual' }]
const ROLES_EQUIPOS = ['GERENCIA', 'PRODUCCION', 'CALIDAD']

type Detalle = EquipoView & { usos: { caso_id: string; caso: string; etapa: Etapa; fecha: string; ejecuta: string }[] }

function Vence({ fecha, dias }: { fecha: string; dias: number }) {
  return (
    <div>
      <p className={cn('whitespace-nowrap text-sm', dias < 0 ? 'font-semibold text-[#e74c3c]' : dias <= 30 ? 'text-[#d68910]' : 'text-gray-600')}>{formatDate(fecha)}</p>
      <p className="text-[11px] text-gray-400">{dias < 0 ? `vencido hace ${-dias} días` : `en ${dias} días`}</p>
    </div>
  )
}

const frecLabel = (d: number) => FRECUENCIAS.find((f) => f.value === String(d))?.label.toLowerCase() ?? `cada ${d} días`

export function EquiposView() {
  const { usuario } = useSession()
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('')
  const [proceso, setProceso] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const [nuevoOpen, setNuevoOpen] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const queryClient = useQueryClient()
  const searchParams = useSearchParams()
  const router = useRouter()
  useEffect(() => {
    if (searchParams.get('nuevo') === '1') { setNuevoOpen(true); router.replace('/equipos') }
    const e = searchParams.get('equipo')
    if (e) setSel(e)
  }, [searchParams, router])

  const { data: equipos = [], isLoading } = useQuery({ queryKey: ['equipos'], queryFn: () => apiData<EquipoView[]>('/equipos') })
  const { data: det } = useQuery({ queryKey: ['equipos', sel], queryFn: () => apiData<Detalle>(`/equipos/${sel}`), enabled: !!sel })
  const puedeCrear = !!usuario && ROLES_EQUIPOS.includes(usuario.rol)

  const s = search.trim().toLowerCase()
  const filas = equipos.filter((e) => (!estado || e.estado === estado) && (!proceso || e.procesos.includes(proceso as Etapa)) && (!s || `${e.nombre} ${e.codigo} ${e.serie} ${e.marca}`.toLowerCase().includes(s)))

  async function registrar(tipo: 'calibracion' | 'mantenimiento') {
    if (!sel) return
    setGuardando(true)
    const res = await api(`/equipos/${sel}/${tipo}`, { method: 'POST', body: '{}' })
    setGuardando(false)
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(tipo === 'calibracion' ? 'Calibración registrada · equipo habilitado' : 'Mantenimiento registrado')
    for (const k of ['equipos', 'alertas', 'caso']) queryClient.invalidateQueries({ queryKey: [k] })
  }

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiDot label="Equipos" value={equipos.length} dot="#0274be" />
          <KpiDot label="Aptos" value={equipos.filter((e) => e.estado === 'APTO').length} dot="#27ae60" />
          <KpiDot label="Vencen en 30 días" value={equipos.filter((e) => e.estado === 'POR_VENCER').length} dot="#f39c12" />
          <KpiDot label="No aptos (bloqueados)" value={equipos.filter((e) => e.estado === 'NO_APTO').length} dot="#e74c3c" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar equipo, código o serie..." />
          <FilterSelect value={estado} onChange={setEstado} placeholder="Todos los estados" options={Object.entries(ESTADO).map(([value, c]) => ({ value, label: c.label }))} />
          <FilterSelect value={proceso} onChange={setProceso} placeholder="Todos los procesos" options={PROCESOS_EQUIPO.map((e) => ({ value: e, label: ETAPA[e].label }))} />
          <div className="ml-auto flex items-center gap-2">
            <LimpiarFiltros visible={!!(estado || proceso)} onClick={() => { setEstado(''); setProceso('') }} />
            {puedeCrear && <BotonPrimario onClick={() => setNuevoOpen(true)}><Plus className="h-3.5 w-3.5" /> Nuevo equipo</BotonPrimario>}
          </div>
        </div>
        <p className="text-xs text-gray-400">Un equipo con calibración o mantenimiento vencido no se puede registrar en un proceso. En fabricación solo aparecen los equipos compatibles con el material del producto.</p>
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Equipo</Th><Th className="hidden lg:table-cell">Marca / serie</Th><Th className="hidden md:table-cell">Procesos</Th><Th>Calibración</Th><Th className="hidden md:table-cell">Mantenimiento</Th><Th className="hidden lg:table-cell text-right">Usos 90 d</Th><Th>Estado</Th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {isLoading ? <FilasSkeleton columnas={7} /> : filas.length === 0 ? <FilaVacia columnas={7} texto="Sin equipos" /> : filas.map((e) => (
                  <tr key={e.id} onClick={() => setSel(e.id)} className="cursor-pointer hover:bg-gray-50/80">
                    <Td><p className="font-medium text-[#1d3461]">{e.nombre}</p><p className="text-xs text-gray-400">{e.codigo} · {e.ubicacion}</p></Td>
                    <Td className="hidden lg:table-cell"><p className="text-gray-600">{e.marca}</p><p className="font-mono text-xs text-gray-400">{e.serie}</p></Td>
                    <Td className="hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">{e.procesos.map((p) => <span key={p} className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: ETAPA[p].bg, color: ETAPA[p].color }}>{ETAPA[p].corto}</span>)}</div>
                      {e.materiales_compatibles.length > 0 && <p className="mt-1 max-w-[220px] truncate text-[10px] text-gray-400">{e.materiales_compatibles.map((m) => m.nombre.split(' ')[0]).join(', ')}</p>}
                    </Td>
                    <Td><Vence fecha={e.proxima_calibracion} dias={e.dias_calibracion} /></Td>
                    <Td className="hidden md:table-cell"><Vence fecha={e.proximo_mantenimiento} dias={e.dias_mantenimiento} /></Td>
                    <Td className="hidden text-right text-gray-600 lg:table-cell">{e.usos_90d}</Td>
                    <Td><Badge cfg={ESTADO[e.estado]} />{e.creado_en === hoyISO() && <p className="mt-0.5 text-[10px] font-medium text-[#0274be]">Nuevo</p>}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <SidePanel
        open={!!sel}
        onClose={() => setSel(null)}
        titulo={det ? `${det.codigo} · ${det.nombre}` : 'Cargando...'}
        subtitulo={det ? <Badge cfg={ESTADO[det.estado]} /> : null}
        footer={det && puedeCrear && (
          <>
            <button onClick={() => registrar('mantenimiento')} disabled={guardando} className="flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"><Wrench className="h-3.5 w-3.5" /> Registrar mantenimiento</button>
            <button onClick={() => registrar('calibracion')} disabled={guardando} className="flex items-center gap-1.5 rounded-md bg-[#0274be] px-3 py-2 text-sm font-medium text-white hover:bg-[#025e9a] disabled:opacity-50"><Gauge className="h-3.5 w-3.5" /> Registrar calibración</button>
          </>
        )}
      >
        {det && (
          <>
            {det.estado === 'NO_APTO' && <p className="flex items-center gap-1.5 rounded-md bg-[#fdf0ef] px-3 py-2 text-xs text-[#c0392b]"><Lock className="h-4 w-4" /> {det.motivo}. Bloqueado para registrar procesos.</p>}
            <Section label="Hoja de vida">
              <div className="grid grid-cols-2 gap-3">
                <Dato label="Tipo" value={det.tipo} />
                <Dato label="Marca / modelo" value={det.marca} />
                <Dato label="Serie" value={<span className="font-mono text-xs">{det.serie}</span>} />
                <Dato label="Ubicación" value={det.ubicacion} />
                <Dato label="Procesos" value={<span className="flex flex-wrap gap-1">{det.procesos.map((p) => <span key={p} className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: ETAPA[p].bg, color: ETAPA[p].color }}>{ETAPA[p].label}</span>)}</span>} className="col-span-2" />
                {det.materiales_compatibles.length > 0 && <Dato label="Materiales que procesa" value={det.materiales_compatibles.map((m) => m.nombre).join(' · ')} className="col-span-2" />}
                <Dato label="Calibración" value={frecLabel(det.frec_calibracion)} />
                <Dato label="Mantenimiento preventivo" value={frecLabel(det.frec_mantenimiento)} />
                <Dato label="Última calibración" value={<>{formatDate(det.ultima_calibracion)}{det.certificado_calibracion && <span className="block text-[11px] text-gray-400">Cert. {det.certificado_calibracion}</span>}</>} />
                <Dato label="Próxima calibración" value={<Vence fecha={det.proxima_calibracion} dias={det.dias_calibracion} />} />
                <Dato label="Último mantenimiento" value={formatDate(det.ultimo_mantenimiento)} />
                <Dato label="Próximo mantenimiento" value={<Vence fecha={det.proximo_mantenimiento} dias={det.dias_mantenimiento} />} />
              </div>
            </Section>
            <Section label={`Historial de uso por caso (${det.usos.length})`}>
              <div className="divide-y divide-gray-50 rounded-lg border border-gray-100">
                {det.usos.length === 0 && <p className="px-3 py-4 text-center text-xs text-gray-400">Sin usos registrados</p>}
                {det.usos.map((u, i) => (
                  <Link key={i} href={`/casos?caso=${u.caso_id}`} className="flex items-center justify-between px-3 py-2 hover:bg-gray-50">
                    <span><span className="text-xs font-medium text-[#0274be]">{u.caso}</span><span className="ml-2 text-[11px] text-gray-400">{ETAPA[u.etapa].label} · {u.ejecuta}</span></span>
                    <span className="text-[11px] text-gray-500">{formatDate(u.fecha.slice(0, 10))}</span>
                  </Link>
                ))}
              </div>
            </Section>
          </>
        )}
      </SidePanel>

      <NuevoEquipo open={nuevoOpen} ubicaciones={Array.from(new Set(equipos.map((e) => e.ubicacion))).sort()} onClose={() => setNuevoOpen(false)} onCreado={(id) => setSel(id)} />
    </>
  )
}

// ── Registro de equipo ──────────────────────────────────────────────────────
const FORM = {
  nombre: '', tipo: '', marca: '', serie: '', ubicacion: '', procesos: [] as Etapa[], materiales: [] as string[],
  frecuencia_calibracion_dias: '365', frecuencia_mantenimiento_dias: '180', ultima_calibracion: '', certificado: '', ultimo_mantenimiento: '',
}
type Errors = Partial<Record<keyof typeof FORM, string>>

function NuevoEquipo({ open, ubicaciones, onClose, onCreado }: { open: boolean; ubicaciones: string[]; onClose: () => void; onCreado: (id: string) => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ ...FORM, ultima_calibracion: hoyISO(), ultimo_mantenimiento: hoyISO() })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const { data: materiales = [] } = useQuery({ queryKey: ['inventario', 'materiales'], queryFn: () => apiData<MaterialView[]>('/inventario/materiales'), enabled: open })
  const fabricacion = form.procesos.includes('FABRICACION')

  function set<K extends keyof typeof FORM>(k: K, v: (typeof FORM)[K]) {
    setForm((p) => {
      const n = { ...p, [k]: v }
      // El tipo sugiere los procesos y la frecuencia (el autoclave se calibra cada seis meses)
      if (k === 'tipo') {
        const t = v as string
        if (!p.procesos.length || PROCESOS_POR_TIPO[p.tipo]?.join() === p.procesos.join()) n.procesos = PROCESOS_POR_TIPO[t] ?? []
        n.frecuencia_calibracion_dias = t === 'Esterilización' ? '180' : '365'
      }
      return n
    })
    setErrors((p) => {
      if (!p[k] && !(k === 'tipo' && p.procesos)) return p
      const n = { ...p }
      delete n[k]
      if (k === 'tipo') delete n.procesos
      return n
    })
  }
  function toggle<T extends string>(k: 'procesos' | 'materiales', v: T) {
    const actual = form[k] as T[]
    set(k, (actual.includes(v) ? actual.filter((x) => x !== v) : [...actual, v]) as never)
  }
  function cerrar() { setForm({ ...FORM, ultima_calibracion: hoyISO(), ultimo_mantenimiento: hoyISO() }); setErrors({}); onClose() }

  const proximaCal = form.ultima_calibracion ? new Date(new Date(`${form.ultima_calibracion}T12:00:00`).getTime() + Number(form.frecuencia_calibracion_dias) * 864e5).toISOString().slice(0, 10) : ''
  const nacioVencido = !!proximaCal && proximaCal < hoyISO()

  async function guardar() {
    const e: Errors = {}
    if (form.nombre.trim().length < 4) e.nombre = 'El nombre es requerido'
    if (!form.tipo) e.tipo = 'Selecciona el tipo'
    if (!form.marca.trim()) e.marca = 'La marca y modelo son requeridos'
    if (!form.serie.trim()) e.serie = 'El número de serie es requerido'
    if (!form.ubicacion.trim()) e.ubicacion = 'La ubicación es requerida'
    if (!form.procesos.length) e.procesos = 'Selecciona al menos un proceso'
    if (fabricacion && !form.materiales.length) e.materiales = 'Indica qué materiales procesa'
    if (!form.ultima_calibracion) e.ultima_calibracion = 'La fecha es requerida'
    else if (form.ultima_calibracion > hoyISO()) e.ultima_calibracion = 'No puede ser futura'
    if (!form.ultimo_mantenimiento) e.ultimo_mantenimiento = 'La fecha es requerida'
    else if (form.ultimo_mantenimiento > hoyISO()) e.ultimo_mantenimiento = 'No puede ser futura'
    if (Object.keys(e).length) { setErrors(e); toast.error(Object.values(e)[0]); return }
    setSaving(true)
    const res = await api<EquipoView>('/equipos', {
      method: 'POST',
      body: JSON.stringify({ ...form, materiales: fabricacion ? form.materiales : [], frecuencia_calibracion_dias: Number(form.frecuencia_calibracion_dias), frecuencia_mantenimiento_dias: Number(form.frecuencia_mantenimiento_dias) }),
    })
    setSaving(false)
    if (!res.ok) return toast.error(getApiError(res))
    if (res.data.estado === 'NO_APTO') toast.warning(`${res.data.codigo} registrado, pero queda bloqueado: ${res.data.motivo}`)
    else toast.success(`Equipo ${res.data.codigo} registrado y habilitado para ${res.data.procesos.map((p) => ETAPA[p].label.toLowerCase()).join(', ')}`)
    for (const k of ['equipos', 'alertas', 'caso']) queryClient.invalidateQueries({ queryKey: [k] })
    onCreado(res.data.id)
    cerrar()
  }

  return (
    <Modal open={open} onClose={cerrar} titulo="Nuevo equipo" ancho="max-w-2xl" footer={<><BotonCancelar onClick={cerrar} /><BotonGuardar onClick={guardar} cargando={saving}>Registrar equipo</BotonGuardar></>}>
      <Section label="Identificación">
        <Field label="Nombre *" error={errors.nombre}><input value={form.nombre} onChange={(e) => set('nombre', e.target.value)} placeholder="Ej. Impresora 3D alta temperatura (PEEK) #3" className={inputCls(!!errors.nombre)} /></Field>
        <Field label="Tipo *" error={errors.tipo}>
          <Chips value={form.tipo} onChange={(v) => set('tipo', v)} opciones={TIPOS_EQUIPO.map((t) => ({ value: t, label: t }))} error={!!errors.tipo} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Marca / modelo *" error={errors.marca}><input value={form.marca} onChange={(e) => set('marca', e.target.value)} placeholder="Ej. Apium P220" className={inputCls(!!errors.marca)} /></Field>
          <Field label="Serie *" error={errors.serie}><input value={form.serie} onChange={(e) => set('serie', e.target.value)} className={cn(inputCls(!!errors.serie), 'font-mono')} /></Field>
          <Field label="Ubicación *" error={errors.ubicacion}>
            <input value={form.ubicacion} onChange={(e) => set('ubicacion', e.target.value)} list="ubicaciones-equipos" placeholder="Ej. Sala limpia" className={inputCls(!!errors.ubicacion)} />
            <datalist id="ubicaciones-equipos">{ubicaciones.map((u) => <option key={u} value={u} />)}</datalist>
          </Field>
        </div>
      </Section>

      <Section label="Uso en producción">
        <Field label="Procesos donde se usa *" error={errors.procesos} hint="Solo se podrá seleccionar al registrar estas etapas de un caso">
          <div className="flex flex-wrap gap-1.5">
            {PROCESOS_EQUIPO.map((p) => {
              const on = form.procesos.includes(p)
              return (
                <button key={p} type="button" onClick={() => toggle('procesos', p)} className="rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors" style={{ background: on ? ETAPA[p].color : '#fff', color: on ? '#fff' : '#636e72', borderColor: errors.procesos ? '#e74c3c' : on ? ETAPA[p].color : '#e5e7eb' }}>
                  {ETAPA[p].label}
                </button>
              )
            })}
          </div>
        </Field>
        {fabricacion && (
          <Field label="Materiales que procesa *" error={errors.materiales} hint="En fabricación solo aparecerá para productos de estos materiales">
            <div className="flex flex-wrap gap-1.5">
              {materiales.map((m) => {
                const on = form.materiales.includes(m.id)
                return (
                  <button key={m.id} type="button" onClick={() => toggle('materiales', m.id)} className="rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors" style={{ background: on ? '#1d3461' : '#fff', color: on ? '#fff' : '#636e72', borderColor: errors.materiales ? '#e74c3c' : on ? '#1d3461' : '#e5e7eb' }}>
                    {m.nombre}
                  </button>
                )
              })}
            </div>
          </Field>
        )}
      </Section>

      <Section label="Metrología y mantenimiento">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Frecuencia de calibración"><Chips value={form.frecuencia_calibracion_dias} onChange={(v) => set('frecuencia_calibracion_dias', v)} opciones={FRECUENCIAS} /></Field>
          <Field label="Frecuencia de mantenimiento preventivo"><Chips value={form.frecuencia_mantenimiento_dias} onChange={(v) => set('frecuencia_mantenimiento_dias', v)} opciones={FRECUENCIAS} /></Field>
          <Field label="Última calibración *" error={errors.ultima_calibracion} hint={proximaCal && !errors.ultima_calibracion ? `Próxima: ${formatDate(proximaCal)}` : undefined}>
            <input type="date" value={form.ultima_calibracion} max={hoyISO()} onChange={(e) => set('ultima_calibracion', e.target.value)} className={inputCls(!!errors.ultima_calibracion)} />
          </Field>
          <Field label="Certificado de calibración"><input value={form.certificado} onChange={(e) => set('certificado', e.target.value)} placeholder="Ej. CAL-2026-0412" className={inputCls(false)} /></Field>
          <Field label="Último mantenimiento *" error={errors.ultimo_mantenimiento}>
            <input type="date" value={form.ultimo_mantenimiento} max={hoyISO()} onChange={(e) => set('ultimo_mantenimiento', e.target.value)} className={inputCls(!!errors.ultimo_mantenimiento)} />
          </Field>
        </div>
        {nacioVencido && <p className="flex items-center gap-1.5 rounded-md bg-[#fef9ee] px-3 py-2 text-xs text-[#d68910]"><Lock className="h-3.5 w-3.5" /> Con esa fecha la calibración ya está vencida: el equipo quedará bloqueado hasta registrar una nueva.</p>}
      </Section>
    </Modal>
  )
}
