'use client'

import { FiltroCiudad } from '@/components/shared/FiltroCiudad'
import { Bandera } from '@/components/shared/Bandera'
import {
  Badge, BotonCancelar, BotonGuardar, BotonPrimario, Chips, Delta, Field, FilterSelect, inputCls, KpiDot, LimpiarFiltros,
  MiniBarras, Modal, SearchInput, Segmentado,
} from '@/components/shared/ui'
import { api, apiData, getApiError, qs } from '@/lib/api'
import { PAISES, SALUD_CLIENTE, TIPO_CLIENTE } from '@/lib/constants'
import type { ClienteView } from '@/lib/mock/server'
import { cn, formatCOP, formatMoney } from '@/lib/utils'
import type { Cliente, Pais, TipoCliente } from '@/types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { MapaCalor, type Zona } from './MapaCalor'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

type Mercado = '' | 'CO' | 'INT'
/** DIST = distribuidores (clientes directos de Innmetec) · FINAL = clientes finales de los distribuidores */
type Nivel = 'DIST' | 'FINAL'
const TIPOS_FINALES: TipoCliente[] = ['EPS', 'IPS', 'COMERCIALIZADORA', 'PARTICULAR']

export function ClientesView() {
  const [search, setSearch] = useState('')
  const [nivel, setNivel] = useState<Nivel>('DIST')
  const [mercado, setMercado] = useState<Mercado>('')
  const [salud, setSalud] = useState('')
  const [tipo, setTipo] = useState('')
  const [zona, setZona] = useState<Zona | null>(null)
  const ciudades = zona?.ciudades.join(',') ?? ''
  const [nuevoOpen, setNuevoOpen] = useState(false)
  const searchParams = useSearchParams()
  const router = useRouter()
  useEffect(() => {
    if (searchParams.get('nuevo') === '1') { setNuevoOpen(true); router.replace('/clientes') }
    const c = searchParams.get('cliente')
    if (c) router.replace(`/clientes/${c}`)
  }, [searchParams, router])

  const finales = nivel === 'FINAL'
  // Los clientes finales solo existen en Colombia (en exportación el distribuidor es el cliente)
  const mercadoQ = finales ? 'CO' : mercado
  const filtros = { search, mercado: mercadoQ, salud: finales ? '' : salud, tipo: finales ? tipo : '', ciudades, nivel: finales ? 'FINAL' : '' }
  const { data: clientes = [], isLoading } = useQuery({ queryKey: ['clientes', filtros], queryFn: () => apiData<ClienteView[]>(`/clientes${qs(filtros)}`) })
  const conMapa = mercadoQ !== ''
  const { data: todos = [] } = useQuery({ queryKey: ['clientes', 'lista'], queryFn: () => apiData<ClienteView[]>('/clientes') })
  const { data: cuentas = [] } = useQuery({ queryKey: ['clientes', 'finales'], queryFn: () => apiData<ClienteView[]>('/clientes?nivel=FINAL') })

  const distribuidores = todos
  const nCo = todos.filter((c) => c.pais === 'CO').length
  const ventas = todos.reduce((s, c) => s + c.metricas.ventas_12m_cop, 0)
  const ventasInt = todos.filter((c) => c.pais !== 'CO').reduce((s, c) => s + c.metricas.ventas_12m_cop, 0)
  const enRiesgo = distribuidores.filter((c) => c.metricas.salud && c.metricas.salud.estado !== 'SALUDABLE').length
  const sinSeguimiento = distribuidores.filter((c) => (c.metricas.dias_sin_contacto ?? 999) > 30).length
  function cambiarNivel(v: Nivel) { setNivel(v); setZona(null); setTipo(''); setSalud('') }

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <KpiDot label="Distribuidores" value={distribuidores.length} dot="#0274be" sub={`${nCo} Colombia · ${distribuidores.length - nCo} exportación · ${cuentas.length} clientes finales`} />
          <KpiDot label="Ventas aprobadas 12 m" value={formatCOP(ventas, true)} dot="#27ae60" sub={`${ventas ? Math.round((ventasInt / ventas) * 100) : 0}% exportación`} />
          <KpiDot label="Saldo por cobrar" value={formatCOP(todos.reduce((s, c) => s + c.metricas.saldo_cop, 0), true)} dot="#2c4e9e" sub="equivalente COP" />
          <KpiDot label="Distribuidores a atender" value={enRiesgo} dot="#f39c12" sub="salud < 75" />
          <KpiDot label="Sin seguimiento" value={sinSeguimiento} dot="#e74c3c" sub="distribuidores · > 30 días" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Segmentado<Nivel>
            value={nivel}
            onChange={cambiarNivel}
            opciones={[
              { value: 'DIST', label: `Distribuidores · ${distribuidores.length}` },
              { value: 'FINAL', label: `Clientes finales · ${cuentas.length}` },
            ]}
          />
          <SearchInput value={search} onChange={setSearch} placeholder={finales ? 'Buscar EPS, IPS o ciudad...' : 'Buscar distribuidor, ciudad o ID fiscal...'} />
          {!finales && (
            <Segmentado<Mercado>
              value={mercado}
              onChange={(v) => { setMercado(v); setZona(null) }}
              opciones={[
                { value: '', label: 'Todos' },
                { value: 'CO', label: <><Bandera pais="CO" /> Colombia</> },
                { value: 'INT', label: 'Internacional' },
              ]}
            />
          )}
          {finales
            ? <FilterSelect value={tipo} onChange={setTipo} placeholder="Todos los tipos" options={TIPOS_FINALES.map((value) => ({ value, label: TIPO_CLIENTE[value].label }))} />
            : <FilterSelect value={salud} onChange={setSalud} placeholder="Toda la salud" options={Object.entries(SALUD_CLIENTE).map(([value, s]) => ({ value, label: s.label }))} />}
          <FiltroCiudad
            value={zona && zona.ciudades.length === 1 ? zona.ciudades[0]! : ''}
            onChange={(c) => setZona(c ? { id: `ciudad-${c}`, nombre: c, ciudades: [c] } : null)}
            mercado={mercadoQ}
          />
          <div className="ml-auto flex items-center gap-2">
            <LimpiarFiltros visible={!!(mercado || salud || tipo || zona)} onClick={() => { setMercado(''); setSalud(''); setTipo(''); setZona(null) }} />
            <BotonPrimario onClick={() => setNuevoOpen(true)}><Plus className="h-3.5 w-3.5" /> Nuevo</BotonPrimario>
          </div>
        </div>

        {finales && (
          <p className="-mt-1 rounded-lg border border-[#0274be]/15 bg-[#e6f2fa]/50 px-3 py-2 text-xs text-gray-600">
            Clientes de los distribuidores (EPS, IPS, comercializadoras y particulares). Innmetec no les factura: se mapean para ver dónde y para quién se mueve el producto (sell-out) y apoyar al distribuidor.
          </p>
        )}
        {conMapa ? (
          // Colombia / Internacional: 6 tarjetas visibles (2 × 3) y el mapa de calor al lado
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <ListaTarjetas clientes={clientes} cargando={isLoading} columnas="md:grid-cols-2" filas={3} />
              {!finales && mercadoQ === 'CO' && clientes.length <= 4 && cuentas.length > 0 && (
                <ResumenCuentas cuentas={cuentas} onVer={() => cambiarNivel('FINAL')} />
              )}
            </div>
            <MapaCalor mercado={mercadoQ === 'INT' ? 'INT' : 'CO'} zona={zona} onZona={setZona} className="h-[560px] lg:col-span-2 lg:h-[702px]" />
          </div>
        ) : (
          // Todos: 9 tarjetas visibles (3 × 3) y el resto con scroll
          <ListaTarjetas clientes={clientes} cargando={isLoading} columnas="md:grid-cols-2 xl:grid-cols-3" filas={3} />
        )}
      </div>
      <NuevoCliente open={nuevoOpen} onClose={() => setNuevoOpen(false)} />
    </>
  )
}

