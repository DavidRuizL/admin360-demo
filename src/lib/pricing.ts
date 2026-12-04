import type { Material, Producto } from '@/types'

/**
 * Regla del demo: los precios de la fuente (seguimiento comercial y costeo 2022–2024)
 * se actualizan con un incremento compuesto anual (5 % por defecto) hasta el año consultado.
 *   precio(año) = precio_fuente × (1 + inc)^(año − año_fuente)
 *
 * Lista de exportación (USD): precio COP del año × (1 + recargo de exportación) ÷ TRM de referencia del año,
 * redondeado a US$ 10. El recargo cubre flete internacional, seguro y mantenimiento de registros sanitarios.
 */
export const INCREMENTO_ANUAL_DEFAULT = 0.05
export const RECARGO_EXPORTACION_DEFAULT = 0.08

/** TRM de referencia (COP por USD) con la que se fija la lista de exportación de cada año — simulada */
export const TRM_REFERENCIA: Record<number, number> = { 2023: 4_330, 2024: 4_070, 2025: 4_150, 2026: 3_950 }

export function trmReferencia(anio: number): number {
  const anios = Object.keys(TRM_REFERENCIA).map(Number).sort((a, b) => a - b)
  const y = anios.filter((a) => a <= anio).pop() ?? anios[0]!
  return TRM_REFERENCIA[y]!
}

function factor(anioDestino: number, anioFuente: number, inc: number): number {
  return Math.pow(1 + inc, Math.max(0, anioDestino - anioFuente))
}

/** Precio de lista de un producto para un año; redondeado a $10.000 como en las cotizaciones reales */
export function precioLista(p: Pick<Producto, 'precio_fuente' | 'anio_fuente'>, anio: number, inc = INCREMENTO_ANUAL_DEFAULT): number {
  return Math.round((p.precio_fuente * factor(anio, p.anio_fuente, inc)) / 10_000) * 10_000
}

/** Precio de la lista de exportación en USD para un año */
export function precioUSD(p: Pick<Producto, 'precio_fuente' | 'anio_fuente'>, anio: number, inc = INCREMENTO_ANUAL_DEFAULT, recargo = RECARGO_EXPORTACION_DEFAULT): number {
  return Math.round((precioLista(p, anio, inc) * (1 + recargo)) / trmReferencia(anio) / 10) * 10
}

/** Tasa de referencia EUR/COP de cada año para la lista de exportación en euros (España) — simulada */
export const EUR_REFERENCIA: Record<number, number> = { 2023: 4_680, 2024: 4_400, 2025: 4_560, 2026: 4_560 }

export function eurReferencia(anio: number): number {
  const anios = Object.keys(EUR_REFERENCIA).map(Number).sort((a, b) => a - b)
  const y = anios.filter((a) => a <= anio).pop() ?? anios[0]!
  return EUR_REFERENCIA[y]!
}

/** Precio de la lista de exportación en EUR para un año, redondeado a € 10 */
export function precioEUR(p: Pick<Producto, 'precio_fuente' | 'anio_fuente'>, anio: number, inc = INCREMENTO_ANUAL_DEFAULT, recargo = RECARGO_EXPORTACION_DEFAULT): number {
  return Math.round((precioLista(p, anio, inc) * (1 + recargo)) / eurReferencia(anio) / 10) * 10
}

/** Precio de lista en la moneda del cliente */
export function precioEnMoneda(p: Pick<Producto, 'precio_fuente' | 'anio_fuente'>, moneda: 'COP' | 'USD' | 'EUR', anio: number, inc = INCREMENTO_ANUAL_DEFAULT, recargo = RECARGO_EXPORTACION_DEFAULT): number {
  return moneda === 'USD' ? precioUSD(p, anio, inc, recargo) : moneda === 'EUR' ? precioEUR(p, anio, inc, recargo) : precioLista(p, anio, inc)
}

/** Costo por gramo de un material para un año; redondeado a $10 */
export function costoGramo(m: Pick<Material, 'costo_g_fuente' | 'anio_fuente'>, anio: number, inc = INCREMENTO_ANUAL_DEFAULT): number {
  return Math.round((m.costo_g_fuente * factor(anio, m.anio_fuente, inc)) / 10) * 10
}

export function factorAcumulado(anioDestino: number, anioFuente: number, inc = INCREMENTO_ANUAL_DEFAULT): number {
  return factor(anioDestino, anioFuente, inc)
}
