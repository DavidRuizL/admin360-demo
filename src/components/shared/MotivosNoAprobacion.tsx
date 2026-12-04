'use client'

import { MOTIVO_NO_APROBADA } from '@/lib/constants'
import type { ResumenMotivos } from '@/lib/mock/server'
import { formatCOP, formatMoney } from '@/lib/utils'
import type { Moneda } from '@/types'

const pctFmt = (v: number) => `${v.toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`

/** Franja 100 % con la mezcla de motivos y leyenda (para encabezados de listados) */
export function MotivosFranja({ r, titulo = 'Por qué no se aprueban' }: { r: ResumenMotivos; titulo?: string }) {
  if (!r.no_aprobadas) return null
  const comp = r.competidores[0]
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-semibold text-[#1d3461]">
          {titulo}
          <span className="ml-2 text-xs font-normal text-gray-400">
            {r.no_aprobadas} no aprobadas de {r.decididas} decididas ({pctFmt(r.decididas ? (r.no_aprobadas / r.decididas) * 100 : 0)}) · {formatCOP(r.valor_perdido, true)} sin cerrar
          </span>
        </p>
        {comp && <p className="text-[11px] text-gray-500">Competidor más frecuente: <span className="font-medium text-[#1d3461]">{comp.nombre}</span> ({comp.n})</p>}
      </div>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-gray-100">
        {r.motivos.map((m) => (
          <div key={m.motivo} title={`${MOTIVO_NO_APROBADA[m.motivo].label}: ${m.n} (${pctFmt(m.pct)})`} style={{ width: `${m.pct}%`, background: MOTIVO_NO_APROBADA[m.motivo].color }} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {r.motivos.map((m) => (
          <span key={m.motivo} className="flex items-center gap-1.5 text-[11px] text-gray-600">
            <span className="h-2 w-2 rounded-full" style={{ background: MOTIVO_NO_APROBADA[m.motivo].color }} />
            {MOTIVO_NO_APROBADA[m.motivo].label} <span className="font-semibold text-[#1d3461]">{pctFmt(m.pct)}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/** Barras por motivo con número, participación y valor no cerrado; competidores debajo */
export function MotivosBarras({ r, moneda = 'COP', competidores = true }: { r: ResumenMotivos; moneda?: Moneda; competidores?: boolean }) {
  if (!r.no_aprobadas) return <p className="px-4 py-6 text-center text-xs text-gray-400">Sin cotizaciones no aprobadas en el periodo</p>
  const max = Math.max(1, ...r.motivos.map((m) => m.n))
  const valor = (m: { valor: number; valor_moneda: number }) => (moneda === 'COP' ? formatCOP(m.valor, true) : formatMoney(m.valor_moneda, moneda, true))
  return (
    <div className="space-y-2.5 p-4">
      {r.motivos.map((m) => (
        <div key={m.motivo} title={MOTIVO_NO_APROBADA[m.motivo].ayuda}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-gray-600"><span className="h-2 w-2 rounded-full" style={{ background: MOTIVO_NO_APROBADA[m.motivo].color }} />{MOTIVO_NO_APROBADA[m.motivo].label}</span>
            <span className="whitespace-nowrap text-gray-400"><span className="font-semibold text-[#1d3461]">{m.n}</span> · {pctFmt(m.pct)} · {valor(m)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full" style={{ width: `${(m.n / max) * 100}%`, background: MOTIVO_NO_APROBADA[m.motivo].color }} /></div>
        </div>
      ))}
      {competidores && r.competidores.length > 0 && (
        <div className="border-t border-gray-50 pt-2.5">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">A quién se fueron los casos</p>
          {r.competidores.slice(0, 4).map((k) => (
            <div key={k.nombre} className="flex justify-between text-xs text-gray-600"><span className="truncate">{k.nombre}</span><span className="text-gray-400">{k.n} · {formatCOP(k.valor, true)}</span></div>
          ))}
        </div>
      )}
    </div>
  )
}