/** Colombia · distribuidores: a quién le venden RP Dental y JP Trading (sell-out por cliente final) */
function ResumenCuentas({ cuentas, onVer }: { cuentas: ClienteView[]; onVer: () => void }) {
  const total = cuentas.reduce((s, c) => s + c.metricas.ventas_12m_cop, 0) || 1
  const max = Math.max(1, ...cuentas.map((c) => c.metricas.ventas_12m_cop))
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-gray-50 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-[#1d3461]">Clientes finales de los distribuidores</p>
          <p className="text-[11px] text-gray-400">Sell-out aprobado 12 m · a precio Innmetec</p>
        </div>
        <button onClick={onVer} className="shrink-0 text-xs font-medium text-[#0274be] hover:underline">Ver los {cuentas.length} →</button>
      </div>
      <div className="divide-y divide-gray-50">
        {cuentas.slice(0, 8).map((c) => (
          <Link key={c.id} href={`/clientes/${c.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-gray-50">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-[#1d3461]">{c.nombre}</span>
              <span className="block truncate text-[11px] text-gray-400">{TIPO_CLIENTE[c.tipo].label} · vía {c.distribuidores.map((d) => d.nombre).join(' · ') || '—'}</span>
            </span>
            <span className="hidden w-28 sm:block">
              <span className="block h-1.5 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full bg-[#2c4e9e]" style={{ width: `${(c.metricas.ventas_12m_cop / max) * 100}%` }} /></span>
            </span>
            <span className="w-16 text-right text-xs font-semibold text-[#1d3461]">{formatCOP(c.metricas.ventas_12m_cop, true)}</span>
            <span className="w-10 text-right text-[11px] text-gray-500">{Math.round((c.metricas.ventas_12m_cop / total) * 100)}%</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

/** Alto fijo de cada tarjeta: permite limitar la vista a N filas y desplazar el resto */
const ALTO_TARJETA = 222
const GAP = 12

function ListaTarjetas({ clientes, cargando, columnas, filas }: { clientes: ClienteView[]; cargando: boolean; columnas: string; filas: number }) {
  const alto = filas * ALTO_TARJETA + (filas - 1) * GAP
  if (cargando) {
    return (
      <div className={cn('grid grid-cols-1 gap-3', columnas)}>
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="animate-pulse rounded-xl border border-gray-100 bg-white" style={{ height: ALTO_TARJETA }} />)}
      </div>
    )
  }
  if (clientes.length === 0) return <div className="rounded-xl border border-gray-100 bg-white px-4 py-12 text-center text-sm text-gray-400">Sin clientes con estos filtros</div>
  return (
    <div>
      <div className="overflow-y-auto pr-1 [scrollbar-width:thin]" style={{ maxHeight: alto }}>
        <div className={cn('grid grid-cols-1 gap-3', columnas)}>
          {clientes.map((c) => <TarjetaCliente key={c.id} c={c} />)}
        </div>
      </div>
      <p className="mt-2 text-right text-[11px] text-gray-400">{clientes.length} cliente{clientes.length === 1 ? '' : 's'}{clientes.length > 6 ? ' · desplaza para ver más' : ''}</p>
    </div>
  )
}

const pctM = (v: number | null) => (v === null ? '—' : `${Math.round(v)}%`)

function TarjetaCliente({ c }: { c: ClienteView }) {
  const m = c.metricas
  const esInt = c.pais !== 'CO'
  const final = c.tipo !== 'DISTRIBUIDOR'
  return (
    <Link href={`/clientes/${c.id}`} className="group flex flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm transition-colors hover:border-[#0274be]/40" style={{ height: ALTO_TARJETA }}>
      <div className="px-4 pb-3 pt-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-gray-500">
            <Bandera pais={c.pais} />
            <span className="truncate">{PAISES[c.pais].nombre} · {c.ciudad}</span>
          </span>
          {m.salud && <Badge cfg={{ ...SALUD_CLIENTE[m.salud.estado], label: `${SALUD_CLIENTE[m.salud.estado].label} · ${m.salud.score}` }} />}
          {final && <Badge cfg={TIPO_CLIENTE[c.tipo]} />}
        </div>
        <p className="mt-1.5 truncate text-[15px] font-semibold text-[#1d3461] group-hover:text-[#0274be]">{c.nombre}</p>
        <p className="truncate text-xs text-gray-400">
          {c.tipo === 'PARTICULAR' ? 'Pacientes o cirujanos que pagan directamente' : final ? c.territorio : `${TIPO_CLIENTE[c.tipo].label}${c.exclusivo ? ' exclusivo' : ''} · ${c.pais === 'CO' ? `${c.n_cuentas} clientes finales · ` : ''}${c.territorio}`}
          {esInt && <span className="ml-1 rounded bg-[#e6f2fa] px-1 text-[10px] font-semibold text-[#0274be]">{c.moneda}</span>}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-gray-50 px-4 py-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1 whitespace-nowrap text-[10px] uppercase tracking-wide text-gray-400">Ventas 12 m <Delta valor={m.crecimiento} className="normal-case tracking-normal" vacio={c.creado_en > new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10) ? 'nuevo' : ''} /></p>
          <p className="truncate text-sm font-bold text-[#1d3461]">{formatMoney(m.ventas_12m, c.moneda, true)}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wide text-gray-400" title={final ? 'Margen del distribuidor (sell-out) · margen de Innmetec' : 'Margen de Innmetec · margen del distribuidor con sus clientes finales'}>{final ? 'Margen dist.' : 'Margen'}</p>
          <p className="truncate text-sm font-bold text-[#1d3461]">
            {pctM(final ? m.margen.pct_dist : m.margen.pct)}
            <span className="ml-1 text-[11px] font-normal text-gray-400">{final ? `Inn ${pctM(m.margen.pct)}` : m.margen.pct_dist !== null ? `dist ${pctM(m.margen.pct_dist)}` : ''}</span>
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-gray-400">{final ? 'Aprobación' : `Meta ${new Date().getFullYear()}`}</p>
          {final ? (
            <p className="text-sm font-semibold text-[#1d3461]">{m.cotizaciones_12m ? `${m.tasa_aprobacion}%` : '—'} <span className="text-[11px] font-normal text-gray-400">{m.cotizaciones_12m} cot.</span></p>
          ) : m.meta_avance !== null ? (
            <div className="mt-1 flex items-center gap-1.5">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, m.meta_avance)}%`, background: m.meta_avance >= m.avance_esperado ? '#27ae60' : m.meta_avance >= m.avance_esperado * 0.75 ? '#f39c12' : '#e74c3c' }} />
              </div>
              <span className="text-[11px] font-medium text-gray-600">{m.meta_avance}%</span>
            </div>
          ) : <p className="text-sm text-gray-300">—</p>}
        </div>
      </div>
      <div className="px-4 pb-3">
        <MiniBarras valores={m.serie.map((s) => s.aprobado)} color={PAISES[c.pais].color} />
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-50 px-4 py-2.5 text-[11px]">
        {final ? (
          <>
            <span className="truncate text-gray-500">
              Vía <span className="font-medium text-[#1d3461]">{c.distribuidores.map((d) => (c.distribuidores.length > 1 ? `${d.nombre} ${d.part}%` : d.nombre)).join(' · ') || '—'}</span>
              {' · '}{m.casos_curso} en curso
            </span>
            <span className={cn('shrink-0', (m.dias_sin_cotizar ?? 999) > 60 ? 'font-medium text-[#e74c3c]' : 'text-gray-400')}>
              {m.dias_sin_cotizar === null ? 'Sin cotizaciones' : `Cotizó hace ${m.dias_sin_cotizar} d`}
            </span>
          </>
        ) : (
          <>
            <span className="truncate text-gray-500">
              Saldo <span className={cn('font-medium', m.vencido > 0 ? 'text-[#e74c3c]' : 'text-[#1d3461]')}>{formatMoney(m.saldo, c.moneda, true)}</span>
              {m.vencido > 0 && <span className="text-[#e74c3c]"> ({formatMoney(m.vencido, c.moneda, true)} vencido)</span>}
              {' · '}{m.casos_curso} casos en curso
            </span>
            <span className={cn('shrink-0', (m.dias_sin_contacto ?? 999) > 30 ? 'font-medium text-[#e74c3c]' : 'text-gray-400')}>
              {m.dias_sin_contacto === null ? 'Sin contacto' : m.dias_sin_contacto === 0 ? 'Contacto hoy' : `Contacto hace ${m.dias_sin_contacto} d`}
            </span>
          </>
        )}
      </div>
    </Link>
  )
}

