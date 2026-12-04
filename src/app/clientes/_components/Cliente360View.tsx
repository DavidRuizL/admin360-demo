'use client'

import { Bandera } from '@/components/shared/Bandera'
import {
  Badge, Barra, BotonCancelar, BotonGuardar, BotonPrimario, BotonSecundario, CardShell, Chips, Dato, Delta, Field, FilaVacia,
  FilasSkeleton, inputCls, KpiCard, Modal, Paginacion, SkeletonCard, Tabs, Td, Th,
} from '@/components/shared/ui'
import { api, apiData, apiList, getApiError, qs } from '@/lib/api'
import { SLA_CFG } from '@/app/quejas/_components/QuejasView'
import { CHART, ESTADO_COTIZACION, ESTADO_QUEJA, ESTADO_REGISTRO, ETAPA, LINEA, MESES, PAISES, SALUD_CLIENTE, SEVERIDAD_QUEJA, TIPO_CLIENTE, TIPO_INTERACCION, TIPO_QUEJA } from '@/lib/constants'
import type { CasoView, ClienteView, CotizacionView, EventoTimeline, FacturaView, QuejaView, RegistroSanitarioView, ResumenMotivos } from '@/lib/mock/server'
import { MotivosBarras } from '@/components/shared/MotivosNoAprobacion'
import { CadenaMargen } from '@/components/shared/CadenaMargen'
import type { Margen } from '@/lib/mock/server'
import { cn, formatCOP, formatDate, formatMoney, hoyISO, iniciales } from '@/lib/utils'
import type { Contacto, Interaccion, Linea, TipoCliente, TipoInteraccion } from '@/types'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, CalendarClock, CheckCircle2, CircleDollarSign, FileText, Mail, MessageSquarePlus, MessageSquareWarning, Package, Phone, Plane, Plus, Receipt,
  ShieldCheck, UserPlus,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'

interface ClienteDetalle extends ClienteView {
  ejecutivo_cargo: string
  serie: { mes: string; cotizado: number; aprobado: number; facturado: number; recaudado: number }[]
  por_linea: { linea: Linea; valor: number; casos: number }[]
  instituciones: { id: string; nombre: string; ciudad: string; casos: number; valor: number }[]
  especialistas: { id: string; nombre: string; especialidad: string; casos: number; valor: number }[]
  interacciones: (Interaccion & { usuario: string })[]
  timeline: EventoTimeline[]
  registros: RegistroSanitarioView[]
  trm_actual: number
  cuentas_finales: CuentaFinal[]
  motivos: ResumenMotivos
}

interface CuentaFinal {
  id: string
  nombre: string
  tipo: TipoCliente
  ventas: number
  cotizaciones: number
  aprobadas: number
  pendientes: number
  tasa_aprobacion: number
  crecimiento: number | null
  ciudades: string[]
  ultima_cotizacion: string | null
  dias_sin_cotizar: number | null
  margen: Margen
  part: number
}

type Tab = 'resumen' | 'cuentas' | 'cotizaciones' | 'casos' | 'cartera' | 'quejas' | 'contactos'

const mesCorto = (m: string) => `${(MESES[parseInt(m.slice(5), 10) - 1] ?? '').slice(0, 3)} ${m.slice(2, 4)}`

const ICONO_EVENTO: Record<EventoTimeline['tipo'], { icon: React.ElementType; color: string }> = {
  COTIZACION: { icon: FileText, color: '#0274be' },
  APROBACION: { icon: CheckCircle2, color: '#27ae60' },
  ENTREGA: { icon: Package, color: '#16a085' },
  DESPACHO: { icon: Plane, color: '#16a085' },
  FACTURA: { icon: Receipt, color: '#2c4e9e' },
  RECAUDO: { icon: CircleDollarSign, color: '#27ae60' },
  INTERACCION: { icon: MessageSquarePlus, color: '#8e44ad' },
  QUEJA: { icon: MessageSquareWarning, color: '#e74c3c' },
}

