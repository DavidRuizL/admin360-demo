import type { EstadoRegistro } from '@/lib/constants'
import type { Linea, Pais, RegistroSanitario } from '@/types'
import { differenceInCalendarDays, parseISO } from 'date-fns'

/** Estado de un registro sanitario en una fecha (por defecto, hoy) */
export function estadoRegistro(r: RegistroSanitario | undefined, fecha: string): EstadoRegistro {
  if (!r) return 'SIN_REGISTRO'
  if (r.tramite || !r.otorgado) return 'EN_TRAMITE'
  if (r.otorgado > fecha) return 'EN_TRAMITE'
  if (r.vence && r.vence <= fecha) return 'VENCIDO'
  if (r.vence && differenceInCalendarDays(parseISO(r.vence), parseISO(fecha)) <= 90) return 'POR_VENCER'
  return 'VIGENTE'
}

/** ¿Se puede vender (cotizar y despachar) esta línea en el país en esa fecha? */
export function lineaHabilitada(registros: RegistroSanitario[], pais: Pais, linea: Linea, fecha: string): boolean {
  const r = registros.find((x) => x.pais === pais && x.linea === linea)
  const e = estadoRegistro(r, fecha)
  return e === 'VIGENTE' || e === 'POR_VENCER'
}

/** TRM del mes de una fecha; si el mes no está en la serie, la más reciente */
export function trmDe(serie: Record<string, number>, fecha: string): number {
  const mes = fecha.slice(0, 7)
  if (serie[mes]) return serie[mes]!
  const meses = Object.keys(serie).sort()
  const previo = meses.filter((m) => m <= mes).pop() ?? meses[0]
  return previo ? serie[previo]! : 4_000
}

/** Tasa de una moneda a COP en una fecha (COP = 1; USD = TRM; EUR = tasa EUR/COP) */
export function tasaDe(db: { trm: Record<string, number>; trm_eur?: Record<string, number> }, moneda: 'COP' | 'USD' | 'EUR', fecha: string): number {
  if (moneda === 'USD') return trmDe(db.trm, fecha)
  if (moneda === 'EUR') return db.trm_eur && Object.keys(db.trm_eur).length ? trmDe(db.trm_eur, fecha) : Math.round(trmDe(db.trm, fecha) * 1.12)
  return 1
}
