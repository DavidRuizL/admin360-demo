'use client'

import { Bandera } from '@/components/shared/Bandera'
import { apiData, qs } from '@/lib/api'
import { PAISES } from '@/lib/constants'
import { MAPA_CO, MAPA_INT, type FormaMapa } from '@/lib/mapas'
import { cn, formatCOP, formatMoney } from '@/lib/utils'
import type { Pais } from '@/types'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface CiudadDato {
  ciudad: string
  pais: Pais
  valor: number
  valor_cop: number
  casos: number
  cotizaciones: number
  clientes: { id: string; nombre: string; valor: number }[]
}
interface DatosMapa { moneda: 'COP' | 'USD'; total: number; ciudades: CiudadDato[] }

/** Zona del mapa: departamento (Colombia) o país (exportación) */
export interface Zona { id: string; nombre: string; ciudades: string[] }

interface ZonaDato extends Zona {
  pais: Pais
  valor: number
  valor_cop: number
  casos: number
  cotizaciones: number
  part: number
  detalle: CiudadDato[]
  clientes: { id: string; nombre: string; valor: number }[]
}

/**
 * Escala por participación en clases fijas (azules): diferencia mejor las zonas medianas
 * que un degradado continuo, donde todo lo que no es el primer lugar se ve parecido.
 */
const CLASES = [
  { min: 0.2, color: '#08306b', texto: '#ffffff', etiqueta: '≥ 20 %' },
  { min: 0.1, color: '#1361a9', texto: '#ffffff', etiqueta: '10–20 %' },
  { min: 0.05, color: '#3a8fd0', texto: '#ffffff', etiqueta: '5–10 %' },
  { min: 0.02, color: '#79b6e6', texto: '#1d3461', etiqueta: '2–5 %' },
  { min: 0.0001, color: '#bcdaf3', texto: '#1d3461', etiqueta: '< 2 %' },
]
const claseDe = (part: number) => CLASES.find((c) => part >= c.min) ?? null
const SIN_VENTAS = '#eef1f5'
const pct = (p: number) => `${(p * 100).toLocaleString('es-CO', { maximumFractionDigits: p < 0.1 ? 1 : 0 })} %`

