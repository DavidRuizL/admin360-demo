import { clsx, type ClassValue } from 'clsx'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Formatea un entero de pesos colombianos: 48200000 → "$48,2M" o "$1.500.000" */
export function formatCOP(value: number, compact = false): string {
  if (compact) {
    const abs = Math.abs(value)
    if (abs >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2).replace('.', ',')} MM`
    if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(1).replace('.', ',')}M`
    if (abs >= 1_000) return `$${(value / 1_000).toFixed(0)}K`
  }
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(value)
}

export function formatNum(value: number, decimals = 0): string {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(value)
}

/** Fechas "de calendario" se guardan como YYYY-MM-DD; parseISO las interpreta en hora local (sin desfase). */
export function formatDate(date: string | null | undefined, pattern = 'dd MMM yyyy'): string {
  if (!date) return '—'
  return format(parseISO(date), pattern, { locale: es })
}

export function hoyISO(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function diasEntre(desde: string, hasta: string = hoyISO()): number {
  return differenceInCalendarDays(parseISO(hasta), parseISO(desde))
}

export function calcularEdad(fechaNacimiento: string): number {
  const hoy = new Date()
  const nac = parseISO(fechaNacimiento)
  let edad = hoy.getFullYear() - nac.getFullYear()
  const m = hoy.getMonth() - nac.getMonth()
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--
  return edad
}

/** "María Fernanda López Ruiz" → "M. F. L. R." — para roles sin acceso a datos de pacientes */
export function enmascararNombre(nombre: string): string {
  return nombre
    .split(' ')
    .filter(Boolean)
    .map((p) => `${p[0]}.`)
    .join(' ')
}

export function iniciales(nombre: string): string {
  return nombre
    .replace(/^(Dr\.|Dra\.)\s*/, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
}

/** Moneda extranjera con formato es-CO: 2150 → "US$ 2.150" · compacto: 215000 → "US$ 215K" */
function formatExtranjera(simbolo: string, value: number, compact: boolean): string {
  if (compact) {
    const abs = Math.abs(value)
    if (abs >= 1_000_000) return `${simbolo} ${(value / 1_000_000).toFixed(2).replace('.', ',')}M`
    if (abs >= 10_000) return `${simbolo} ${(value / 1_000).toFixed(0)}K`
    if (abs >= 1_000) return `${simbolo} ${(value / 1_000).toFixed(1).replace('.', ',')}K`
  }
  return `${simbolo} ${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(value)}`
}

export function formatUSD(value: number, compact = false): string {
  return formatExtranjera('US$', value, compact)
}

export function formatEUR(value: number, compact = false): string {
  return formatExtranjera('€', value, compact)
}

/** Formatea en la moneda indicada (COP, USD o EUR) */
export function formatMoney(value: number, moneda: 'COP' | 'USD' | 'EUR', compact = false): string {
  return moneda === 'USD' ? formatUSD(value, compact) : moneda === 'EUR' ? formatEUR(value, compact) : formatCOP(value, compact)
}

/** Variación porcentual redondeada; null si no hay base */
export function variacion(actual: number, anterior: number): number | null {
  if (!anterior) return actual ? null : 0
  return Math.round(((actual - anterior) / anterior) * 100)
}
