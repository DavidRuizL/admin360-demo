'use client'

import type { BadgeCfg } from '@/lib/constants'
import { MESES } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

// ── Badges ──────────────────────────────────────────────────────────────────
export function Badge({ cfg, className }: { cfg: BadgeCfg; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium', className)} style={{ background: cfg.bg, color: cfg.color }}>
      {cfg.label}
    </span>
  )
}

// ── KPIs ────────────────────────────────────────────────────────────────────
/** KPI compacto con punto de color (cabecera de módulos tabla, igual que C3) */
export function KpiDot({ label, value, dot, sub }: { label: string; value: React.ReactNode; dot: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-sm">
      <div className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: dot }} />
      <div className="min-w-0">
        <p className="truncate text-lg font-bold text-[#1d3461]">{value}</p>
        <p className="truncate text-xs text-gray-400">{label}{sub ? <span className="text-gray-300"> · {sub}</span> : null}</p>
      </div>
    </div>
  )
}

/** KPI de dashboard con acento superior */
export function KpiCard({ label, value, sub, subColor = 'text-gray-400', accent }: { label: string; value: React.ReactNode; sub?: React.ReactNode; subColor?: string; accent: string }) {
  return (
    <div className="rounded-xl border border-t-[3px] border-gray-100 bg-white px-4 py-3 shadow-sm" style={{ borderTopColor: accent }}>
      <p className="text-xs font-medium text-gray-400">{label}</p>
      <p className="mt-1 text-2xl font-bold text-[#1d3461]">{value}</p>
      {sub && <p className={cn('mt-0.5 text-xs', subColor)}>{sub}</p>}
    </div>
  )
}

export function SkeletonCard() {
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-sm">
      <div className="h-3 w-24 animate-pulse rounded bg-gray-100" />
      <div className="mt-2 h-6 w-32 animate-pulse rounded bg-gray-100" />
      <div className="mt-2 h-3 w-20 animate-pulse rounded bg-gray-100" />
    </div>
  )
}

export function CardShell({ title, subtitle, action, children, className }: { title: string; subtitle?: string | undefined; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm', className)}>
      <div className="flex items-center justify-between border-b border-gray-50 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-[#1d3461]">{title}</p>
          {subtitle && <p className="text-[11px] text-gray-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

// ── Filtros (estado activo = borde y fondo azul, regla C3) ──────────────────
const activoCls = 'border-[#0274be] bg-[#e6f2fa] text-[#0274be] font-medium'
const inactivoCls = 'border-gray-200 bg-white text-gray-600'

export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn('h-8 w-full rounded-md border pl-8 pr-3 text-sm outline-none transition-colors focus:border-[#0274be] sm:w-60', value ? activoCls : 'border-gray-200 bg-white text-[#1d3461]')}
      />
    </div>
  )
}

export function FilterSelect({ value, onChange, options, placeholder }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={cn('h-8 max-w-[14rem] rounded-md border px-2 text-sm outline-none transition-colors', value ? activoCls : inactivoCls)}>
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

/** Filtro de período mes/año (mismo componente de C3) */
export function buildFechaParams(periodo: string): { fecha_desde?: string; fecha_hasta?: string } {
  if (!periodo) return {}
  const [year, mes] = periodo.split('-')
  if (mes) {
    const y = parseInt(year ?? '0', 10)
    const m = parseInt(mes, 10)
    const last = new Date(y, m, 0).getDate()
    return { fecha_desde: `${year}-${mes}-01`, fecha_hasta: `${year}-${mes}-${String(last).padStart(2, '0')}` }
  }
  return { fecha_desde: `${year}-01-01`, fecha_hasta: `${year}-12-31` }
}

export function labelPeriodo(p: string) {
  if (!p) return 'Período'
  const [y, m] = p.split('-')
  if (m) return `${(MESES[parseInt(m, 10) - 1] ?? '').slice(0, 3)} ${y}`
  return `Año ${y}`
}

export function PeriodoPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(new Date().getFullYear())
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function h(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className={cn('flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm outline-none transition-colors', value ? activoCls : inactivoCls)}>
        <span>{labelPeriodo(value)}</span>
        {value && (
          <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onChange('') }} className="ml-1 text-xs text-gray-400 hover:text-gray-600">✕</span>
        )}
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-56 rounded-lg border border-gray-200 bg-white p-3 shadow-lg">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setYear((y) => y - 1)} className="rounded p-1 hover:bg-gray-100"><ChevronLeft className="h-4 w-4 text-gray-500" /></button>
            <button type="button" onClick={() => { onChange(String(year)); setOpen(false) }} className="text-sm font-bold text-[#1d3461] transition-colors hover:text-[#0274be]">{year}</button>
            <button type="button" onClick={() => setYear((y) => y + 1)} className="rounded p-1 hover:bg-gray-100"><ChevronRight className="h-4 w-4 text-gray-500" /></button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MESES.map((m, i) => {
              const val = `${year}-${String(i + 1).padStart(2, '0')}`
              return (
                <button key={m} type="button" onClick={() => { onChange(val); setOpen(false) }} className={cn('rounded py-1.5 text-xs font-medium transition-colors', value === val ? 'bg-[#0274be] text-white' : 'text-gray-600 hover:bg-gray-100')}>
                  {m.slice(0, 3)}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export function LimpiarFiltros({ visible, onClick }: { visible: boolean; onClick: () => void }) {
  if (!visible) return null
  return (
    <button onClick={onClick} className="flex h-8 items-center gap-1 rounded-md border border-gray-200 px-2.5 text-xs text-gray-500 transition-colors hover:bg-gray-50">
      <X className="h-3 w-3" /> Limpiar
    </button>
  )
}

export function BotonSecundario({ children, onClick, disabled, title }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; title?: string }) {
  return (
    <button onClick={onClick} disabled={disabled} title={title} className="flex h-8 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50">
      {children}
    </button>
  )
}

export function BotonPrimario({ children, onClick, disabled, className, type = 'button' }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string; type?: 'button' | 'submit' }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cn('flex h-8 items-center justify-center gap-1.5 rounded-md bg-[#0274be] px-3 text-sm font-medium text-white transition-colors hover:bg-[#025e9a] disabled:opacity-50', className)}>
      {children}
    </button>
  )
}