export function Cliente360View({ id }: { id: string }) {
  const [tab, setTab] = useState<Tab>('resumen')
  const [interaccionOpen, setInteraccionOpen] = useState(false)
  const [contactoOpen, setContactoOpen] = useState(false)
  const { data: c, isLoading, isError } = useQuery({ queryKey: ['cliente', id], queryFn: () => apiData<ClienteDetalle>(`/clientes/${id}`) })

  if (isError) {
    return (
      <div className="rounded-xl border border-gray-100 bg-white px-4 py-12 text-center text-sm text-gray-500">
        Cliente no encontrado. <Link href="/clientes" className="font-medium text-[#0274be] hover:underline">Volver a clientes</Link>
      </div>
    )
  }

  const m = c?.metricas
  const mon = c?.moneda ?? 'COP'
  const esInt = !!c && c.pais !== 'CO'
  /** Cliente final de un distribuidor: Innmetec no le factura; se sigue su sell-out */
  const final = !!c && c.tipo !== 'DISTRIBUIDOR'

  return (
    <div className="flex flex-col gap-4">
      <Link href="/clientes" className="flex w-fit items-center gap-1 text-xs font-medium text-gray-500 hover:text-[#0274be]">
        <ArrowLeft className="h-3.5 w-3.5" /> Clientes 360
      </Link>

      {/* Encabezado */}
      {isLoading || !c || !m ? (
        <div className="h-40 animate-pulse rounded-xl border border-gray-100 bg-white" />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="h-1" style={{ background: PAISES[c.pais].color }} />
          <div className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs text-gray-500"><Bandera pais={c.pais} className="h-3.5 w-[21px]" /> {PAISES[c.pais].nombre} · {c.ciudad}{c.departamento !== '—' && c.departamento !== c.ciudad ? `, ${c.departamento}` : ''}</p>
                <p className="mt-1 text-xl font-bold text-[#1d3461]">{c.nombre}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge cfg={{ ...TIPO_CLIENTE[c.tipo], label: final ? `Cliente final · ${TIPO_CLIENTE[c.tipo].label}` : `${TIPO_CLIENTE[c.tipo].label}${c.exclusivo ? ' exclusivo' : ''}` }} />
                  {m.salud && <Badge cfg={{ ...SALUD_CLIENTE[m.salud.estado], label: `${SALUD_CLIENTE[m.salud.estado].label} · ${m.salud.score}/100` }} />}
                  {esInt && <Badge cfg={{ label: `Exportación · ${c.moneda}`, bg: '#e6f2fa', color: '#0274be' }} />}
                  <span className="text-[11px] text-gray-400">Cliente desde {formatDate(c.creado_en, 'MMM yyyy')}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {!final && <BotonSecundario onClick={() => setInteraccionOpen(true)}><MessageSquarePlus className="h-3.5 w-3.5" /> Registrar interacción</BotonSecundario>}
                <Link href={final ? `/cotizaciones?nuevo=1&cliente=${c.distribuidores[0]?.id ?? c.distribuidor_id ?? ''}&cuenta=${c.id}` : `/cotizaciones?nuevo=1&cliente=${c.id}`} className="flex h-8 items-center gap-1.5 rounded-md bg-[#0274be] px-3 text-sm font-medium text-white hover:bg-[#025e9a]"><Plus className="h-3.5 w-3.5" /> Nueva cotización</Link>
              </div>
            </div>
            {final ? (
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-gray-50 pt-3 md:grid-cols-4">
                <Dato label="Compra a través de" value={c.distribuidores.length ? <span className="flex flex-wrap gap-x-2">{c.distribuidores.map((d) => <Link key={d.id} href={`/clientes/${d.id}`} className="font-medium text-[#0274be] hover:underline">{d.nombre}{c.distribuidores.length > 1 ? ` · ${d.part}%` : ''}</Link>)}</span> : '—'} />
                <Dato label="Territorio" value={c.territorio} />
                <Dato label="Comercial de la zona" value={c.ejecutivo} />
                <Dato label="Facturación" value="La hace el distribuidor" />
              </div>
            ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-gray-50 pt-3 md:grid-cols-3 xl:grid-cols-6">
              <Dato label={PAISES[c.pais].idFiscal} value={c.nit} />
              <Dato label="Territorio" value={c.territorio} />
              <Dato label="Ejecutivo de cuenta" value={c.ejecutivo} />
              <Dato label="Condiciones" value={`${c.plazo_dias ? `${c.plazo_dias} días` : 'Contado'}${c.cupo ? ` · cupo ${formatMoney(c.cupo, mon, true)}` : ''}`} />
              <Dato label={esInt ? 'Incoterm' : 'Moneda'} value={esInt ? c.incoterm : 'COP'} />
              <Dato label="Contrato de distribución" value={c.contrato_vence ? <span className={cn(c.contrato_vence <= addDiasISO(60) && 'font-medium text-[#e74c3c]')}>hasta {formatDate(c.contrato_vence)}</span> : '—'} />
            </div>
            )}
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {!c || !m ? Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />) : (
          <>
            <KpiCard label="Ventas aprobadas 12 m" value={formatMoney(m.ventas_12m, mon, true)} sub={<>{esInt ? `≈ ${formatCOP(m.ventas_12m_cop, true)} · ` : ''}<Delta valor={m.crecimiento} vacio={c.creado_en > new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10) ? "nuevo" : "—"} /> sem.</>} accent="#27ae60" />
            {final
              ? <KpiCard label="Margen del distribuidor" value={m.margen.pct_dist !== null ? `${Math.round(m.margen.pct_dist)}%` : '—'} sub={m.margen.precio_cliente ? `vende en ${formatCOP(m.margen.precio_cliente, true)} · ${(m.margen.precio_cliente / Math.max(1, m.margen.ventas)).toLocaleString('es-CO', { maximumFractionDigits: 1 })}× precio Innmetec` : 'Sin sell-out'} accent="#d68910" />
              : c.pais === 'CO'
                ? <KpiCard label={`Meta ${new Date().getFullYear()}`} value={m.meta_avance !== null ? `${m.meta_avance}%` : '—'} sub={c.meta_anual ? `de ${formatMoney(c.meta_anual, mon, true)} · esperado ${m.avance_esperado}% · ${c.n_cuentas} clientes finales` : 'Sin meta'} subColor={m.meta_avance !== null && m.meta_avance >= m.avance_esperado ? 'text-[#27ae60]' : 'text-[#f39c12]'} accent="#0274be" />
                : <KpiCard label={`Meta ${new Date().getFullYear()}`} value={m.meta_avance !== null ? `${m.meta_avance}%` : '—'} sub={c.meta_anual ? `de ${formatMoney(c.meta_anual, mon, true)} · esperado ${m.avance_esperado}%` : 'Sin meta'} subColor={m.meta_avance !== null && m.meta_avance >= m.avance_esperado ? 'text-[#27ae60]' : 'text-[#f39c12]'} accent="#0274be" />}
            <KpiCard label="Conversión 12 m" value={`${m.tasa_aprobacion}%`} sub={`${m.aprobadas_12m} de ${m.cotizaciones_12m} cotizaciones`} accent="#2c4e9e" />
            <KpiCard label="Margen Innmetec" value={m.margen.pct !== null ? `${Math.round(m.margen.pct)}%` : '—'} sub={`${formatCOP(m.margen.margen, true)} · ticket ${formatMoney(m.ticket_promedio, mon, true)}`} accent="#7db3e1" />
            <KpiCard label="Casos en curso" value={m.casos_curso} sub={final && !m.casos_atrasados ? (m.dias_sin_cotizar === null ? 'Sin cotizaciones' : `Última cotización hace ${m.dias_sin_cotizar} d`) : m.casos_atrasados ? `${m.casos_atrasados} atrasado(s)` : 'Sin atrasos'} subColor={m.casos_atrasados ? 'text-[#e74c3c]' : 'text-[#27ae60]'} accent="#16a085" />
            {final
              ? <KpiCard label="Quejas 12 m" value={m.quejas_12m} sub={m.quejas_abiertas ? `${m.quejas_abiertas} abierta(s)` : 'Ninguna abierta'} subColor={m.quejas_abiertas ? 'text-[#e74c3c]' : 'text-[#27ae60]'} accent={m.quejas_abiertas ? '#e74c3c' : '#27ae60'} />
              : <KpiCard label="Saldo por cobrar" value={formatMoney(m.saldo, mon, true)} sub={`${m.vencido ? `${formatMoney(m.vencido, mon, true)} vencido` : 'Al día'}${m.dias_pago !== null ? ` · paga en ${m.dias_pago} d` : ''}`} subColor={m.vencido ? 'text-[#e74c3c]' : 'text-[#27ae60]'} accent={m.vencido ? '#e74c3c' : '#27ae60'} />}
          </>
        )}
      </div>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'resumen' as Tab, label: 'Resumen' },
          ...(c && c.cuentas_finales.length ? [{ value: 'cuentas' as Tab, label: 'Clientes finales', count: c.cuentas_finales.length }] : []),
          { value: 'cotizaciones' as Tab, label: 'Cotizaciones', count: m?.cotizaciones_12m },
          { value: 'casos' as Tab, label: 'Casos', count: m?.casos_curso },
          ...(final ? [] : [{ value: 'cartera' as Tab, label: 'Cartera' }]),
          { value: 'quejas' as Tab, label: 'Quejas', count: m?.quejas_abiertas || undefined },
          { value: 'contactos' as Tab, label: 'Contactos', count: c?.contactos.length },
        ]}
      />

      {c && m && tab === 'resumen' && <Resumen c={c} onInteraccion={() => setInteraccionOpen(true)} onCuentas={() => setTab('cuentas')} />}
      {c && tab === 'cuentas' && <TablaCuentas c={c} />}
      {c && tab === 'cotizaciones' && <TablaCotizaciones clienteId={c.id} />}
      {c && tab === 'casos' && <TablaCasos clienteId={c.id} />}
      {c && tab === 'cartera' && <TablaCartera clienteId={c.id} />}
      {c && tab === 'quejas' && <TablaQuejas clienteId={c.id} />}
      {c && tab === 'contactos' && <Contactos c={c} onNuevo={() => setContactoOpen(true)} />}

      {c && <NuevaInteraccion clienteId={c.id} nombre={c.nombre} esInt={esInt} open={interaccionOpen} onClose={() => setInteraccionOpen(false)} />}
      {c && <NuevoContacto clienteId={c.id} open={contactoOpen} onClose={() => setContactoOpen(false)} />}
    </div>
  )
}

