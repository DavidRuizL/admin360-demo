'use client'

import { FiltroCiudad } from '@/components/shared/FiltroCiudad'
import { Bandera } from '@/components/shared/Bandera'
import { Barra, buildFechaParams, CardShell, KpiCard, labelPeriodo, PeriodoPicker, Segmentado, SkeletonCard } from '@/components/shared/ui'
import { apiData, qs } from '@/lib/api'
import { CHART, ESTADO_QUEJA, ETAPA, ETAPAS, LINEA, MESES, PAISES, SEVERIDAD_QUEJA, TIPO_QUEJA } from '@/lib/constants'
import type { Alerta, CasoView, QuejaView } from '@/lib/mock/server'
import { cn, formatCOP, formatDate, formatUSD } from '@/lib/utils'
import type { Linea, Pais } from '@/types'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

interface Dashboard {
  kpis: { valor_cotizado: number; cotizaciones: number; valor_aprobado: number; aprobadas: number; tasa_aprobacion: number; facturado: number; recaudado: number; cartera: number; cartera_vencida: number; casos_abiertos: number; casos_atrasados: number; participacion_int: number; exportaciones_usd: number; paises: number }
  estados: { cotizadas: number; aprobadas: number; no_aprobadas: number }
  serie: { mes: string; cotizado: number; aprobado: number; facturado: number; recaudado: number; cotizaciones: number; internacional: number }[]
  por_linea: { linea: Linea; valor: number }[]
  por_pais: { pais: Pais; valor: number; casos: number }[]
  top_clientes: { id: string; nombre: string; pais: Pais; valor: number }[]
  top_cuentas: { id: string; nombre: string; pais: Pais; valor: number; via: string }[]
  por_etapa: Record<string, number>
  proximas_cirugias: CasoView[]
  quejas: { abiertas: number; vencidas: number; criticas: number; lista: QuejaView[] }
}

type Mercado = '' | 'CO' | 'INT'

const SEV_COLOR = { ALTA: '#e74c3c', MEDIA: '#f39c12', BAJA: '#0274be' }
const mesCorto = (m: string) => `${(MESES[parseInt(m.slice(5), 10) - 1] ?? '').slice(0, 3)} ${m.slice(2, 4)}`

type PuntoSerie = Dashboard['serie'][number] & { aprobado_co: number }

/** Tooltip de la serie mensual: el aprobado se muestra como total con su composición Colombia / exportación */
function TooltipSerie({ active, payload, label, apilado }: { active?: boolean; payload?: { payload: PuntoSerie }[]; label?: string; apilado: boolean }) {
  const p = payload?.[0]?.payload
  if (!active || !p) return null
  const fila = (color: string, nombre: string, valor: number, sub = false) => (
    <div className={cn('flex items-center justify-between gap-4', sub && 'pl-4 text-gray-500')}>
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full" style={{ background: color }} />
        {nombre}
      </span>
      <span className="tabular-nums">{formatCOP(valor)}</span>
    </div>
  )
  return (
    <div className="space-y-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-gray-700">{label ? mesCorto(label) : ''}</p>
      {fila(CHART.celeste, 'Cotizado', p.cotizado)}
      {fila(CHART.azul, 'Aprobado', p.aprobado)}
      {apilado && fila(CHART.azul, 'Colombia', p.aprobado_co, true)}
      {apilado && fila('#16a085', 'Exportación', p.internacional, true)}
      {fila('#f39c12', 'Facturado', p.facturado)}
    </div>
  )
}