// ── Tabla ───────────────────────────────────────────────────────────────────
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn('whitespace-nowrap px-4 py-3 text-left text-xs font-semibold text-gray-500', className)}>{children}</th>
}

export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn('px-4 py-3', className)}>{children}</td>
}

export function FilasSkeleton({ filas = 6, columnas }: { filas?: number; columnas: number }) {
  return (
    <>
      {Array.from({ length: filas }).map((_, i) => (
        <tr key={i}>
          {Array.from({ length: columnas }).map((__, j) => (
            <td key={j} className="px-4 py-3">
              <div className="h-3 animate-pulse rounded bg-gray-100" style={{ width: j === 0 ? '140px' : '80px' }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

export function FilaVacia({ columnas, texto }: { columnas: number; texto: string }) {
  return (
    <tr>
      <td colSpan={columnas} className="px-4 py-12 text-center text-sm text-gray-400">{texto}</td>
    </tr>
  )
}

export function Paginacion({ page, totalPages, total, etiqueta, onChange }: { page: number; totalPages: number; total: number; etiqueta: string; onChange: (p: number) => void }) {
  if (totalPages <= 1) return <div className="border-t border-gray-50 px-4 py-2.5 text-xs text-gray-400">{total} {etiqueta}</div>
  return (
    <div className="flex items-center justify-between border-t border-gray-50 px-4 py-2.5">
      <p className="text-xs text-gray-400">{total} {etiqueta} · página {page} de {totalPages}</p>
      <div className="flex items-center gap-1">
        <button onClick={() => onChange(Math.max(1, page - 1))} disabled={page === 1} className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-40" aria-label="Página anterior"><ChevronLeft className="h-4 w-4" /></button>
        <button onClick={() => onChange(Math.min(totalPages, page + 1))} disabled={page === totalPages} className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-40" aria-label="Página siguiente"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  )
}

// ── Panel lateral de detalle y modal ────────────────────────────────────────
export function SidePanel({ open, onClose, titulo, subtitulo, children, footer, ancho = 'max-w-md' }: { open: boolean; onClose: () => void; titulo: React.ReactNode; subtitulo?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; ancho?: string }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className={cn('relative z-50 flex h-full w-full flex-col bg-white shadow-2xl', ancho)}>
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[#1d3461]">{titulo}</div>
            {subtitulo && <div className="mt-1">{subtitulo}</div>}
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 hover:bg-gray-100" aria-label="Cerrar"><X className="h-4 w-4 text-gray-500" /></button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-5 py-4">{footer}</div>}
      </div>
    </div>
  )
}

export function Modal({ open, onClose, titulo, children, footer, ancho = 'max-w-lg', bloqueado }: { open: boolean; onClose: () => void; titulo: string; children: React.ReactNode; footer?: React.ReactNode; ancho?: string; bloqueado?: boolean }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={() => !bloqueado && onClose()} />
      <div className={cn('relative z-10 flex max-h-[92vh] w-full flex-col rounded-2xl bg-white shadow-2xl', ancho)}>
        <div className="flex items-center justify-between border-b px-5 py-4">
          <p className="text-sm font-semibold text-[#1d3461]">{titulo}</p>
          <button onClick={onClose} disabled={bloqueado} className="rounded-md p-1.5 hover:bg-gray-100 disabled:opacity-50" aria-label="Cerrar"><X className="h-4 w-4 text-gray-500" /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-5 py-4">{footer}</div>}
      </div>
    </div>
  )
}

export function BotonCancelar({ onClick, children = 'Cancelar' }: { onClick: () => void; children?: React.ReactNode }) {
  return <button onClick={onClick} className="rounded-md px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">{children}</button>
}

export function BotonGuardar({ onClick, cargando, children, color = '#0274be' }: { onClick: () => void; cargando: boolean; children: React.ReactNode; color?: string }) {
  return (
    <button onClick={onClick} disabled={cargando} className="rounded-md px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50" style={{ background: color }}>
      {cargando ? 'Guardando...' : children}
    </button>
  )
}

// ── Formularios (patrón obligatorio C3: errores por campo) ──────────────────
export function inputCls(hasError: boolean) {
  return `w-full rounded-md border px-3 py-1.5 text-sm outline-none focus:ring-1 ${
    hasError ? 'border-red-400 focus:border-red-500 focus:ring-red-200' : 'border-gray-200 focus:border-[#0274be] focus:ring-[#0274be]'
  }`
}

export function Field({ label, error, children, hint }: { label: string; error?: string | undefined; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-xs text-gray-500">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-red-500">{error}</p> : hint ? <p className="mt-1 text-xs text-[#0274be]">{hint}</p> : null}
    </div>
  )
}

export function Section({ label, children, action }: { label: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{label}</p>
        {action}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

export function Dato({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[11px] text-gray-400">{label}</p>
      <p className="text-sm text-[#1d3461]">{value ?? '—'}</p>
    </div>
  )
}

export function Chips<T extends string>({ value, onChange, opciones, error }: { value: T | ''; onChange: (v: T) => void; opciones: { value: T; label: string }[]; error?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opciones.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className="rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors"
          style={{
            background: value === o.value ? '#1d3461' : '#fff',
            color: value === o.value ? '#fff' : '#636e72',
            borderColor: error ? '#e74c3c' : value === o.value ? '#1d3461' : '#e5e7eb',
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Barra({ valor, max, color }: { valor: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((valor / max) * 100)) : 0
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

/** Selector segmentado (mercado, vista). Opción activa con el estilo de filtro activo de C3 */
export function Segmentado<T extends string>({ value, onChange, opciones }: { value: T; onChange: (v: T) => void; opciones: { value: T; label: React.ReactNode }[] }) {
  return (
    <div className="inline-flex h-8 items-center rounded-md border border-gray-200 bg-white p-0.5">
      {opciones.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn('flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors', value === o.value ? 'bg-[#e6f2fa] text-[#0274be]' : 'text-gray-500 hover:text-[#1d3461]')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Pestañas de una vista de detalle (subrayado azul Innmetec) */
export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; count?: number | undefined }[] }) {
  return (
    <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-200">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          className={cn('-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors', value === t.value ? 'border-[#0274be] text-[#0274be]' : 'border-transparent text-gray-500 hover:text-[#1d3461]')}
        >
          {t.label}
          {t.count !== undefined && <span className={cn('rounded-full px-1.5 text-[10px]', value === t.value ? 'bg-[#e6f2fa]' : 'bg-gray-100')}>{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** Variación porcentual con flecha y color */
export function Delta({ valor, sufijo = '%', className, vacio = 'nuevo' }: { valor: number | null | undefined; sufijo?: string; className?: string; vacio?: string }) {
  if (valor === null || valor === undefined) return <span className={cn('text-gray-400', className)}>{vacio}</span>
  const color = valor > 0 ? 'text-[#27ae60]' : valor < 0 ? 'text-[#e74c3c]' : 'text-gray-400'
  return <span className={cn('whitespace-nowrap font-medium', color, className)}>{valor > 0 ? '▲' : valor < 0 ? '▼' : '='} {Math.abs(valor)}{sufijo}</span>
}

/** Mini serie de barras (sparkline) sin ejes */
export function MiniBarras({ valores, color = '#0274be', alto = 28 }: { valores: number[]; color?: string; alto?: number }) {
  const max = Math.max(1, ...valores)
  return (
    <div className="flex items-end gap-[2px]" style={{ height: alto }}>
      {valores.map((v, i) => (
        <div key={i} className="w-full min-w-[3px] rounded-sm" style={{ height: `${Math.max(v > 0 ? 8 : 3, (v / max) * 100)}%`, background: v > 0 ? color : '#e5e7eb', opacity: v > 0 ? 0.45 + 0.55 * (i / valores.length) : 1 }} />
      ))}
    </div>
  )
}