const FORM = { nombre: '', tipo: 'DISTRIBUIDOR' as TipoCliente, distribuidor_id: '', pais: 'CO' as Pais, nit: '', ciudad: '', contacto: '', email: '', telefono: '', plazo_dias: '60', cupo: '', incoterm: '' }
type Errors = Partial<Record<keyof typeof FORM, string>>

function NuevoCliente({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const [form, setForm] = useState(FORM)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const cfg = PAISES[form.pais]
  const final = form.tipo !== 'DISTRIBUIDOR'
  const { data: distCo = [] } = useQuery({ queryKey: ['clientes', 'dist-co'], queryFn: () => apiData<ClienteView[]>('/clientes?mercado=CO'), enabled: open })
  function set<K extends keyof typeof FORM>(field: K, value: (typeof FORM)[K]) {
    setForm((p) => ({ ...p, [field]: value }))
    if (errors[field]) setErrors((p) => { const n = { ...p }; delete n[field]; return n })
  }
  function cerrar() { setForm(FORM); setErrors({}); onClose() }
  async function guardar() {
    const e: Errors = {}
    if (!form.nombre.trim()) e.nombre = 'La razón social es requerida'
    if (final && !form.distribuidor_id) e.distribuidor_id = 'Selecciona el distribuidor que lo atiende'
    if (form.pais === 'CO' && !/^\d{3}\.?\d{3}\.?\d{3}-?\d$/.test(form.nit)) e.nit = 'Formato de NIT: 900.123.456-7'
    if (form.pais !== 'CO' && form.nit.replace(/\D/g, '').length < 8) e.nit = `${cfg.idFiscal} inválido (mínimo 8 dígitos)`
    if (!form.ciudad.trim()) e.ciudad = 'La ciudad es requerida'
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) e.email = 'Correo inválido'
    if (form.telefono && form.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Mínimo 7 dígitos'
    if (Object.keys(e).length) { setErrors(e); toast.error(Object.values(e)[0]); return }
    setSaving(true)
    const res = await api<Cliente>('/clientes', { method: 'POST', body: JSON.stringify({ ...form, plazo_dias: parseInt(form.plazo_dias, 10) || 0, cupo: parseInt(form.cupo, 10) || 0 }) })
    setSaving(false)
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`${TIPO_CLIENTE[res.data.tipo].label} ${res.data.nombre} creado en ${PAISES[res.data.pais].nombre}`)
    queryClient.invalidateQueries({ queryKey: ['clientes'] })
    cerrar()
    router.push(`/clientes/${res.data.id}`)
  }
  return (
    <Modal open={open} onClose={cerrar} titulo="Nuevo cliente" footer={<><BotonCancelar onClick={cerrar} /><BotonGuardar onClick={guardar} cargando={saving}>Crear cliente</BotonGuardar></>}>
      <p className="rounded-md bg-gray-50 px-3 py-2 text-[11px] text-gray-500">En producción los clientes nacen en Zoho CRM y llegan por webhook; aquí se completan los datos fiscales, de crédito y de exportación.</p>
      <Field label="Tipo *">
        <Chips<TipoCliente> value={form.tipo} onChange={(v) => { set('tipo', v); if (v !== 'DISTRIBUIDOR') set('pais', 'CO') }} opciones={(['DISTRIBUIDOR', 'EPS', 'IPS', 'COMERCIALIZADORA'] as TipoCliente[]).map((t) => ({ value: t, label: t === 'DISTRIBUIDOR' ? 'Distribuidor (cliente directo)' : `${TIPO_CLIENTE[t].label} (cliente final)` }))} />
      </Field>
      {final && (
        <Field label="Distribuidor que lo atiende *" error={errors.distribuidor_id}>
          <Chips value={form.distribuidor_id} onChange={(v) => set('distribuidor_id', v)} opciones={distCo.map((d) => ({ value: d.id, label: d.nombre }))} />
        </Field>
      )}
      <Field label="País *">
        <div className="flex flex-wrap gap-1.5">
          {(final ? (['CO'] as Pais[]) : (Object.keys(PAISES) as Pais[])).map((p) => (
            <button key={p} type="button" onClick={() => set('pais', p)} className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors', form.pais === p ? 'border-[#1d3461] bg-[#1d3461] text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50')}>
              <Bandera pais={p} /> {PAISES[p].nombre}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Razón social *" error={errors.nombre}><input value={form.nombre} onChange={(e) => set('nombre', e.target.value)} className={inputCls(!!errors.nombre)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`${cfg.idFiscal} *`} error={errors.nit}><input value={form.nit} onChange={(e) => set('nit', e.target.value)} placeholder={form.pais === 'CO' ? '900.123.456-7' : ''} className={inputCls(!!errors.nit)} /></Field>
        <Field label="Ciudad *" error={errors.ciudad}><input value={form.ciudad} onChange={(e) => set('ciudad', e.target.value)} className={inputCls(!!errors.ciudad)} /></Field>
        <Field label="Contacto principal"><input value={form.contacto} onChange={(e) => set('contacto', e.target.value)} className={inputCls(false)} /></Field>
        <Field label="Correo" error={errors.email}><input value={form.email} onChange={(e) => set('email', e.target.value)} className={inputCls(!!errors.email)} /></Field>
        <Field label="Teléfono" error={errors.telefono}><input value={form.telefono} onChange={(e) => set('telefono', e.target.value)} placeholder={form.pais === 'CO' ? '+57 300 000 0000' : 'Con indicativo del país'} className={inputCls(!!errors.telefono)} /></Field>
        {!final && <Field label={`Cupo de crédito (${cfg.moneda})`}><input value={form.cupo} onChange={(e) => set('cupo', e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" className={inputCls(false)} /></Field>}
        {!final && <Field label="Plazo (días)" ><Chips value={form.plazo_dias} onChange={(v) => set('plazo_dias', v)} opciones={['0', '30', '45', '60', '90'].map((d) => ({ value: d, label: d === '0' ? 'Contado' : d }))} /></Field>}
        {form.pais !== 'CO' && <Field label="Incoterm" hint="Ej. CIP Lima (LIM)"><input value={form.incoterm} onChange={(e) => set('incoterm', e.target.value)} placeholder={`CIP ${form.ciudad || 'ciudad destino'}`} className={inputCls(false)} /></Field>}
      </div>
      {form.pais !== 'CO' && (
        <p className="rounded-md border border-[#0274be]/20 bg-[#e6f2fa]/50 px-3 py-2 text-[11px] text-gray-600">
          Exportación: el cliente factura en <b>{cfg.moneda}</b> con la lista de exportación. Solo podrá cotizar las líneas con registro <b>{cfg.autoridad}</b> vigente en {cfg.nombre}.
        </p>
      )}
    </Modal>
  )
}