export function DashboardView() {
  const [periodo, setPeriodo] = useState(String(new Date().getFullYear()))
  const [mercado, setMercado] = useState<Mercado>('')
  const [ciudad, setCiudad] = useState('')
  const fechas = buildFechaParams(periodo)
  const { data: d, isLoading } = useQuery({ queryKey: ['dashboard', periodo, mercado, ciudad], queryFn: () => apiData<Dashboard>(`/dashboard${qs({ ...fechas, mercado, ciudad })}`) })
  const { data: alertas = [] } = useQuery({ queryKey: ['alertas'], queryFn: () => apiData<Alerta[]>('/alertas') })

  const k = d?.kpis
  const totalEstados = d ? d.estados.cotizadas + d.estados.aprobadas + d.estados.no_aprobadas || 1 : 1
  const maxLinea = Math.max(1, ...(d?.por_linea.map((x) => x.valor) ?? [1]))
  const maxPais = Math.max(1, ...(d?.por_pais.map((x) => x.valor) ?? [1]))
  const [verCuentas, setVerCuentas] = useState(false)
  const topLista = (verCuentas ? d?.top_cuentas : d?.top_clientes) ?? []
  const maxCliente = Math.max(1, ...topLista.map((x) => x.valor))
  const totalPais = d?.por_pais.reduce((s, x) => s + x.valor, 0) || 1

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-gray-500">Período:</span>
        <PeriodoPicker value={periodo} onChange={(v) => setPeriodo(v || String(new Date().getFullYear()))} />
        <Segmentado<Mercado>
          value={mercado}
          onChange={(v) => { setMercado(v); setCiudad('') }}
          opciones={[
            { value: '', label: 'Todos los mercados' },
            { value: 'CO', label: <><Bandera pais="CO" /> Colombia</> },
            { value: 'INT', label: <><Bandera pais="EC" /><Bandera pais="PE" /><Bandera pais="ES" /><Bandera pais="AE" /> Exportación</> },
          ]}
        />
        <FiltroCiudad value={ciudad} onChange={setCiudad} mercado={mercado} />
        <span className="text-xs text-gray-400">Cifras en COP (exportaciones en USD y EUR convertidas a la tasa del mes){ciudad ? ` · solo casos operados en ${ciudad}` : ''}</span>
      </div>

      {/* KPIs */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isLoading || !k ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <KpiCard
              label="Valor aprobado"
              value={formatCOP(k.valor_aprobado, true)}
              sub={mercado === 'CO' ? `${k.aprobadas} casos de ${k.cotizaciones} cotizaciones` : `${k.aprobadas} casos · ${mercado === 'INT' ? formatUSD(k.exportaciones_usd, true) : `${k.participacion_int}% exportación`}`}
              subColor="text-[#27ae60]"
              accent="#27ae60"
            />
            <KpiCard label="Tasa de aprobación" value={`${k.tasa_aprobacion}%`} sub={`${formatCOP(k.valor_cotizado, true)} cotizado en ${labelPeriodo(periodo).toLowerCase()}`} subColor="text-[#0274be]" accent="#0274be" />
            <KpiCard label="Facturado (Siigo)" value={formatCOP(k.facturado, true)} sub={`${formatCOP(k.recaudado, true)} recaudado`} subColor="text-[#2c4e9e]" accent="#2c4e9e" />
            <KpiCard label="Cartera vencida" value={formatCOP(k.cartera_vencida, true)} sub={`de ${formatCOP(k.cartera, true)} por cobrar`} subColor="text-[#f39c12]" accent="#e74c3c" />
          </>
        )}
      </div>

      {/* Serie mensual + estados */}
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <CardShell title="Cotizado, aprobado y facturado" subtitle="Últimos 12 meses" className="lg:col-span-2">
          <div className="h-72 p-3">
            {d && (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={d.serie.map((s) => ({ ...s, aprobado_co: s.aprobado - s.internacional }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f2f5" vertical={false} />
                  <XAxis dataKey="mes" tickFormatter={mesCorto} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => `$${Math.round(v / 1_000_000)}M`} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={52} />
                  <Tooltip content={<TooltipSerie apilado={mercado === ''} />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                  <Bar dataKey="cotizado" name="Cotizado" fill={CHART.celeste} radius={[3, 3, 0, 0]} maxBarSize={22} />
                  {mercado === '' && <Bar dataKey="aprobado_co" stackId="aprobado" name="Aprobado Colombia" fill={CHART.azul} maxBarSize={22} />}
                  {mercado === '' && <Bar dataKey="internacional" stackId="aprobado" name="Aprobado exportación" fill="#16a085" radius={[3, 3, 0, 0]} maxBarSize={22} />}
                  {mercado !== '' && <Bar dataKey="aprobado" name="Aprobado" fill={CHART.azul} radius={[3, 3, 0, 0]} maxBarSize={22} />}
                  <Line dataKey="facturado" name="Facturado" stroke="#f39c12" strokeWidth={2} dot={{ r: 2.5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardShell>

        <CardShell title="Cotizaciones por estado" subtitle={labelPeriodo(periodo)}>
          <div className="space-y-3 p-4">
            {[
              { label: 'Aprobadas', value: d?.estados.aprobadas ?? 0, color: '#27ae60' },
              { label: 'Seguimiento', value: d?.estados.cotizadas ?? 0, color: '#0274be' },
              { label: 'No aprobadas', value: d?.estados.no_aprobadas ?? 0, color: '#e74c3c' },
            ].map((r) => (
              <div key={r.label} className="flex items-center gap-3">
                <span className="w-24 text-right text-xs text-gray-500">{r.label}</span>
                <Barra valor={r.value} max={totalEstados} color={r.color} />
                <span className="w-8 text-right text-xs font-medium text-[#1d3461]">{r.value}</span>
              </div>
            ))}
            <div className="mt-2 border-t border-gray-50 pt-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400">Casos en producción</p>
              <div className="grid grid-cols-3 gap-2">
                {ETAPAS.map((e) => (
                  <Link key={e} href="/casos" className="rounded-md bg-gray-50 px-2 py-1.5 hover:bg-gray-100">
                    <p className="text-sm font-bold" style={{ color: ETAPA[e].color }}>{d?.por_etapa[e] ?? 0}</p>
                    <p className="truncate text-[10px] text-gray-500">{ETAPA[e].corto}</p>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </CardShell>
      </div>

      {/* Mezcla */}
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <CardShell title="Ventas aprobadas por línea" subtitle={labelPeriodo(periodo)}>
          <div className="space-y-2.5 p-4">
            {d?.por_linea.map((r) => (
              <div key={r.linea} className="flex items-center gap-3">
                <span className="w-24 truncate text-right text-xs text-gray-500">{LINEA[r.linea].label}</span>
                <Barra valor={r.valor} max={maxLinea} color={LINEA[r.linea].color} />
                <span className="w-16 text-right text-xs font-medium text-[#1d3461]">{formatCOP(r.valor, true)}</span>
              </div>
            ))}
          </div>
        </CardShell>
        <CardShell title="Ventas aprobadas por país" subtitle={labelPeriodo(periodo)}>
          <div className="space-y-2.5 p-4">
            {d?.por_pais.length === 0 && <p className="py-4 text-center text-xs text-gray-400">Sin ventas en el período</p>}
            {d?.por_pais.map((r) => (
              <div key={r.pais} className="flex items-center gap-3">
                <span className="flex w-24 items-center justify-end gap-1.5 truncate text-right text-xs text-gray-500">{PAISES[r.pais].corto} <Bandera pais={r.pais} /></span>
                <Barra valor={r.valor} max={maxPais} color={PAISES[r.pais].color} />
                <span className="w-24 whitespace-nowrap text-right text-xs font-medium text-[#1d3461]">{formatCOP(r.valor, true)} <span className="font-normal text-gray-400">{Math.round((r.valor / totalPais) * 100)}%</span></span>
              </div>
            ))}
          </div>
        </CardShell>
        <CardShell
          title={verCuentas ? 'Principales clientes finales' : 'Principales distribuidores'}
          subtitle={`${labelPeriodo(periodo)}${verCuentas ? ' · sell-out en Colombia' : ''}`}
          action={
            <div className="flex rounded-md bg-gray-100 p-0.5 text-[11px] font-medium">
              <button onClick={() => setVerCuentas(false)} className={cn('rounded px-2 py-0.5', !verCuentas ? 'bg-white text-[#1d3461] shadow-sm' : 'text-gray-500')}>Distribuidores</button>
              <button onClick={() => setVerCuentas(true)} className={cn('rounded px-2 py-0.5', verCuentas ? 'bg-white text-[#1d3461] shadow-sm' : 'text-gray-500')}>Clientes finales</button>
            </div>
          }
        >
          <div className="divide-y divide-gray-50">
            {topLista.length === 0 && <p className="px-4 py-6 text-center text-xs text-gray-400">Sin ventas en el periodo</p>}
            {topLista.map((r) => (
              <Link key={r.id} href={`/clientes/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                <span className="flex w-40 min-w-0 items-center gap-1.5 text-xs text-gray-600"><Bandera pais={r.pais} /><span className="min-w-0"><span className="block truncate">{r.nombre}</span>{'via' in r && <span className="block truncate text-[10px] text-gray-400">vía {String(r.via)}</span>}</span></span>
                <Barra valor={r.valor} max={maxCliente} color={CHART.azul} />
                <span className="w-14 text-right text-xs font-semibold text-[#1d3461]">{formatCOP(r.valor, true)}</span>
              </Link>
            ))}
          </div>
        </CardShell>
      </div>

      {/* Operación */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <CardShell
          title="Quejas abiertas"
          subtitle={d ? `${d.quejas.abiertas} abiertas · ${d.quejas.vencidas} fuera de plazo · ${d.quejas.criticas} críticas` : undefined}
          action={<Link href="/quejas" className="text-xs font-medium text-[#0274be] hover:underline">Ver quejas</Link>}
        >
          <div className="divide-y divide-gray-50">
            {d?.quejas.lista.length === 0 && <p className="px-4 py-6 text-center text-xs text-gray-400">Sin quejas abiertas</p>}
            {d?.quejas.lista.map((x) => (
              <Link key={x.id} href={`/quejas?queja=${x.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-gray-50">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-xs font-medium text-[#1d3461]"><Bandera pais={x.cliente.pais} /> {x.codigo} · {TIPO_QUEJA[x.tipo].label}</p>
                  <p className="truncate text-[11px] text-gray-400">{x.cliente.nombre}</p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: SEVERIDAD_QUEJA[x.severidad].bg, color: SEVERIDAD_QUEJA[x.severidad].color }}>{SEVERIDAD_QUEJA[x.severidad].label}</span>
                  <p className={`mt-0.5 text-[10px] ${x.sla === 'VENCIDA' || x.reporte_pendiente ? 'font-semibold text-[#e74c3c]' : 'text-gray-400'}`}>{x.reporte_pendiente ? 'Reporte pendiente' : x.sla === 'VENCIDA' ? `Fuera de plazo · ${x.dias} d` : `${ESTADO_QUEJA[x.estado].corto} · ${x.dias} d`}</p>
                </div>
              </Link>
            ))}
          </div>
        </CardShell>
        <CardShell title="Próximas cirugías" subtitle="Casos en curso por fecha de cirugía" action={<Link href="/casos" className="text-xs font-medium text-[#0274be] hover:underline">Ver casos</Link>}>
          <div className="divide-y divide-gray-50">
            {d?.proximas_cirugias.length === 0 && <p className="px-4 py-6 text-center text-xs text-gray-400">Sin cirugías próximas</p>}
            {d?.proximas_cirugias.map((c) => (
              <Link key={c.id} href={`/casos?caso=${c.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-gray-50">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#1d3461]">{c.codigo} · {c.paciente.nombre}</p>
                  <p className="truncate text-[11px] text-gray-400">{c.producto.nombre}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`text-xs font-semibold ${c.atrasado ? 'text-[#e74c3c]' : 'text-[#1d3461]'}`}>{formatDate(c.fecha_cirugia, 'dd MMM')}</p>
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: ETAPA[c.etapa].bg, color: ETAPA[c.etapa].color }}>{ETAPA[c.etapa].label}</span>
                </div>
              </Link>
            ))}
          </div>
        </CardShell>
        <CardShell title="Alertas" subtitle={`${alertas.length} activas`}>
          <div className="divide-y divide-gray-50">
            {alertas.slice(0, 7).map((a) => (
              <Link key={a.id} href={a.href} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-gray-50">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: SEV_COLOR[a.severidad] }} />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium text-[#1d3461]">{a.titulo}</span>
                  <span className="block truncate text-[11px] text-gray-400">{a.tipo.toLowerCase()} · {a.detalle}</span>
                </span>
              </Link>
            ))}
          </div>
        </CardShell>
      </div>
    </div>
  )
}