function addDiasISO(n: number) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

// ── Resumen ──────────────────────────────────────────────────────────────────
function Resumen({ c, onInteraccion, onCuentas }: { c: ClienteDetalle; onInteraccion: () => void; onCuentas: () => void }) {
  const m = c.metricas
  const mon = c.moneda
  const final = c.tipo !== 'DISTRIBUIDOR'
  const tick = (v: number) => (mon === 'USD' ? `US$${Math.round(v / 1000)}K` : mon === 'EUR' ? `€${Math.round(v / 1000)}K` : `$${Math.round(v / 1_000_000)}M`)
  const maxLinea = Math.max(1, ...c.por_linea.map((x) => x.valor))
  const maxInst = Math.max(1, ...c.instituciones.map((x) => x.valor))

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <CardShell title={final ? 'Compras a través de los distribuidores' : 'Comportamiento comercial'} subtitle={`Últimos 18 meses · ${mon === 'USD' ? 'dólares (USD)' : mon === 'EUR' ? 'euros (EUR)' : 'pesos (COP)'}${final ? ' · precio Innmetec' : ''}`}>
          <div className="h-72 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={c.serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f2f5" vertical={false} />
                <XAxis dataKey="mes" tickFormatter={mesCorto} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval={1} />
                <YAxis tickFormatter={tick} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip formatter={(v: number) => formatMoney(v, mon)} labelFormatter={(l: string) => mesCorto(l)} contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} />
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                <Bar dataKey="cotizado" name="Cotizado" fill={CHART.celeste} radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="aprobado" name="Aprobado" fill={PAISES[c.pais].color} radius={[3, 3, 0, 0]} maxBarSize={18} />
                {!final && <Line dataKey="recaudado" name="Recaudado" stroke={CHART.verde} strokeWidth={2} dot={{ r: 2 }} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </CardShell>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <CardShell title="Mezcla por línea" subtitle="Aprobado últimos 12 meses">
            <div className="space-y-2.5 p-4">
              {c.por_linea.length === 0 && <p className="py-4 text-center text-xs text-gray-400">Sin ventas aprobadas</p>}
              {c.por_linea.map((r) => (
                <div key={r.linea} className="flex items-center gap-3">
                  <span className="w-20 truncate text-right text-xs text-gray-500">{LINEA[r.linea].label}</span>
                  <Barra valor={r.valor} max={maxLinea} color={LINEA[r.linea].color} />
                  <span className="w-20 text-right text-xs font-medium text-[#1d3461]">{formatMoney(r.valor, mon, true)}</span>
                </div>
              ))}
            </div>
          </CardShell>
          <CardShell title="Dónde opera" subtitle="Instituciones y especialistas atendidos (12 m)">
            <div className="divide-y divide-gray-50">
              {c.instituciones.slice(0, 3).map((i) => (
                <div key={i.id} className="flex items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-[#1d3461]">{i.nombre}</span><span className="text-[11px] text-gray-400">{i.ciudad} · {i.casos} casos</span></span>
                  <span className="w-16"><Barra valor={i.valor} max={maxInst} color={CHART.marino} /></span>
                </div>
              ))}
              {c.especialistas.slice(0, 3).map((e) => (
                <div key={e.id} className="flex items-center gap-2.5 px-4 py-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef1fb] text-[9px] font-bold text-[#2c4e9e]">{iniciales(e.nombre)}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-gray-600">{e.nombre} <span className="text-gray-400">· {e.especialidad}</span></span>
                  <span className="text-[11px] text-gray-400">{e.casos}</span>
                </div>
              ))}
              {c.instituciones.length === 0 && <p className="px-4 py-6 text-center text-xs text-gray-400">Sin casos en los últimos 12 meses</p>}
            </div>
          </CardShell>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {c.cuentas_finales.length > 0 && (
          <CardShell title="Principales clientes finales" subtitle="Sell-out del distribuidor · aprobado 12 m" action={<button onClick={onCuentas} className="text-xs font-medium text-[#0274be] hover:underline">Ver los {c.cuentas_finales.length} →</button>}>
            <div className="divide-y divide-gray-50">
              {c.cuentas_finales.slice(0, 5).map((k) => (
                <Link key={k.id} href={`/clientes/${k.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-gray-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-[#1d3461]">{k.nombre}</span>
                    <span className="block truncate text-[11px] text-gray-400">{TIPO_CLIENTE[k.tipo].label} · {k.ciudades.slice(0, 2).join(', ')}</span>
                  </span>
                  <span className="w-14"><Barra valor={k.part} max={Math.max(1, c.cuentas_finales[0]!.part)} color={CHART.marino} /></span>
                  <span className="w-10 text-right text-[11px] font-medium text-[#1d3461]">{k.part.toLocaleString('es-CO')}%</span>
                </Link>
              ))}
            </div>
          </CardShell>
        )}
        <CardShell title="Margen por nivel" subtitle="Casos aprobados · últimos 12 meses · COP">
          <CadenaMargen m={m.margen} />
        </CardShell>
        <CardShell title="Por qué no se aprueban" subtitle={c.motivos.no_aprobadas ? `${c.motivos.no_aprobadas} de ${c.motivos.decididas} decididas · últimos 12 meses` : 'Últimos 12 meses'}>
          <MotivosBarras r={c.motivos} moneda={c.moneda} />
        </CardShell>
        {m.salud && (
          <CardShell title="Salud del cliente" subtitle="Ventas, cartera, contacto y meta">
            <div className="p-4">
              <div className="flex items-center gap-4">
                <Anillo valor={m.salud.score} color={SALUD_CLIENTE[m.salud.estado].color} />
                <div>
                  <p className="text-sm font-semibold" style={{ color: SALUD_CLIENTE[m.salud.estado].color }}>{SALUD_CLIENTE[m.salud.estado].label}</p>
                  <p className="text-[11px] text-gray-400">Puntaje calculado a diario</p>
                </div>
              </div>
              <ul className="mt-3 space-y-1.5">
                {m.salud.factores.map((f) => (
                  <li key={f.texto} className="flex items-start gap-2 text-xs text-gray-600">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: f.tono === 'bueno' ? '#27ae60' : f.tono === 'malo' ? '#e74c3c' : '#f39c12' }} />
                    {f.texto}
                  </li>
                ))}
              </ul>
            </div>
          </CardShell>
        )}

        {!final && (
          <div className={cn('rounded-xl border px-4 py-3 shadow-sm', m.proxima_accion?.fecha && m.proxima_accion.fecha < hoyISO() ? 'border-red-100 bg-[#fdf0ef]' : 'border-[#0274be]/20 bg-[#e6f2fa]/50')}>
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-500"><CalendarClock className="h-3.5 w-3.5" /> Próxima acción</p>
            {m.proxima_accion ? (
              <>
                <p className="mt-1 text-sm font-medium text-[#1d3461]">{m.proxima_accion.texto}</p>
                <p className={cn('text-[11px]', m.proxima_accion.fecha && m.proxima_accion.fecha < hoyISO() ? 'font-medium text-[#e74c3c]' : 'text-gray-500')}>
                  {m.proxima_accion.fecha ? (m.proxima_accion.fecha < hoyISO() ? `Vencida desde ${formatDate(m.proxima_accion.fecha)}` : `Para el ${formatDate(m.proxima_accion.fecha)}`) : 'Sin fecha'}
                </p>
              </>
            ) : <p className="mt-1 text-sm text-gray-500">Sin acciones pendientes</p>}
            <button onClick={onInteraccion} className="mt-2 text-xs font-medium text-[#0274be] hover:underline">Registrar interacción →</button>
          </div>
        )}

        {c.registros.length > 0 && (
          <CardShell title={`Registro sanitario · ${PAISES[c.pais].autoridad}`} subtitle={`Líneas habilitadas para vender en ${PAISES[c.pais].nombre}`} action={<ShieldCheck className="h-4 w-4 text-gray-300" />}>
            <div className="divide-y divide-gray-50">
              {c.registros.map((r) => (
                <div key={r.linea} className="flex items-center justify-between gap-2 px-4 py-1.5">
                  <span className="text-xs text-gray-600">{LINEA[r.linea].label}</span>
                  <span className="flex items-center gap-2">
                    {r.estado === 'POR_VENCER' && r.dias_para_vencer !== null && <span className="text-[10px] text-[#d68910]">{r.dias_para_vencer} d</span>}
                    <Badge cfg={ESTADO_REGISTRO[r.estado]} />
                  </span>
                </div>
              ))}
            </div>
          </CardShell>
        )}

        <CardShell title="Actividad reciente" subtitle={final ? 'Cotizaciones, casos y quejas' : 'Comercial, producción, cartera y relación'}>
          <div className="max-h-[26rem] overflow-y-auto px-4 py-3">
            <ol className="relative space-y-3 border-l border-gray-100 pl-4">
              {c.timeline.slice(0, 16).map((e, i) => {
                const I = ICONO_EVENTO[e.tipo]
                const contenido = (
                  <>
                    <span className="absolute -left-[9px] flex h-4 w-4 items-center justify-center rounded-full bg-white ring-2 ring-white"><I.icon className="h-3.5 w-3.5" style={{ color: I.color }} /></span>
                    <p className="text-[10px] text-gray-400">{formatDate(e.fecha, 'dd MMM yyyy')}</p>
                    <p className="line-clamp-2 text-xs font-medium text-[#1d3461]">{e.titulo}</p>
                    <p className="line-clamp-1 text-[11px] text-gray-400">{e.detalle}</p>
                  </>
                )
                return (
                  <li key={`${e.tipo}-${i}`} className="relative">
                    {e.href ? <Link href={e.href} className="block rounded hover:bg-gray-50">{contenido}</Link> : contenido}
                  </li>
                )
              })}
            </ol>
          </div>
        </CardShell>
      </div>
    </div>
  )
}

function Anillo({ valor, color }: { valor: number; color: string }) {
  const r = 26
  const circ = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0 -rotate-90">
      <circle cx="32" cy="32" r={r} fill="none" stroke="#f1f2f6" strokeWidth="7" />
      <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(valor / 100) * circ} ${circ}`} />
      <text x="32" y="37" textAnchor="middle" className="rotate-90 fill-[#1d3461] text-[15px] font-bold" style={{ transformOrigin: '32px 32px' }}>{valor}</text>
    </svg>
  )
}

// ── Clientes finales del distribuidor ────────────────────────────────────────
function TablaCuentas({ c }: { c: ClienteDetalle }) {
  const max = Math.max(1, ...c.cuentas_finales.map((k) => k.part))
  return (
    <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
      <div className="border-b border-gray-50 px-4 py-3">
        <p className="text-sm font-semibold text-[#1d3461]">Clientes finales de {c.nombre}</p>
        <p className="text-[11px] text-gray-400">EPS, IPS, comercializadoras y particulares a los que el distribuidor cotizó en los últimos 12 meses · valores a precio Innmetec</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Cliente final</Th><Th className="hidden md:table-cell">Ciudades</Th><Th className="text-right">Cotiz.</Th><Th className="text-right">Aprobación</Th><Th className="text-right">Aprobado 12 m</Th><Th className="hidden lg:table-cell">Participación</Th><Th className="text-right">Margen dist.</Th><Th className="text-right">Margen Inn.</Th><Th className="hidden xl:table-cell">Semestre</Th><Th className="hidden md:table-cell">Última</Th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {c.cuentas_finales.map((k) => (
              <tr key={k.id} className="hover:bg-gray-50/80">
                <Td className="max-w-[240px]"><Link href={`/clientes/${k.id}`} className="block truncate font-medium text-[#0274be] hover:underline">{k.nombre}</Link><p className="text-[11px] text-gray-400">{TIPO_CLIENTE[k.tipo].label}</p></Td>
                <Td className="hidden max-w-[200px] truncate text-xs text-gray-500 md:table-cell">{k.ciudades.slice(0, 3).join(', ')}</Td>
                <Td className="text-right text-gray-600">{k.cotizaciones}{k.pendientes > 0 && <p className="text-[10px] text-[#d68910]">{k.pendientes} sin respuesta</p>}</Td>
                <Td className={cn('text-right font-medium', k.tasa_aprobacion >= 70 ? 'text-[#27ae60]' : k.tasa_aprobacion >= 45 ? 'text-[#d68910]' : 'text-[#e74c3c]')}>{k.cotizaciones - k.pendientes > 0 ? `${k.tasa_aprobacion}%` : '—'}</Td>
                <Td className="whitespace-nowrap text-right font-medium text-[#1d3461]">{formatMoney(k.ventas, c.moneda, true)}</Td>
                <Td className="hidden lg:table-cell"><span className="flex items-center gap-2"><span className="w-24"><Barra valor={k.part} max={max} color={CHART.marino} /></span><span className="text-xs text-gray-600">{k.part.toLocaleString('es-CO')}%</span></span></Td>
                <Td className={cn('whitespace-nowrap text-right font-medium', (k.margen.pct_dist ?? 0) < 12 ? 'text-[#e74c3c]' : 'text-[#d68910]')}>{k.margen.pct_dist !== null ? `${Math.round(k.margen.pct_dist)}%` : '—'}</Td>
                <Td className="whitespace-nowrap text-right font-medium text-[#0274be]">{k.margen.pct !== null ? `${Math.round(k.margen.pct)}%` : '—'}</Td>
                <Td className="hidden text-sm xl:table-cell"><Delta valor={k.crecimiento} /></Td>
                <Td className={cn('hidden whitespace-nowrap text-xs md:table-cell', (k.dias_sin_cotizar ?? 999) > 60 ? 'font-medium text-[#e74c3c]' : 'text-gray-500')}>{k.dias_sin_cotizar === null ? '—' : `hace ${k.dias_sin_cotizar} d`}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Tablas de las pestañas (reutilizan los endpoints de cada módulo) ─────────
function TablaCotizaciones({ clienteId }: { clienteId: string }) {
  const [page, setPage] = useState(1)
  const { data, isLoading } = useQuery({ queryKey: ['cotizaciones', { cliente_id: clienteId, page }], queryFn: () => apiList<CotizacionView>(`/cotizaciones${qs({ cliente_id: clienteId, page, limit: 12 })}`), placeholderData: keepPreviousData })
  return (
    <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Cotización</Th><Th>Paciente</Th><Th className="hidden md:table-cell">Producto</Th><Th className="text-right">Valor</Th><Th>Estado</Th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {isLoading ? <FilasSkeleton columnas={5} /> : !data?.data.length ? <FilaVacia columnas={5} texto="Sin cotizaciones" /> : data.data.map((q) => (
              <tr key={q.id} className="hover:bg-gray-50/80">
                <Td className="whitespace-nowrap"><Link href={`/cotizaciones?cotizacion=${q.id}`} className="font-medium text-[#0274be] hover:underline">{q.numero}</Link><p className="text-xs text-gray-400">{formatDate(q.fecha)}</p></Td>
                <Td className="max-w-[200px]"><p className="truncate text-[#1d3461]">{q.paciente.nombre}</p><p className="truncate text-xs text-gray-400">{q.institucion.nombre}</p></Td>
                <Td className="hidden max-w-[260px] md:table-cell"><p className="truncate text-gray-600">{q.producto.nombre}</p><p className="text-xs" style={{ color: LINEA[q.producto.linea].color }}>{LINEA[q.producto.linea].label}</p></Td>
                <Td className="whitespace-nowrap text-right font-medium text-[#1d3461]">{formatMoney(q.total_moneda, q.moneda)}{q.moneda !== 'COP' && <p className="text-[10px] font-normal text-gray-400">TRM {q.trm.toLocaleString('es-CO')}</p>}</Td>
                <Td><Badge cfg={ESTADO_COTIZACION[q.estado]} />{q.caso && <p className="mt-0.5 text-[10px] text-[#0274be]">{q.caso.codigo}</p>}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data?.meta && <Paginacion page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} etiqueta="cotizaciones" onChange={setPage} />}
    </div>
  )
}

function TablaCasos({ clienteId }: { clienteId: string }) {
  const [page, setPage] = useState(1)
  const { data, isLoading } = useQuery({ queryKey: ['casos', { cliente_id: clienteId, page }], queryFn: () => apiList<CasoView>(`/casos${qs({ cliente_id: clienteId, page, limit: 12 })}`), placeholderData: keepPreviousData })
  return (
    <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Caso</Th><Th>Paciente</Th><Th className="hidden md:table-cell">Producto</Th><Th>Etapa</Th><Th className="hidden md:table-cell">Cirugía</Th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {isLoading ? <FilasSkeleton columnas={5} /> : !data?.data.length ? <FilaVacia columnas={5} texto="Sin casos" /> : data.data.map((k) => (
              <tr key={k.id} className="hover:bg-gray-50/80">
                <Td className="whitespace-nowrap"><Link href={`/casos?caso=${k.id}`} className="font-medium text-[#0274be] hover:underline">{k.codigo}</Link><p className="text-xs text-gray-400">{formatDate(k.apertura)}</p></Td>
                <Td className="max-w-[200px]"><p className="truncate text-[#1d3461]">{k.paciente.nombre}</p><p className="truncate text-xs text-gray-400">{k.institucion.nombre}</p></Td>
                <Td className="hidden max-w-[260px] truncate text-gray-600 md:table-cell">{k.producto.nombre}</Td>
                <Td>{k.entregado ? <Badge cfg={{ label: k.cliente.pais === 'CO' ? 'Entregado' : 'Despachado', bg: '#eafaf1', color: '#27ae60' }} /> : <Badge cfg={ETAPA[k.etapa]} />}{k.atrasado && <p className="mt-0.5 text-[10px] font-medium text-[#e74c3c]">Atrasado</p>}</Td>
                <Td className="hidden whitespace-nowrap text-gray-500 md:table-cell">{formatDate(k.fecha_cirugia)}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data?.meta && <Paginacion page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} etiqueta="casos" onChange={setPage} />}
    </div>
  )
}

function TablaCartera({ clienteId }: { clienteId: string }) {
  const [page, setPage] = useState(1)
  const { data, isLoading } = useQuery({ queryKey: ['cartera', 'facturas', { cliente_id: clienteId, page }], queryFn: () => apiList<FacturaView>(`/facturas${qs({ cliente_id: clienteId, page, limit: 12 })}`), placeholderData: keepPreviousData })
  return (
    <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Factura</Th><Th className="hidden md:table-cell">Caso</Th><Th className="hidden md:table-cell">Vence</Th><Th className="text-right">Valor</Th><Th className="text-right">Saldo</Th><Th>Estado</Th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {isLoading ? <FilasSkeleton columnas={6} /> : !data?.data.length ? <FilaVacia columnas={6} texto="Sin facturas" /> : data.data.map((f) => (
              <tr key={f.id} className="hover:bg-gray-50/80">
                <Td className="whitespace-nowrap"><Link href={`/cartera?factura=${f.id}`} className="font-medium text-[#0274be] hover:underline">{f.numero}</Link><p className="text-xs text-gray-400">{formatDate(f.fecha)}</p></Td>
                <Td className="hidden md:table-cell"><p className="text-xs font-medium text-[#1d3461]">{f.caso.codigo}</p><p className="max-w-[220px] truncate text-[11px] text-gray-400">{f.caso.producto}</p></Td>
                <Td className="hidden whitespace-nowrap text-gray-500 md:table-cell">{formatDate(f.vence)}</Td>
                <Td className="whitespace-nowrap text-right text-gray-600">{formatMoney(f.valor_moneda, f.moneda)}</Td>
                <Td className={cn('whitespace-nowrap text-right font-medium', f.saldo_moneda > 0 ? 'text-[#1d3461]' : 'text-gray-300')}>{formatMoney(f.saldo_moneda, f.moneda)}</Td>
                <Td>
                  <Badge cfg={f.estado === 'PAGADA' ? { label: 'Pagada', bg: '#eafaf1', color: '#27ae60' } : f.estado === 'VENCIDA' ? { label: 'Vencida', bg: '#fdf0ef', color: '#e74c3c' } : { label: 'Al día', bg: '#e6f2fa', color: '#0274be' }} />
                  {f.dias_vencida > 0 && <p className="mt-0.5 text-[10px] text-[#e74c3c]">{f.dias_vencida} días</p>}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data?.meta && <Paginacion page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} etiqueta="facturas" onChange={setPage} />}
    </div>
  )
}

function TablaQuejas({ clienteId }: { clienteId: string }) {
  const [page, setPage] = useState(1)
  const { data, isLoading } = useQuery({ queryKey: ['quejas', 'lista', { cliente_id: clienteId, page }], queryFn: () => apiList<QuejaView>(`/quejas${qs({ cliente_id: clienteId, page, limit: 12 })}`), placeholderData: keepPreviousData })
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs text-gray-500">Quejas del cliente y de sus especialistas e instituciones. Las abiertas bajan el puntaje de salud.</p>
        <Link href={`/quejas?nuevo=1&cliente=${clienteId}`} className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#0274be] px-3 text-sm font-medium text-white hover:bg-[#025e9a]"><Plus className="h-3.5 w-3.5" /> Registrar queja</Link>
      </div>
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Queja</Th><Th className="hidden md:table-cell">Descripción</Th><Th>Severidad</Th><Th>Estado</Th><Th className="hidden md:table-cell">Plazo</Th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {isLoading ? <FilasSkeleton columnas={5} /> : !data?.data.length ? <FilaVacia columnas={5} texto="Sin quejas registradas" /> : data.data.map((x) => (
                <tr key={x.id} className="hover:bg-gray-50/80">
                  <Td className="whitespace-nowrap"><Link href={`/quejas?queja=${x.id}`} className="font-medium text-[#0274be] hover:underline">{x.codigo}</Link><p className="text-xs text-gray-400">{formatDate(x.fecha)}{x.caso ? ` · ${x.caso.codigo}` : ''}</p></Td>
                  <Td className="hidden max-w-[360px] md:table-cell"><p className="text-xs font-medium" style={{ color: TIPO_QUEJA[x.tipo].color }}>{TIPO_QUEJA[x.tipo].label}</p><p className="truncate text-gray-600" title={x.descripcion}>{x.descripcion}</p></Td>
                  <Td><Badge cfg={SEVERIDAD_QUEJA[x.severidad]} /></Td>
                  <Td><Badge cfg={ESTADO_QUEJA[x.estado]} />{x.satisfaccion ? <p className="mt-0.5 text-[10px] text-gray-400">satisfacción {x.satisfaccion}/5</p> : null}</Td>
                  <Td className="hidden whitespace-nowrap md:table-cell"><Badge cfg={SLA_CFG[x.sla]} /><p className="mt-0.5 text-[10px] text-gray-400">{x.estado === 'CERRADA' ? `cerrada en ${x.dias} d` : `${x.dias} d abierta`}</p></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data?.meta && <Paginacion page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} etiqueta="quejas" onChange={setPage} />}
      </div>
    </div>
  )
}

function Contactos({ c, onNuevo }: { c: ClienteDetalle; onNuevo: () => void }) {
  return (
    <div>
      <div className="mb-3 flex justify-end"><BotonPrimario onClick={onNuevo}><UserPlus className="h-3.5 w-3.5" /> Agregar contacto</BotonPrimario></div>
      {c.contactos.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white px-4 py-10 text-center text-sm text-gray-400">Sin contactos registrados</div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {c.contactos.map((k: Contacto) => (
            <div key={k.id} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1d3461] text-xs font-bold text-white">{iniciales(k.nombre)}</div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1d3461]">{k.nombre}</p>
                  <p className="truncate text-xs text-gray-500">{k.cargo}</p>
                </div>
                {k.principal && <Badge cfg={{ label: 'Principal', bg: '#e6f2fa', color: '#0274be' }} className="ml-auto" />}
              </div>
              <div className="mt-3 space-y-1 text-xs text-gray-600">
                {k.email && <p className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-gray-400" /> {k.email}</p>}
                {k.telefono && <p className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-gray-400" /> {k.telefono}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Formularios ─────────────────────────────────────────────────────────────
const FORM_INT = { tipo: '' as TipoInteraccion | '', fecha: '', resumen: '', proxima_accion: '', proxima_fecha: '' }
type ErrInt = Partial<Record<keyof typeof FORM_INT, string>>

function NuevaInteraccion({ clienteId, nombre, esInt, open, onClose }: { clienteId: string; nombre: string; esInt: boolean; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ ...FORM_INT, fecha: hoyISO() })
  const [errors, setErrors] = useState<ErrInt>({})
  const [saving, setSaving] = useState(false)
  function set<K extends keyof typeof FORM_INT>(k: K, v: (typeof FORM_INT)[K]) {
    setForm((p) => ({ ...p, [k]: v }))
    if (errors[k]) setErrors((p) => { const n = { ...p }; delete n[k]; return n })
  }
  function cerrar() { setForm({ ...FORM_INT, fecha: hoyISO() }); setErrors({}); onClose() }
  async function guardar() {
    const e: ErrInt = {}
    if (!form.tipo) e.tipo = 'Selecciona el tipo'
    if (!form.fecha) e.fecha = 'La fecha es requerida'
    else if (form.fecha > hoyISO()) e.fecha = 'La fecha no puede ser futura'
    if (form.resumen.trim().length < 10) e.resumen = 'Describe la interacción (mínimo 10 caracteres)'
    if (form.proxima_accion && !form.proxima_fecha) e.proxima_fecha = 'Indica la fecha de la próxima acción'
    if (form.proxima_fecha && form.proxima_fecha < hoyISO()) e.proxima_fecha = 'Debe ser hoy o posterior'
    if (Object.keys(e).length) { setErrors(e); toast.error(Object.values(e)[0]); return }
    setSaving(true)
    const res = await api<Interaccion>(`/clientes/${clienteId}/interacciones`, { method: 'POST', body: JSON.stringify(form) })
    setSaving(false)
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`Interacción con ${nombre} registrada`)
    for (const k of ['cliente', 'clientes', 'alertas']) queryClient.invalidateQueries({ queryKey: [k] })
    cerrar()
  }
  return (
    <Modal open={open} onClose={cerrar} titulo={`Registrar interacción · ${nombre}`} footer={<><BotonCancelar onClick={cerrar} /><BotonGuardar onClick={guardar} cargando={saving}>Registrar</BotonGuardar></>}>
      <Field label="Tipo *" error={errors.tipo}>
        <Chips<TipoInteraccion> value={form.tipo} onChange={(v) => set('tipo', v)} opciones={Object.entries(TIPO_INTERACCION).map(([value, t]) => ({ value: value as TipoInteraccion, label: t.label }))} error={!!errors.tipo} />
      </Field>
      <Field label="Fecha *" error={errors.fecha}><input type="date" value={form.fecha} max={hoyISO()} onChange={(e) => set('fecha', e.target.value)} className={inputCls(!!errors.fecha)} /></Field>
      <Field label="Resumen *" error={errors.resumen}>
        <textarea value={form.resumen} onChange={(e) => set('resumen', e.target.value)} rows={3} placeholder={esInt ? 'Ej. Comité mensual de exportación: forecast del trimestre y documentos del próximo despacho' : 'Ej. Visita al distribuidor: pipeline del trimestre y cirugías programadas'} className={cn(inputCls(!!errors.resumen), 'resize-none')} />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2"><Field label="Próxima acción"><input value={form.proxima_accion} onChange={(e) => set('proxima_accion', e.target.value)} placeholder="Ej. Enviar lista de precios actualizada" className={inputCls(false)} /></Field></div>
        <Field label="Fecha" error={errors.proxima_fecha}><input type="date" value={form.proxima_fecha} min={hoyISO()} onChange={(e) => set('proxima_fecha', e.target.value)} className={inputCls(!!errors.proxima_fecha)} /></Field>
      </div>
      <p className="text-[11px] text-gray-400">Al registrar, la próxima acción anterior queda atendida.</p>
    </Modal>
  )
}

const FORM_CON = { nombre: '', cargo: '', email: '', telefono: '' }
type ErrCon = Partial<Record<keyof typeof FORM_CON, string>>

function NuevoContacto({ clienteId, open, onClose }: { clienteId: string; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(FORM_CON)
  const [errors, setErrors] = useState<ErrCon>({})
  const [saving, setSaving] = useState(false)
  function set(k: keyof typeof FORM_CON, v: string) {
    setForm((p) => ({ ...p, [k]: v }))
    if (errors[k]) setErrors((p) => { const n = { ...p }; delete n[k]; return n })
  }
  function cerrar() { setForm(FORM_CON); setErrors({}); onClose() }
  async function guardar() {
    const e: ErrCon = {}
    if (form.nombre.trim().split(' ').length < 2) e.nombre = 'Nombre y apellido'
    if (!form.cargo.trim()) e.cargo = 'El cargo es requerido'
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) e.email = 'Correo inválido'
    if (!form.email && !form.telefono) e.email = 'Registra al menos correo o teléfono'
    if (Object.keys(e).length) { setErrors(e); toast.error(Object.values(e)[0]); return }
    setSaving(true)
    const res = await api(`/clientes/${clienteId}/contactos`, { method: 'POST', body: JSON.stringify(form) })
    setSaving(false)
    if (!res.ok) return toast.error(getApiError(res))
    toast.success(`Contacto ${form.nombre} agregado`)
    queryClient.invalidateQueries({ queryKey: ['cliente', clienteId] })
    cerrar()
  }
  return (
    <Modal open={open} onClose={cerrar} titulo="Agregar contacto" footer={<><BotonCancelar onClick={cerrar} /><BotonGuardar onClick={guardar} cargando={saving}>Agregar</BotonGuardar></>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Nombre *" error={errors.nombre}><input value={form.nombre} onChange={(e) => set('nombre', e.target.value)} className={inputCls(!!errors.nombre)} /></Field>
        <Field label="Cargo *" error={errors.cargo}><input value={form.cargo} onChange={(e) => set('cargo', e.target.value)} placeholder="Ej. Jefe de importaciones" className={inputCls(!!errors.cargo)} /></Field>
        <Field label="Correo" error={errors.email}><input value={form.email} onChange={(e) => set('email', e.target.value)} className={inputCls(!!errors.email)} /></Field>
        <Field label="Teléfono"><input value={form.telefono} onChange={(e) => set('telefono', e.target.value)} placeholder="Con indicativo del país" className={inputCls(false)} /></Field>
      </div>
    </Modal>
  )
}