/** Nombres de departamento del GeoJSON (MAYÚSCULAS sin tildes) a formato legible */
const TILDES: Record<string, string> = {
  ATLANTICO: 'Atlántico', BOLIVAR: 'Bolívar', BOYACA: 'Boyacá', CORDOBA: 'Córdoba', CAQUETA: 'Caquetá', CHOCO: 'Chocó',
  QUINDIO: 'Quindío', GUAINIA: 'Guainía', VAUPES: 'Vaupés', 'BOGOTÁ D.C.': 'Bogotá D.C.',
}
function nombreDepto(n: string) {
  if (TILDES[n]) return TILDES[n]!
  return n.toLowerCase().split(' ').map((w, i) => (i > 0 && ['de', 'del', 'la', 'y'].includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
}

export function MapaCalor({ mercado, zona, onZona, className }: { mercado: 'CO' | 'INT'; zona: Zona | null; onZona: (z: Zona | null) => void; className?: string }) {
  const { data } = useQuery({ queryKey: ['clientes', 'mapa', mercado], queryFn: () => apiData<DatosMapa>(`/clientes/mapa${qs({ mercado })}`) })
  const [hover, setHover] = useState<{ z: ZonaDato; x: number; y: number } | null>(null)
  const caja = useRef<HTMLDivElement>(null)
  // Escala píxeles de pantalla → unidades del mapa, para que textos y marcadores no se encojan con el mapa
  const [tamano, setTamano] = useState<{ w: number; h: number } | null>(null)
  useEffect(() => {
    const el = caja.current
    if (!el) return
    const medir = () => setTamano({ w: el.clientWidth - 16, h: el.clientHeight - 8 })
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [mercado])
  const int = mercado === 'INT'
  const mapa = int ? MAPA_INT : MAPA_CO
  const ciudades = data?.ciudades ?? []
  const moneda = data?.moneda ?? (int ? 'USD' : 'COP')
  const total = Math.max(1, ciudades.reduce((s, c) => s + c.valor, 0))
  const pxAMapa = tamano && tamano.w > 0 ? 1 / (int || tamano.h <= 0 ? tamano.w / mapa.w : Math.min(tamano.w / mapa.w, tamano.h / mapa.h)) : 1
  const u = (px: number) => px * pxAMapa

  // ── Agregación por zona (departamento o país) ──
  const zonas: Record<string, ZonaDato> = {}
  if (!int) {
    for (const f of MAPA_CO.deptos) {
      const nombres = Object.entries(MAPA_CO.ciudades).filter(([, p]) => p.depto === f.id).map(([c]) => c)
      zonas[f.id] = { id: f.id, nombre: nombreDepto(f.nombre ?? ''), pais: 'CO', ciudades: nombres, valor: 0, valor_cop: 0, casos: 0, cotizaciones: 0, part: 0, detalle: [], clientes: [] }
    }
  }
  for (const c of ciudades) {
    const id = int ? c.pais : MAPA_CO.ciudades[c.ciudad]?.depto ?? ''
    if (!id) continue
    const z = (zonas[id] ??= { id, nombre: PAISES[c.pais].nombre, pais: c.pais, ciudades: [], valor: 0, valor_cop: 0, casos: 0, cotizaciones: 0, part: 0, detalle: [], clientes: [] })
    if (!z.ciudades.includes(c.ciudad)) z.ciudades.push(c.ciudad)
    z.valor += c.valor
    z.valor_cop += c.valor_cop
    z.casos += c.casos
    z.cotizaciones += c.cotizaciones
    z.detalle.push(c)
    for (const k of c.clientes) {
      const e = z.clientes.find((x) => x.id === k.id)
      if (e) e.valor += k.valor
      else z.clientes.push({ ...k })
    }
  }
  for (const z of Object.values(zonas)) {
    z.part = z.valor / total
    z.clientes.sort((a, b) => b.valor - a.valor)
    z.detalle.sort((a, b) => b.valor - a.valor)
  }
  const ranking = Object.values(zonas).filter((z) => z.valor > 0).sort((a, b) => b.valor - a.valor)

  // ── Geometría ──
  /** Posición de una ciudad en el lienzo (Colombia por departamentos o mapamundi) */
  function pos(nombre: string): { x: number; y: number } | null {
    return (int ? MAPA_INT.ciudades[nombre] : MAPA_CO.ciudades[nombre]) ?? null
  }
  /** Punto de referencia de una zona: su ciudad con más ventas */
  const ancla = (z: ZonaDato) => (z.detalle[0] ? pos(z.detalle[0].ciudad) : z.ciudades[0] ? pos(z.ciudades[0]) : null)

  const zonaDeForma = (f: FormaMapa): ZonaDato | undefined => (int ? (f.pais && f.pais !== 'CO' ? zonas[f.pais] : undefined) : zonas[f.id])
  function relleno(f: FormaMapa) {
    if (int && !f.pais) return '#dfe5ec'
    if (int && f.pais === 'CO') return '#dde4ed'
    const z = zonaDeForma(f)
    return z && z.valor > 0 ? claseDe(z.part)?.color ?? SIN_VENTAS : SIN_VENTAS
  }

  function mover(e: React.MouseEvent, z: ZonaDato) {
    const r = caja.current?.getBoundingClientRect()
    if (!r) return
    setHover({ z, x: e.clientX - r.left, y: e.clientY - r.top })
  }
  const seleccionar = (z: ZonaDato) => onZona(zona?.id === z.id ? null : { id: z.id, nombre: z.nombre, ciudades: z.ciudades })

  /** Forma interactiva (departamento o país): el color queda dentro de su contorno */
  const forma = (f: FormaMapa, ancho: number) => {
    const z = zonaDeForma(f)
    const activa = !!z && (z.valor > 0 || z.cotizaciones > 0)
    const sel = !!z && zona?.id === z.id
    return (
      <path
        key={f.id}
        d={f.d}
        fill={relleno(f)}
        stroke={sel ? '#f39c12' : '#ffffff'}
        strokeWidth={sel ? 2.4 : ancho}
        strokeLinejoin="round"
        className={cn(activa && 'cursor-pointer transition-opacity hover:opacity-80')}
        onMouseMove={activa ? (e) => mover(e, z!) : undefined}
        onMouseLeave={() => setHover(null)}
        onClick={activa ? () => seleccionar(z!) : undefined}
      />
    )
  }

  // La forma seleccionada se dibuja al final para que su borde quede visible
  const ordenar = (lista: FormaMapa[]) => [...lista].sort((a, b) => Number(zonaDeForma(a)?.id === zona?.id) - Number(zonaDeForma(b)?.id === zona?.id))
  const origen = MAPA_INT.ciudades['Medellín']!

  /** Nombre corto en el mapa (países); el nombre completo va en el detalle y el ranking */
  const rotulo = (z: ZonaDato) => (int ? PAISES[z.pais].corto : z.nombre)

  // Etiquetas de zona sin superponerse (las de más participación primero)
  const etiquetas: { z: ZonaDato; x: number; y: number; anchor: 'start' | 'end' }[] = []
  {
    const cajas: { x0: number; y0: number; x1: number; y1: number }[] = []
    if (int) cajas.push({ x0: origen.x - u(104), y0: origen.y - u(2), x1: origen.x - u(4), y1: origen.y + u(10) })
    for (const z of ranking.slice(0, int ? 6 : 7)) {
      const p = ancla(z)
      if (!p) continue
      const ancho = u((rotulo(z).length + pct(z.part).length + 1) * 6.4)
      const opciones = [
        { x: p.x + u(7), y: p.y - u(5), anchor: 'start' as const },
        { x: p.x - u(7), y: p.y - u(5), anchor: 'end' as const },
        { x: p.x + u(7), y: p.y + u(14), anchor: 'start' as const },
        { x: p.x - u(7), y: p.y + u(14), anchor: 'end' as const },
      ]
      const libre = opciones.find((o) => {
        const b = { x0: o.anchor === 'start' ? o.x : o.x - ancho, x1: o.anchor === 'start' ? o.x + ancho : o.x, y0: o.y - u(10), y1: o.y + u(2) }
        return b.x0 >= 0 && b.x1 <= mapa.w && !cajas.some((k) => b.x0 < k.x1 && b.x1 > k.x0 && b.y0 < k.y1 && b.y1 > k.y0)
      }) ?? opciones[0]!
      cajas.push({ x0: libre.anchor === 'start' ? libre.x : libre.x - ancho, x1: libre.anchor === 'start' ? libre.x + ancho : libre.x, y0: libre.y - u(10), y1: libre.y + u(2) })
      etiquetas.push({ z, ...libre })
    }
  }

  return (
    <div className={cn('flex flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-gray-50 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#1d3461]">Mapa de calor · {int ? 'exportación por país' : 'Colombia por departamento'}</p>
          <p className="text-[11px] text-gray-400">Participación en las ventas aprobadas de los últimos 12 meses{int ? ' (USD equivalentes)' : ''} · clic en {int ? 'un país' : 'un departamento'} para filtrar</p>
        </div>
        {zona && (
          <button onClick={() => onZona(null)} className="flex shrink-0 items-center gap-1 rounded-full border border-[#0274be] bg-[#e6f2fa] px-2 py-0.5 text-[11px] font-medium text-[#0274be]">
            {zona.nombre} <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div ref={caja} className={cn('relative px-2 pt-2', int ? 'shrink-0' : 'min-h-0 flex-1')} onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${mapa.w} ${mapa.h}`} className={cn('w-full', int ? 'h-auto' : 'h-full')} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Mapa de participación de ventas en ${int ? 'los mercados de exportación' : 'Colombia por departamento'}`}>
          <g>{ordenar(int ? MAPA_INT.paises : MAPA_CO.deptos).map((f) => forma(f, int ? 0.8 : 1))}</g>

          {int && (
            <>
              {/* Rutas desde Colombia */}
              {ranking.map((z) => {
                const p = ancla(z)
                if (!p) return null
                const d = Math.hypot(p.x - origen.x, p.y - origen.y)
                const mx = (origen.x + p.x) / 2
                const my = (origen.y + p.y) / 2 - Math.min(70, d * 0.35)
                return <path key={`arco-${z.id}`} d={`M${origen.x},${origen.y} Q${mx},${my} ${p.x},${p.y}`} fill="none" stroke={claseDe(z.part)?.color ?? '#94a3b8'} strokeOpacity={0.6} strokeWidth={u(1 + 2 * Math.min(1, z.part / 0.4))} strokeDasharray={`${u(4)} ${u(3)}`} pointerEvents="none" />
              })}
              {/* Marcador por país: Emiratos y República Dominicana son muy pequeños en el mapamundi */}
              {ranking.map((z) => {
                const p = ancla(z)
                const k = claseDe(z.part)
                if (!p || !k) return null
                return (
                  <circle
                    key={`mk-${z.id}`} cx={p.x} cy={p.y} r={u(4 + 4 * Math.min(1, z.part / 0.4))} fill={k.color} stroke={zona?.id === z.id ? '#f39c12' : '#ffffff'} strokeWidth={u(1.5)}
                    className="cursor-pointer" onMouseMove={(e) => mover(e, z)} onMouseLeave={() => setHover(null)} onClick={() => seleccionar(z)}
                  />
                )
              })}
              <circle cx={origen.x} cy={origen.y} r={u(4)} fill="#f39c12" stroke="#fff" strokeWidth={u(1.5)} pointerEvents="none" />
              <text x={origen.x - u(6)} y={origen.y + u(8)} textAnchor="end" fontSize={u(10)} fontWeight={700} fill="#1d3461" stroke="#fff" strokeWidth={u(3)} paintOrder="stroke" pointerEvents="none">Innmetec · Medellín</text>
            </>
          )}

          {/* Ciudades de referencia (en el mapamundi el marcador del país cumple esa función) */}
          <g pointerEvents="none">
            {ciudades.filter((c) => c.valor > 0 && !int).map((c) => {
              const p = pos(c.ciudad)
              return p ? <circle key={`pt-${c.ciudad}`} cx={p.x} cy={p.y} r={2.2} fill="#ffffff" stroke="#1d3461" strokeWidth={1} /> : null
            })}
          </g>

          {/* Nombre de la zona con su participación */}
          <g pointerEvents="none">
            {etiquetas.map((e) => (
              <text key={`lb-${e.z.id}`} x={e.x} y={e.y} textAnchor={e.anchor} fontSize={u(11)} fill="#1d3461" stroke="#fff" strokeWidth={u(3)} paintOrder="stroke">
                <tspan fontWeight={600}>{rotulo(e.z)}</tspan>
                <tspan fill="#4b5563"> {pct(e.z.part)}</tspan>
              </text>
            ))}
          </g>
        </svg>

        {hover && (
          <div className="pointer-events-none absolute z-10 w-60 rounded-lg border border-gray-100 bg-white px-3 py-2 text-xs shadow-lg" style={{ left: Math.min(hover.x + 12, (caja.current?.clientWidth ?? 300) - 248), top: Math.max(4, hover.y - 10) }}>
            <p className="flex items-center justify-between gap-2 font-semibold text-[#1d3461]">
              <span className="flex items-center gap-1.5"><Bandera pais={hover.z.pais} /> {hover.z.nombre}</span>
              {hover.z.valor > 0 && <span className="rounded px-1.5 text-[11px]" style={{ background: claseDe(hover.z.part)?.color, color: claseDe(hover.z.part)?.texto }}>{pct(hover.z.part)}</span>}
            </p>
            <p className="mt-1 text-gray-600">{formatMoney(hover.z.valor, moneda)} aprobado{int && <span className="text-gray-400"> · ≈ {formatCOP(hover.z.valor_cop, true)}</span>}</p>
            <p className="text-gray-400">{hover.z.casos} casos de {hover.z.cotizaciones} cotizaciones</p>
            {hover.z.detalle.filter((c) => c.valor > 0).length > 1 && (
              <p className="mt-1 text-[11px] text-gray-500">{hover.z.detalle.filter((c) => c.valor > 0).map((c) => `${c.ciudad} ${pct(c.valor / total)}`).join(' · ')}</p>
            )}
            {hover.z.clientes.slice(0, 3).map((k) => (
              <p key={k.id} className="mt-0.5 flex justify-between gap-2 text-[11px]"><span className="truncate text-gray-600">{k.nombre}</span><span className="shrink-0 text-gray-400">{formatMoney(k.valor, moneda, true)}</span></p>
            ))}
          </div>
        )}
      </div>

      <div className={cn('border-t border-gray-50 px-4 py-2.5', int && 'min-h-0 flex-1 overflow-y-auto')}>
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-gray-500">
          <span className="font-medium text-gray-400">Participación</span>
          {CLASES.map((k) => (
            <span key={k.color} className="flex items-center gap-1"><span className="h-2.5 w-3.5 rounded-sm" style={{ background: k.color }} />{k.etiqueta}</span>
          ))}
          <span className="flex items-center gap-1"><span className="h-2.5 w-3.5 rounded-sm border border-gray-200" style={{ background: SIN_VENTAS }} />sin ventas</span>
          <span className="ml-auto font-medium text-[#1d3461]">{data ? formatMoney(data.total, moneda, true) : '—'}</span>
        </div>
        {int ? (
          // Exportación: el espacio bajo el mapamundi se usa para un ranking completo por país
          <div className="divide-y divide-gray-50">
            {ranking.map((z, i) => (
              <button key={z.id} onClick={() => seleccionar(z)} className={cn('flex w-full items-center gap-2.5 px-1 py-2 text-left hover:bg-gray-50', zona?.id === z.id && 'bg-[#e6f2fa]')}>
                <span className="w-3 text-[11px] text-gray-400">{i + 1}</span>
                <Bandera pais={z.pais} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-[#1d3461]">{z.nombre}</span>
                  <span className="block truncate text-[11px] text-gray-400">{z.clientes[0]?.nombre ?? '—'} · {z.casos} casos · {z.detalle.filter((c) => c.valor > 0).map((c) => c.ciudad).join(', ')}</span>
                </span>
                <span className="w-20 shrink-0">
                  <span className="block h-1.5 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full" style={{ width: `${Math.max(4, z.part * 100)}%`, background: claseDe(z.part)?.color }} /></span>
                </span>
                <span className="w-24 shrink-0 text-right">
                  <span className="block text-xs font-semibold text-[#1d3461]">{pct(z.part)}</span>
                  <span className="block text-[10px] text-gray-400">{formatMoney(z.valor, moneda, true)}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          {ranking.slice(0, 6).map((z, i) => (
            <button key={z.id} onClick={() => seleccionar(z)} className={cn('flex items-center gap-2 rounded px-1 py-0.5 text-left text-[11px] hover:bg-gray-50', zona?.id === z.id && 'bg-[#e6f2fa]')}>
              <span className="w-3 text-gray-400">{i + 1}</span>
              <span className="h-2.5 w-3 shrink-0 rounded-sm" style={{ background: claseDe(z.part)?.color }} />
              {int && <Bandera pais={z.pais} />}
              <span className="min-w-0 flex-1 truncate text-gray-600" title={z.nombre}>{z.nombre}</span>
              <span className="shrink-0 text-right font-medium text-[#1d3461]">{pct(z.part)}</span>
            </button>
          ))}
        </div>
        )}
      </div>
    </div>
  )
}
