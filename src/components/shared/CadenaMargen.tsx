'use client'

import type { Margen } from '@/lib/mock/server'
import { formatCOP } from '@/lib/utils'

const pct = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`)

/**
 * Cadena de margen de los casos aprobados: del precio al cliente final (sell-out) al costo de Innmetec.
 * Nivel 2: distribuidor → cliente final. Nivel 1: Innmetec → distribuidor.
 */
export function CadenaMargen({ m }: { m: Margen }) {
  if (!m.casos) return <p className="px-4 py-6 text-center text-xs text-gray-400">Sin casos aprobados en el periodo</p>
  const conSellOut = m.precio_cliente > 0
  // Con sell-out, la base es el precio al cliente final; sin él (exportación), la venta de Innmetec
  const base = conSellOut ? m.precio_cliente : m.ventas
  const segmentos = [
    { label: 'Costo Innmetec', valor: m.costo, color: '#cfd8e3' },
    { label: 'Margen Innmetec', valor: m.margen, color: '#0274be' },
    ...(conSellOut
      ? [
          { label: 'Costos del distribuidor', valor: m.costos_dist, color: '#f5cba7' },
          { label: 'Margen del distribuidor', valor: m.margen_dist, color: '#d68910' },
        ]
      : []),
  ]
  const total = segmentos.reduce((s, x) => s + Math.max(0, x.valor), 0) || base || 1
  return (
    <div className="p-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-[#e6f2fa]/60 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">Nivel 1 · Innmetec</p>
          <p className="text-lg font-bold text-[#0274be]">{pct(m.pct)}</p>
          <p className="text-[11px] text-gray-500">{formatCOP(m.margen, true)} sobre {formatCOP(m.ventas, true)}</p>
        </div>
        <div className="rounded-lg bg-[#fef5e7] px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">Nivel 2 · Distribuidor</p>
          <p className="text-lg font-bold text-[#d68910]">{conSellOut ? pct(m.pct_dist) : '—'}</p>
          <p className="text-[11px] text-gray-500">{conSellOut ? `${formatCOP(m.margen_dist, true)} sobre ${formatCOP(m.precio_cliente, true)}` : 'Sin dato de sell-out'}</p>
        </div>
      </div>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-gray-100">
        {segmentos.map((s) => <div key={s.label} title={`${s.label}: ${formatCOP(s.valor, true)}`} style={{ width: `${(Math.max(0, s.valor) / total) * 100}%`, background: s.color }} />)}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
        {segmentos.map((s) => (
          <span key={s.label} className="flex items-center justify-between gap-1.5 text-[11px] text-gray-600">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
            <span className="text-gray-400">{Math.round((s.valor / total) * 100)}%</span>
          </span>
        ))}
      </div>
      <p className="mt-2 text-[10px] text-gray-400">
        {conSellOut ? `Precio al cliente final ${formatCOP(m.precio_cliente, true)} · ${(m.precio_cliente / Math.max(1, m.ventas)).toLocaleString('es-CO', { maximumFractionDigits: 2 })}× el precio Innmetec · ` : ''}
        {m.casos} casos aprobados · costo Innmetec = material consumido + conversión estándar{conSellOut ? '' : ' + logística de exportación'}
      </p>
    </div>
  )
}
