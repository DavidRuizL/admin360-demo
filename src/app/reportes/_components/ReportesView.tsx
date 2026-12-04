'use client'

import { FiltroCiudad } from '@/components/shared/FiltroCiudad'
import { Barra, BotonSecundario, CardShell, KpiCard, SkeletonCard, Td, Th } from '@/components/shared/ui'
import { apiData, qs } from '@/lib/api'
import { CHART, LINEA, MESES, MOTIVO_NO_APROBADA, MOTIVOS_NO_APROBADA } from '@/lib/constants'
import { MotivosBarras } from '@/components/shared/MotivosNoAprobacion'
import { Bandera } from '@/components/shared/Bandera'
import type { Margen, ResumenMotivos } from '@/lib/mock/server'
import { exportListado } from '@/lib/exportPdf'
import { cn, formatCOP } from '@/lib/utils'
import type { Linea, MotivoNoAprobada, Pais } from '@/types'
import { useQuery } from '@tanstack/react-query'
import { FileDown } from 'lucide-react'
import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

interface Reporte {
  anio: string
  por_producto: { id: string; codigo: string; nombre: string; linea: Linea; casos: number; ventas: number; costo_materiales: number; margen: number; cotizaciones: number; tasa: number }[]
  conversion: { mes: string; cotizadas: number; aprobadas: number; no_aprobadas: number; tasa: number | null }[]
  motivos: ResumenMotivos
  por_ciudad: { ciudad: string; pais: Pais; cotizaciones: number; aprobadas: number; tasa: number | null; ventas: number; margen_pct: number | null; margen_dist_pct: number | null; motivo: MotivoNoAprobada | null; no_aprobadas: number; distribuidores: string[]; clientes_finales: string[] }[]
  margen_total: Margen
  margen_distribuidores: (Margen & { id: string; nombre: string; pais: Pais })[]
  margen_finales: (Margen & { id: string; nombre: string; pais: Pais; tipo: string; via: string })[]
  motivos_distribuidor: { id: string; nombre: string; pais: Pais; decididas: number; no_aprobadas: number; valor_perdido: number; tasa_no: number; por_motivo: Partial<Record<MotivoNoAprobada, number>> }[]
  motivos_trimestre: ({ trimestre: string } & Partial<Record<MotivoNoAprobada, number>>)[]
  especialistas: { id: string; nombre: string; especialidad: string; casos: number; valor: number }[]
  tiempo_ciclo_promedio: number | null
  casos_entregados: number
}

export function ReportesView() {
  const actual = new Date().getFullYear()
  const [anio, setAnio] = useState(String(actual))
  const [ciudad, setCiudad] = useState('')
  const { data: r } = useQuery({ queryKey: ['reportes', anio, ciudad], queryFn: () => apiData<Reporte>(`/reportes${qs({ anio, ciudad })}`) })

  const ventas = r?.por_producto.reduce((s, p) => s + p.ventas, 0) ?? 0
  const costo = r?.por_producto.reduce((s, p) => s + p.costo_materiales, 0) ?? 0
  const cot = r?.conversion.reduce((s, m) => s + m.cotizadas, 0) ?? 0
  const apr = r?.conversion.reduce((s, m) => s + m.aprobadas, 0) ?? 0
  const no = r?.conversion.reduce((s, m) => s + m.no_aprobadas, 0) ?? 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-gray-500">Año:</span>
        <div className="flex rounded-lg border border-gray-200 bg-white p-0.5">
          {[actual - 1, actual].map((y) => (
            <button key={y} onClick={() => setAnio(String(y))} className={cn('rounded-md px-3 py-1 text-sm font-medium', anio === String(y) ? 'bg-[#0274be] text-white' : 'text-gray-500 hover:text-[#1d3461]')}>{y}</button>
          ))}
        </div>
        <FiltroCiudad value={ciudad} onChange={setCiudad} />
        {ciudad && <span className="text-xs text-gray-400">Solo casos operados en {ciudad}</span>}
        <div className="ml-auto">
          <BotonSecundario
            onClick={() => r && exportListado(`Margen por producto ${anio}`, undefined, ['Código', 'Producto', 'Línea', 'Casos', 'Ventas', 'Materiales', 'Margen', 'Tasa aprob.'], r.por_producto.map((p) => [p.codigo, p.nombre, LINEA[p.linea].label, p.casos, formatCOP(p.ventas), formatCOP(p.costo_materiales), `${p.margen}%`, `${p.tasa}%`]), `reporte-productos-${anio}.pdf`)}
          >
            <FileDown className="h-3.5 w-3.5" /> Exportar PDF
          </BotonSecundario>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {!r ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />) : (
          <>
            <KpiCard label="Ventas de casos abiertos" value={formatCOP(ventas, true)} sub={`${r.por_producto.reduce((s, p) => s + p.casos, 0)} casos`} accent="#0274be" />
            <KpiCard label="Margen bruto Innmetec" value={r.margen_total.pct !== null ? `${Math.round(r.margen_total.pct)}%` : '—'} sub={`${formatCOP(r.margen_total.margen, true)} · distribuidores ${r.margen_total.pct_dist !== null ? `${Math.round(r.margen_total.pct_dist)}%` : '—'} en sell-out`} subColor="text-[#27ae60]" accent="#27ae60" />
            <KpiCard label="Conversión de cotizaciones" value={`${apr + no ? Math.round((apr / (apr + no)) * 100) : 0}%`} sub={`${cot} cotizaciones en ${anio}`} accent="#2c4e9e" />
            <KpiCard label="Tiempo de ciclo promedio" value={r.tiempo_ciclo_promedio !== null ? `${r.tiempo_ciclo_promedio} días` : '—'} sub={`apertura → entrega · ${r.casos_entregados} casos`} accent="#f39c12" />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <CardShell title="Conversión mensual" subtitle="Aprobadas vs. no aprobadas y tasa de aprobación" className="lg:col-span-2">
          <div className="h-72 p-3">
            {r && (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={r.conversion} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f2f5" vertical={false} />
                  <XAxis dataKey="mes" tickFormatter={(m: string) => (MESES[parseInt(m.slice(5), 10) - 1] ?? '').slice(0, 3)} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="n" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis yAxisId="p" orientation="right" domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                  <Bar yAxisId="n" dataKey="aprobadas" name="Aprobadas" stackId="a" fill={CHART.verde} maxBarSize={26} />
                  <Bar yAxisId="n" dataKey="no_aprobadas" name="No aprobadas" stackId="a" fill={CHART.rojo} maxBarSize={26} />
                  <Bar yAxisId="n" dataKey="cotizadas" name="Cotizadas" fill={CHART.celeste} maxBarSize={10} />
                  <Line yAxisId="p" dataKey="tasa" name="Tasa %" stroke={CHART.marino} strokeWidth={2} dot={{ r: 2.5 }} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardShell>
        <CardShell title="Motivos de no aprobación" subtitle={r ? `${anio} · ${r.motivos.no_aprobadas} no aprobadas · ${formatCOP(r.motivos.valor_perdido, true)} sin cerrar` : anio}>
          {r && <MotivosBarras r={r.motivos} />}
        </CardShell>
      </div>

      {/* Mirada por ciudad */}
      {!ciudad && <PorCiudad r={r} onCiudad={setCiudad} />}

      {/* Margen por cliente en cada nivel */}
      <MargenClientes r={r} />

      {/* Motivos por distribuidor y tendencia */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <CardShell title="Motivos por distribuidor" subtitle="Cotizaciones no aprobadas por motivo · % sobre las decididas" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50 bg-gray-50/60">
                  <Th>Distribuidor</Th>
                  <Th className="text-right">No aprob.</Th>
                  {MOTIVOS_NO_APROBADA.map((m) => <Th key={m} className="text-right"><span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: MOTIVO_NO_APROBADA[m].color }} />{MOTIVO_NO_APROBADA[m].corto}</span></Th>)}
                  <Th className="text-right">Valor</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {r?.motivos_distribuidor.map((d) => {
                  const max = Math.max(1, ...Object.values(d.por_motivo).map((v) => v ?? 0))
                  return (
                    <tr key={d.id} className="hover:bg-gray-50/80">
                      <Td className="whitespace-nowrap"><span className="flex items-center gap-1.5 text-[#1d3461]"><Bandera pais={d.pais} />{d.nombre}</span></Td>
                      <Td className="whitespace-nowrap text-right"><span className="font-semibold text-[#1d3461]">{d.no_aprobadas}</span> <span className="text-[11px] text-gray-400">{d.tasa_no}%</span></Td>
                      {MOTIVOS_NO_APROBADA.map((m) => {
                        const v = d.por_motivo[m] ?? 0
                        return (
                          <Td key={m} className="text-right">
                            {v ? <span className="inline-block min-w-[1.75rem] rounded px-1.5 py-0.5 text-center text-xs font-medium" style={{ background: `${MOTIVO_NO_APROBADA[m].color}${Math.round(25 + (v / max) * 60).toString(16).padStart(2, '0')}`, color: '#1d3461' }}>{v}</span> : <span className="text-gray-200">·</span>}
                          </Td>
                        )
                      })}
                      <Td className="whitespace-nowrap text-right text-xs text-gray-500">{formatCOP(d.valor_perdido, true)}</Td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </CardShell>
        <CardShell title="Tendencia por trimestre" subtitle={`Motivos de no aprobación · ${anio}`}>
          <div className="h-72 p-3">
            {r && (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={r.motivos_trimestre} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f2f5" vertical={false} />
                  <XAxis dataKey="trimestre" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} />
                  {MOTIVOS_NO_APROBADA.map((m) => <Bar key={m} dataKey={m} name={MOTIVO_NO_APROBADA[m].label} stackId="m" fill={MOTIVO_NO_APROBADA[m].color} maxBarSize={34} />)}
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardShell>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <CardShell title="Margen por producto" subtitle="Ventas de casos vs. materiales realmente consumidos (lotes)" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Producto</Th><Th className="text-right">Casos</Th><Th className="text-right">Ventas</Th><Th className="hidden md:table-cell text-right">Materiales</Th><Th className="text-right">Margen</Th><Th className="hidden md:table-cell text-right">Aprob.</Th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {r?.por_producto.map((p) => (
                  <tr key={p.id}>
                    <Td className="max-w-[260px]"><p className="truncate text-[#1d3461]">{p.nombre}</p><p className="text-[11px]" style={{ color: LINEA[p.linea].color }}>{LINEA[p.linea].label} · {p.codigo}</p></Td>
                    <Td className="text-right text-gray-600">{p.casos}</Td>
                    <Td className="whitespace-nowrap text-right font-medium text-[#1d3461]">{formatCOP(p.ventas, true)}</Td>
                    <Td className="hidden whitespace-nowrap text-right text-gray-500 md:table-cell">{formatCOP(p.costo_materiales, true)}</Td>
                    <Td className="text-right font-medium text-[#27ae60]">{p.casos ? `${p.margen}%` : '—'}</Td>
                    <Td className="hidden text-right text-gray-500 md:table-cell">{p.tasa}%</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardShell>
        <CardShell title="Especialistas con más casos" subtitle={anio}>
          <div className="divide-y divide-gray-50">
            {r?.especialistas.map((e) => (
              <div key={e.id} className="flex items-center justify-between px-4 py-2.5">
                <div className="min-w-0"><p className="truncate text-xs font-medium text-[#1d3461]">{e.nombre}</p><p className="text-[11px] text-gray-400">{e.especialidad}</p></div>
                <div className="text-right"><p className="text-xs font-semibold text-[#1d3461]">{formatCOP(e.valor, true)}</p><p className="text-[10px] text-gray-400">{e.casos} casos</p></div>
              </div>
            ))}
          </div>
        </CardShell>
      </div>
    </div>
  )
}

/** Margen por cliente: nivel 1 (Innmetec → distribuidor) y nivel 2 (distribuidor → cliente final) */
function MargenClientes({ r }: { r: Reporte | undefined }) {
  const [nivel, setNivel] = useState<'DIST' | 'FINAL'>('DIST')
  const filas = (nivel === 'DIST' ? r?.margen_distribuidores : r?.margen_finales) ?? []
  const p = (v: number | null) => (v === null ? '—' : `${Math.round(v)}%`)
  const barra = (v: number | null, color: string, max = 80) => (
    <span className="flex items-center justify-end gap-2">
      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-gray-100 sm:block"><span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, ((v ?? 0) / max) * 100))}%`, background: color }} /></span>
      <span className="w-9 text-right font-medium" style={{ color }}>{p(v)}</span>
    </span>
  )
  return (
    <CardShell
      title="Margen por cliente"
      subtitle={`${r?.anio ?? ''} · casos aprobados · nivel 1: Innmetec → distribuidor · nivel 2: distribuidor → cliente final`}
      action={
        <div className="flex rounded-md bg-gray-100 p-0.5 text-[11px] font-medium">
          <button onClick={() => setNivel('DIST')} className={cn('rounded px-2 py-0.5', nivel === 'DIST' ? 'bg-white text-[#1d3461] shadow-sm' : 'text-gray-500')}>Distribuidores</button>
          <button onClick={() => setNivel('FINAL')} className={cn('rounded px-2 py-0.5', nivel === 'FINAL' ? 'bg-white text-[#1d3461] shadow-sm' : 'text-gray-500')}>Clientes finales</button>
        </div>
      }
    >
      <div className="max-h-[26rem] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white">
            <tr className="border-b border-gray-50 bg-gray-50/60">
              <Th>{nivel === 'DIST' ? 'Distribuidor' : 'Cliente final'}</Th>
              <Th className="text-right">Casos</Th>
              <Th className="text-right">Venta Innmetec</Th>
              <Th className="hidden text-right md:table-cell">Costo Innmetec</Th>
              <Th className="text-right">Margen Innmetec</Th>
              <Th className="hidden text-right md:table-cell">Precio cliente final</Th>
              <Th className="text-right">Margen distribuidor</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filas.map((x) => (
              <tr key={x.id} className="hover:bg-gray-50/80">
                <Td className="max-w-[260px]">
                  <span className="flex items-center gap-1.5 text-[#1d3461]"><Bandera pais={x.pais} /><span className="truncate">{x.nombre}</span></span>
                  {'via' in x && <p className="truncate text-[11px] text-gray-400">vía {String(x.via)}</p>}
                </Td>
                <Td className="text-right text-gray-600">{x.casos}</Td>
                <Td className="whitespace-nowrap text-right text-gray-600">{formatCOP(x.ventas, true)}</Td>
                <Td className="hidden whitespace-nowrap text-right text-gray-400 md:table-cell">{formatCOP(x.costo, true)}</Td>
                <Td className="whitespace-nowrap text-right">{barra(x.pct, '#0274be')}<p className="text-[10px] text-gray-400">{formatCOP(x.margen, true)}</p></Td>
                <Td className="hidden whitespace-nowrap text-right text-gray-600 md:table-cell">{x.precio_cliente ? formatCOP(x.precio_cliente, true) : '—'}</Td>
                <Td className="whitespace-nowrap text-right">{x.pct_dist !== null ? <>{barra(x.pct_dist, '#d68910', 50)}<p className="text-[10px] text-gray-400">{formatCOP(x.margen_dist, true)}</p></> : <span className="text-xs text-gray-300">sin sell-out</span>}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CardShell>
  )
}

/** Mirada por ciudad: dónde se cotiza, cuánto se aprueba, cuánto deja y por qué se pierde */
function PorCiudad({ r, onCiudad }: { r: Reporte | undefined; onCiudad: (c: string) => void }) {
  const filas = r?.por_ciudad ?? []
  const max = Math.max(1, ...filas.map((x) => x.ventas))
  const p = (v: number | null) => (v === null ? '—' : `${Math.round(v)}%`)
  return (
    <CardShell title="Mirada por ciudad" subtitle={`${r?.anio ?? ''} · ciudad de la institución donde se opera · clic en una ciudad para filtrar todo el reporte`}>
      <div className="max-h-[26rem] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white">
            <tr className="border-b border-gray-50 bg-gray-50/60">
              <Th>Ciudad</Th>
              <Th className="text-right">Cotiz.</Th>
              <Th className="text-right">Aprobación</Th>
              <Th className="text-right">Ventas</Th>
              <Th className="hidden lg:table-cell">Participación</Th>
              <Th className="text-right">Margen Inn.</Th>
              <Th className="text-right">Margen dist.</Th>
              <Th className="hidden md:table-cell">Motivo principal de pérdida</Th>
              <Th className="hidden 2xl:table-cell">Distribuidores · clientes finales</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filas.map((x) => (
              <tr key={x.ciudad} onClick={() => onCiudad(x.ciudad)} className="cursor-pointer hover:bg-gray-50/80">
                <Td className="whitespace-nowrap"><span className="flex items-center gap-1.5 font-medium text-[#0274be]"><Bandera pais={x.pais} />{x.ciudad}</span></Td>
                <Td className="text-right text-gray-600">{x.cotizaciones}</Td>
                <Td className={cn('text-right font-medium', (x.tasa ?? 0) >= 70 ? 'text-[#27ae60]' : (x.tasa ?? 0) >= 50 ? 'text-[#d68910]' : 'text-[#e74c3c]')}>{p(x.tasa)}</Td>
                <Td className="whitespace-nowrap text-right font-medium text-[#1d3461]">{formatCOP(x.ventas, true)}</Td>
                <Td className="hidden w-32 lg:table-cell"><Barra valor={x.ventas} max={max} color={CHART.marino} /></Td>
                <Td className="text-right font-medium text-[#0274be]">{p(x.margen_pct)}</Td>
                <Td className="text-right font-medium text-[#d68910]">{p(x.margen_dist_pct)}</Td>
                <Td className="hidden whitespace-nowrap text-xs md:table-cell">{x.motivo ? <span className="flex items-center gap-1.5 text-gray-600"><span className="h-2 w-2 rounded-full" style={{ background: MOTIVO_NO_APROBADA[x.motivo].color }} />{MOTIVO_NO_APROBADA[x.motivo].label} <span className="text-gray-400">({x.no_aprobadas})</span></span> : <span className="text-gray-300">—</span>}</Td>
                <Td className="hidden max-w-[260px] truncate text-xs text-gray-500 2xl:table-cell">{[...x.distribuidores, ...x.clientes_finales].join(' · ')}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CardShell>
  )
}
