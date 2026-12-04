/**
 * Backend simulado del demo. Implementa los endpoints de la Fase 1 sobre la base local
 * (localStorage) con el mismo contrato de respuesta que la API de C3: { ok, data, meta }.
 * Al conectar el backend real solo cambia `lib/api.ts`; las vistas no se tocan.
 */
import { AUTORIZADOS, COSTO_CONVERSION, COSTOS_DISTRIBUIDOR_PCT, LOGISTICA_EXPORTACION_COP, MARKUP_CUENTA, MARKUP_DEFAULT, MATERIAL_LOGISTICA } from '@/lib/mock/catalogo'
import { CANAL_QUEJA, ETAPA, LINEA, MOTIVOS_NO_APROBADA, PAISES, PLAZO_ACUSE_QUEJA, ROLES_VEN_PACIENTES, SEVERIDAD_QUEJA, TIPO_QUEJA, type EstadoRegistro, type EstadoSalud } from '@/lib/constants'
import { costoGramo, eurReferencia, factorAcumulado, precioEnMoneda, precioEUR, precioLista, precioUSD, trmReferencia } from '@/lib/pricing'
import { calcularEdad, diasEntre, enmascararNombre, hoyISO, variacion } from '@/lib/utils'
import type {
  MotivoNoAprobada,
  ApiResponse, Caso, Cliente, Cotizacion, DemoDB, Equipo, EstadoCalidad, EstadoCotizacion, Etapa,
  CanalQueja, Factura, Interaccion, ItemCotizacion, Linea, Lote, Material, Moneda, Paciente, Pais, Producto, Queja, SeveridadQueja, TipoInteraccion, TipoQueja, Usuario,
} from '@/types'
import { addDays as addDaysFns, addMonths, format, parseISO, subMonths } from 'date-fns'
import { getDB, getSessionUser, resetDB, saveDB } from './db'
import { estadoRegistro, lineaHabilitada, tasaDe, trmDe } from './reglas'

// ── Helpers ─────────────────────────────────────────────────────────────────
type Q = URLSearchParams
type Body = Record<string, unknown>

const ok = <T,>(data: T, meta?: { page: number; limit: number; total: number; totalPages: number }): ApiResponse<T> =>
  meta ? { ok: true, data, meta } : { ok: true, data }
const fail = (code: string, message: string): ApiResponse<never> => ({ ok: false, error: { code, message } })

const addDays = (iso: string, n: number) => format(addDaysFns(parseISO(iso), n), 'yyyy-MM-dd')
const ahora = () => format(new Date(), "yyyy-MM-dd'T'HH:mm:ss")
const anioActual = () => new Date().getFullYear()
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const contiene = (texto: string | null | undefined, q: string) => !!texto && norm(texto).includes(norm(q))

function paginar<T>(rows: T[], q: Q) {
  const page = Math.max(1, parseInt(q.get('page') ?? '1', 10))
  const limit = Math.min(200, Math.max(1, parseInt(q.get('limit') ?? '20', 10)))
  const total = rows.length
  return { data: rows.slice((page - 1) * limit, page * limit), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } }
}

function enRango(fecha: string, q: Q) {
  const d = q.get('fecha_desde')
  const h = q.get('fecha_hasta')
  const f = fecha.slice(0, 10)
  return (!d || f >= d) && (!h || f <= h)
}

function audit(db: DemoDB, modulo: string, accion: string, detalle: string) {
  const u = getSessionUser()
  db.auditoria.unshift({ id: `aud-${Date.now()}-${Math.round(Math.random() * 1e4)}`, fecha: ahora(), usuario_id: u?.id ?? 'u-ger', modulo, accion, detalle })
}

function idx<T extends { id: string }>(arr: T[]) {
  return new Map(arr.map((x) => [x.id, x]))
}

/** Filtro por mercado: ?pais=PE (exacto) o ?mercado=CO | INT */
function enMercado(pais: Pais | undefined, q: Q): boolean {
  if (!pais) return true
  const p = q.get('pais')
  const m = q.get('mercado')
  if (p && pais !== p) return false
  if (m === 'CO' && pais !== 'CO') return false
  if (m === 'INT' && pais === 'CO') return false
  return true
}

/**
 * Filtro por ciudad (?ciudad=): la ciudad es la de la institución donde se opera el caso.
 * Aplica a cotizaciones, casos, facturas y quejas (las quejas sin caso no tienen ciudad).
 */
function filtroCiudad(db: DemoDB, ciudad: string | null) {
  if (!ciudad) {
    const todo = () => true
    return { activo: false, cot: todo as (c: Cotizacion) => boolean, caso: todo as (k: Caso) => boolean, fac: todo as (x: Factura) => boolean, queja: todo as (x: Queja) => boolean }
  }
  const inst = new Map(db.instituciones.map((i) => [i.id, i.ciudad]))
  const cots = new Set(db.cotizaciones.filter((c) => inst.get(c.institucion_id) === ciudad).map((c) => c.id))
  const casos = new Set(db.casos.filter((k) => cots.has(k.cotizacion_id)).map((k) => k.id))
  return {
    activo: true,
    cot: (c: Cotizacion) => cots.has(c.id),
    caso: (k: Caso) => casos.has(k.id),
    fac: (x: Factura) => casos.has(x.caso_id),
    queja: (x: Queja) => !!x.caso_id && casos.has(x.caso_id),
  }
}

function paisDe(db: DemoDB, clienteId: string): Pais {
  return db.clientes.find((c) => c.id === clienteId)?.pais ?? 'CO'
}

// ── Margen en cada nivel ────────────────────────────────────────────────────
/** Nivel 1: Innmetec → distribuidor. Nivel 2: distribuidor → cliente final (sell-out). Valores COP de casos aprobados. */
export interface Margen {
  casos: number
  ventas: number
  costo: number
  margen: number
  pct: number | null
  /** Sell-out del distribuidor (solo Colombia, donde se conoce el precio al cliente final) */
  precio_cliente: number
  costos_dist: number
  margen_dist: number
  pct_dist: number | null
}

function margenDe(db: DemoDB, cots: Cotizacion[]): Margen {
  const prods = new Map(db.productos.map((p) => [p.id, p]))
  const mats = new Map(db.materiales.map((m) => [m.id, m]))
  const casos = new Map(db.casos.map((k) => [k.id, k]))
  const lotes = new Map(db.lotes.map((l) => [l.id, l]))
  const paises = new Map(db.clientes.map((c) => [c.id, c.pais]))
  let ventas = 0, costo = 0, precio = 0, costosDist = 0, ventasSell = 0, n = 0
  for (const c of cots) {
    if (c.estado !== 'APROBADA') continue
    n++
    ventas += c.total
    const anio = parseInt(c.fecha.slice(0, 4), 10)
    for (const it of c.items) {
      const p = prods.get(it.producto_id)
      if (!p) continue
      costo += COSTO_CONVERSION[p.linea] * factorAcumulado(anio, 2026, db.incremento_anual) * it.cantidad
    }
    // Material: lo realmente consumido en el caso; si aún no se fabricó, el estimado del producto
    const caso = c.caso_id ? casos.get(c.caso_id) : undefined
    const real = caso ? sumar(caso.registros.flatMap((r) => r.consumos), (k) => k.gramos * (lotes.get(k.lote_id)?.costo_g ?? 0)) : 0
    if (real) costo += real
    else {
      const p = prods.get(c.items[0]?.producto_id ?? '')
      const m = p?.material_id ? mats.get(p.material_id) : undefined
      if (p && m) costo += p.gramos_estimados * costoGramo(m, anio, db.incremento_anual)
    }
    if (paises.get(c.cliente_id) !== 'CO') costo += LOGISTICA_EXPORTACION_COP * factorAcumulado(anio, 2026, db.incremento_anual)
    if (c.precio_cliente) {
      precio += c.precio_cliente
      costosDist += c.costos_distribuidor ?? 0
      ventasSell += c.total
    }
  }
  const margenDist = precio - ventasSell - costosDist
  return {
    casos: n,
    ventas,
    costo: Math.round(costo),
    margen: Math.round(ventas - costo),
    pct: ventas ? Math.round(((ventas - costo) / ventas) * 1000) / 10 : null,
    precio_cliente: precio,
    costos_dist: costosDist,
    margen_dist: margenDist,
    pct_dist: precio ? Math.round((margenDist / precio) * 1000) / 10 : null,
  }
}

// ── Motivos de no aprobación ────────────────────────────────────────────────
export interface ResumenMotivos {
  decididas: number
  no_aprobadas: number
  /** Valor COP de lo no aprobado */
  valor_perdido: number
  motivos: { motivo: MotivoNoAprobada; n: number; pct: number; valor: number; valor_moneda: number }[]
  competidores: { nombre: string; n: number; valor: number }[]
}

function resumenMotivos(cots: Cotizacion[]): ResumenMotivos {
  const no = cots.filter((c) => c.estado === 'NO_APROBADA')
  const acc: Partial<Record<MotivoNoAprobada, { n: number; valor: number; valor_moneda: number }>> = {}
  const comp: Record<string, { n: number; valor: number }> = {}
  for (const c of no) {
    const m = c.motivo_no_aprobada ?? 'SIN_RESPUESTA'
    const e = (acc[m] ??= { n: 0, valor: 0, valor_moneda: 0 })
    e.n++
    e.valor += c.total
    e.valor_moneda += c.total_moneda
    if (c.competidor) {
      const k = (comp[c.competidor] ??= { n: 0, valor: 0 })
      k.n++
      k.valor += c.total
    }
  }
  return {
    decididas: cots.filter((c) => c.estado !== 'COTIZADA').length,
    no_aprobadas: no.length,
    valor_perdido: sumar(no, (c) => c.total),
    motivos: (Object.entries(acc) as [MotivoNoAprobada, { n: number; valor: number; valor_moneda: number }][])
      .map(([motivo, v]) => ({ motivo, ...v, pct: Math.round((v.n / Math.max(1, no.length)) * 1000) / 10 }))
      .sort((a, b) => b.n - a.n),
    competidores: Object.entries(comp).map(([nombre, v]) => ({ nombre, ...v })).sort((a, b) => b.n - a.n),
  }
}

/** Cliente directo de Innmetec (le compra y le paga). Los demás son clientes finales de un distribuidor. */
const esDistribuidor = (c: Pick<Cliente, 'tipo'>) => c.tipo === 'DISTRIBUIDOR'

/** Cliente final de una cotización / caso (null en exportación) */
function cuentaFinal(db: DemoDB, cuentaId: string | null | undefined): { id: string; nombre: string; tipo: string } | null {
  const c = cuentaId ? db.clientes.find((x) => x.id === cuentaId) : undefined
  return c ? { id: c.id, nombre: c.nombre, tipo: c.tipo } : null
}
const cuentaDeCaso = (db: DemoDB, caso: Caso | undefined) => (caso ? db.cotizaciones.find((x) => x.id === caso.cotizacion_id)?.cuenta_final_id ?? null : null)

/**
 * Lo que pertenece a un cliente: para un distribuidor, lo que Innmetec le cotiza y factura;
 * para un cliente final, lo que sus distribuidores cotizaron para él (sin cartera ni relación directa).
 */
function ambitoCliente(db: DemoDB, c: Cliente) {
  if (esDistribuidor(c)) {
    return {
      cots: db.cotizaciones.filter((x) => x.cliente_id === c.id),
      casos: db.casos.filter((k) => k.cliente_id === c.id),
      facs: db.facturas.filter((x) => x.cliente_id === c.id),
      quejas: db.quejas.filter((x) => x.cliente_id === c.id),
      inters: db.interacciones.filter((i) => i.cliente_id === c.id),
    }
  }
  const cots = db.cotizaciones.filter((x) => x.cuenta_final_id === c.id)
  const ids = new Set(cots.map((x) => x.id))
  const casos = db.casos.filter((k) => ids.has(k.cotizacion_id))
  const casoIds = new Set(casos.map((k) => k.id))
  return { cots, casos, facs: [] as Factura[], quejas: db.quejas.filter((x) => !!x.caso_id && casoIds.has(x.caso_id)), inters: [] as Interaccion[] }
}

const trmHoy = (db: DemoDB) => trmDe(db.trm, hoyISO())
const tasaHoy = (db: DemoDB, m: Moneda) => tasaDe(db, m, hoyISO())
/** Equivalente en USD de un valor de exportación (los totales que mezclan USD y EUR se consolidan en dólares) */
const usdEq = (db: DemoDB, moneda: Moneda, valorMoneda: number, valorCop: number, fecha: string) => (moneda === 'USD' ? valorMoneda : valorCop / trmDe(db.trm, fecha))
const sumar = <T,>(rows: T[], f: (x: T) => number) => rows.reduce((s, x) => s + f(x), 0)

// ── Vistas (DTOs) ───────────────────────────────────────────────────────────
export interface PacienteView { id: string; nombre: string; documento: string; sexo: 'F' | 'M'; edad: number; ciudad: string; pais: Pais; protegido: boolean }

function pacienteView(p: Paciente | undefined, usuario: Usuario | null): PacienteView {
  const ve = !!usuario && ROLES_VEN_PACIENTES.includes(usuario.rol)
  if (!p) return { id: '', nombre: '—', documento: '—', sexo: 'F', edad: 0, ciudad: '—', pais: 'CO', protegido: !ve }
  return {
    id: p.id,
    nombre: ve ? p.nombre : enmascararNombre(p.nombre),
    documento: ve ? p.documento : `•••• ${p.documento.slice(-3)}`,
    sexo: p.sexo,
    edad: calcularEdad(p.fecha_nacimiento),
    ciudad: p.ciudad,
    pais: p.pais ?? 'CO',
    protegido: !ve,
  }
}

export interface CotizacionView extends Cotizacion {
  cliente: { id: string; nombre: string; tipo: string; ciudad: string; pais: Pais; incoterm: string | null }
  cuenta_final: { id: string; nombre: string; tipo: string } | null
  paciente: PacienteView
  institucion: { id: string; nombre: string; ciudad: string }
  especialista: { id: string; nombre: string; especialidad: string }
  comercial: { id: string; nombre: string }
  producto: { id: string; codigo: string; nombre: string; linea: Linea }
  ciudad: string
  caso: { id: string; codigo: string; etapa: Etapa; entregado: boolean } | null
}

function cotizacionView(db: DemoDB, c: Cotizacion, u: Usuario | null): CotizacionView {
  const cli = db.clientes.find((x) => x.id === c.cliente_id)!
  const pac = db.pacientes.find((x) => x.id === c.paciente_id)
  const inst = db.instituciones.find((x) => x.id === c.institucion_id)!
  const esp = db.especialistas.find((x) => x.id === c.especialista_id)!
  const com = db.usuarios.find((x) => x.id === c.comercial_id)!
  const prod = db.productos.find((x) => x.id === c.items[0]?.producto_id)!
  const caso = c.caso_id ? db.casos.find((x) => x.id === c.caso_id) : undefined
  return {
    ...c,
    cliente: { id: cli.id, nombre: cli.nombre, tipo: cli.tipo, ciudad: cli.ciudad, pais: cli.pais, incoterm: cli.incoterm },
    cuenta_final: cuentaFinal(db, c.cuenta_final_id),
    paciente: pacienteView(pac, u),
    institucion: { id: inst.id, nombre: inst.nombre, ciudad: inst.ciudad },
    especialista: { id: esp.id, nombre: esp.nombre, especialidad: esp.especialidad },
    comercial: { id: com.id, nombre: com.nombre },
    producto: { id: prod.id, codigo: prod.codigo, nombre: prod.nombre, linea: prod.linea },
    ciudad: inst.ciudad,
    caso: caso ? { id: caso.id, codigo: caso.codigo, etapa: caso.etapa, entregado: esEntregado(caso) } : null,
  }
}

const esEntregado = (c: Caso) => c.registros.some((r) => r.etapa === 'ENTREGADO')

function casoAtrasado(c: Caso): boolean {
  if (!c.fecha_cirugia) return false
  const liberado = c.registros.some((r) => r.etapa === 'LIBERACION')
  return !liberado && diasEntre(hoyISO(), c.fecha_cirugia) <= 3
}

export interface CasoView {
  id: string
  codigo: string
  apertura: string
  fecha_cirugia: string | null
  etapa: Etapa
  entregado: boolean
  atrasado: boolean
  dias_en_etapa: number
  progreso: number
  ruta: Etapa[]
  paciente: PacienteView
  cliente: { id: string; nombre: string; pais: Pais; incoterm: string | null }
  cuenta_final: { id: string; nombre: string; tipo: string } | null
  institucion: { id: string; nombre: string; ciudad: string }
  especialista: { id: string; nombre: string }
  producto: { id: string; codigo: string; nombre: string; linea: Linea; material_id: string | null; gramos_estimados: number }
  responsable: { id: string; nombre: string }
  cotizacion: { id: string; numero: string; total: number; moneda: Moneda; total_moneda: number }
  estado_calidad: EstadoCalidad | null
  nota_calidad: string | null
  factura: { id: string; numero: string; saldo: number } | null
  quejas_abiertas: number
}

function saldoFactura(f: Factura) {
  return f.valor - f.recaudos.reduce((s, r) => s + r.valor, 0)
}

function saldoMoneda(f: Factura) {
  return f.valor_moneda - f.recaudos.reduce((s, r) => s + r.valor_moneda, 0)
}

function casoView(db: DemoDB, c: Caso, u: Usuario | null): CasoView {
  const cot = db.cotizaciones.find((x) => x.id === c.cotizacion_id)!
  const prod = db.productos.find((x) => x.id === c.producto_id)!
  const inst = db.instituciones.find((x) => x.id === cot.institucion_id)!
  const esp = db.especialistas.find((x) => x.id === cot.especialista_id)!
  const cli = db.clientes.find((x) => x.id === c.cliente_id)!
  const resp = db.usuarios.find((x) => x.id === c.responsable_id)!
  const fac = c.factura_id ? db.facturas.find((x) => x.id === c.factura_id) : undefined
  const ultimo = c.registros[c.registros.length - 1]
  const entregado = esEntregado(c)
  return {
    id: c.id,
    codigo: c.codigo,
    apertura: c.apertura,
    fecha_cirugia: c.fecha_cirugia,
    etapa: c.etapa,
    entregado,
    atrasado: !entregado && casoAtrasado(c),
    dias_en_etapa: diasEntre(ultimo ? ultimo.fin.slice(0, 10) : c.apertura),
    progreso: Math.round((c.registros.length / prod.ruta.length) * 100),
    ruta: prod.ruta,
    paciente: pacienteView(db.pacientes.find((p) => p.id === c.paciente_id), u),
    cliente: { id: cli.id, nombre: cli.nombre, pais: cli.pais, incoterm: cli.incoterm },
    cuenta_final: cuentaFinal(db, cot.cuenta_final_id),
    institucion: { id: inst.id, nombre: inst.nombre, ciudad: inst.ciudad },
    especialista: { id: esp.id, nombre: esp.nombre },
    producto: { id: prod.id, codigo: prod.codigo, nombre: prod.nombre, linea: prod.linea, material_id: prod.material_id, gramos_estimados: prod.gramos_estimados },
    responsable: { id: resp.id, nombre: resp.nombre },
    cotizacion: { id: cot.id, numero: cot.numero, total: cot.total, moneda: cot.moneda, total_moneda: cot.total_moneda },
    estado_calidad: c.estado_calidad,
    nota_calidad: c.nota_calidad,
    factura: fac ? { id: fac.id, numero: fac.numero, saldo: saldoFactura(fac) } : null,
    quejas_abiertas: db.quejas.filter((x) => x.caso_id === c.id && x.estado !== 'CERRADA').length,
  }
}

export interface RegistroView {
  etapa: Etapa
  inicio: string
  fin: string
  ejecuta: string
  verifica: string
  equipo: { id: string; codigo: string; nombre: string } | null
  condiciones: string
  consumos: { lote_id: string; lote: string; material: string; gramos: number; costo: number; certificado: string }[]
}

export interface CasoDetalle extends CasoView {
  registros: RegistroView[]
  costo_materiales: number
  margen_bruto: number
  siguiente: { etapa: Etapa; ejecuta: Usuario[]; verifica: Usuario[]; equipos: (Equipo & { apto: boolean; motivo: string | null })[]; lotes: (Lote & { material: string; bloqueado: boolean; motivo: string | null })[]; requiere_consumo: boolean } | null
  quejas: { id: string; codigo: string; estado: Queja['estado']; tipo: TipoQueja; severidad: SeveridadQueja; fecha: string }[]
}

function equipoApto(e: Equipo): { apto: boolean; motivo: string | null } {
  const hoy = hoyISO()
  if (e.proxima_calibracion < hoy) return { apto: false, motivo: `Calibración vencida desde ${e.proxima_calibracion}` }
  if (e.proximo_mantenimiento < hoy) return { apto: false, motivo: `Mantenimiento vencido desde ${e.proximo_mantenimiento}` }
  return { apto: true, motivo: null }
}

/** Equipos de fabricación compatibles con cada material (ruta de fabricación por producto) */
const EQUIPOS_POR_MATERIAL: Record<string, string[]> = {
  'mat-peek': ['eq-02', 'eq-03'],
  'mat-pmma': ['eq-06'],
  'mat-ti': ['eq-05'],
  'mat-resgq': ['eq-04'],
  'mat-resbm': ['eq-04'],
}

/** Materiales que procesa un equipo de fabricación (hoja de vida o ruta estándar) */
function materialesEquipo(e: Equipo): string[] {
  if (e.materiales) return e.materiales
  return Object.entries(EQUIPOS_POR_MATERIAL).filter(([, ids]) => ids.includes(e.id)).map(([m]) => m)
}

function equipoCompatible(e: Equipo, etapa: Etapa, materialId: string | null): boolean {
  if (!e.procesos.includes(etapa)) return false
  if (etapa === 'FABRICACION' && materialId) return materialesEquipo(e).includes(materialId)
  return true
}

const frecCalibracion = (e: Equipo) => e.frecuencia_calibracion_dias ?? (e.id === 'eq-07' ? 180 : 365)
const frecMantenimiento = (e: Equipo) => e.frecuencia_mantenimiento_dias ?? 180

/** Prefijo del código según el tipo de equipo */
const PREFIJO_EQUIPO: Record<string, string> = {
  'Impresora FFF': 'IMP', 'Impresora SLA': 'SLA', CNC: 'CNC', Moldeo: 'MOL', 'Esterilización': 'EST',
  'Metrología': 'MET', 'Software / estación': 'DIS', Otro: 'OTR',
}

function loteBloqueo(l: Lote): string | null {
  if (l.inspeccion !== 'APROBADA') return 'Sin inspección de recepción'
  if (l.vencimiento <= hoyISO()) return 'Lote vencido'
  if (l.gramos_disponibles <= 0) return 'Agotado'
  return null
}

function casoDetalle(db: DemoDB, c: Caso, u: Usuario | null): CasoDetalle {
  const base = casoView(db, c, u)
  const usuarios = idx(db.usuarios)
  const equipos = idx(db.equipos)
  const lotes = idx(db.lotes)
  const mats = idx(db.materiales)
  const registros: RegistroView[] = c.registros.map((r) => {
    const eq = r.equipo_id ? equipos.get(r.equipo_id) : undefined
    return {
      etapa: r.etapa,
      inicio: r.inicio,
      fin: r.fin,
      ejecuta: usuarios.get(r.ejecuta_id)?.nombre ?? '—',
      verifica: usuarios.get(r.verifica_id)?.nombre ?? '—',
      equipo: eq ? { id: eq.id, codigo: eq.codigo, nombre: eq.nombre } : null,
      condiciones: r.condiciones,
      consumos: r.consumos.map((k) => {
        const l = lotes.get(k.lote_id)!
        return { lote_id: l.id, lote: l.codigo, material: mats.get(l.material_id)?.nombre ?? '', gramos: k.gramos, costo: k.gramos * l.costo_g, certificado: l.certificado }
      }),
    }
  })
  const costo = registros.reduce((s, r) => s + r.consumos.reduce((a, k) => a + k.costo, 0), 0)
  const prod = db.productos.find((p) => p.id === c.producto_id)!
  let siguiente: CasoDetalle['siguiente'] = null
  if (!base.entregado) {
    const etapa = c.etapa
    const aut = AUTORIZADOS[etapa]
    siguiente = {
      etapa,
      ejecuta: db.usuarios.filter((x) => aut.ejecuta.includes(x.id)),
      verifica: db.usuarios.filter((x) => aut.verifica.includes(x.id)),
      equipos: db.equipos.filter((e) => equipoCompatible(e, etapa, prod.material_id)).map((e) => ({ ...e, ...equipoApto(e) })),
      lotes:
        etapa === 'FABRICACION' && prod.material_id
          ? db.lotes
              .filter((l) => l.material_id === prod.material_id && (l.gramos_disponibles > 0 || l.inspeccion !== 'APROBADA'))
              .sort((a, b) => a.vencimiento.localeCompare(b.vencimiento))
              .map((l) => ({ ...l, material: mats.get(l.material_id)?.nombre ?? '', bloqueado: !!loteBloqueo(l), motivo: loteBloqueo(l) }))
          : [],
      requiere_consumo: etapa === 'FABRICACION' && !!prod.material_id,
    }
  }
  const quejas = db.quejas.filter((x) => x.caso_id === c.id).map((x) => ({ id: x.id, codigo: x.codigo, estado: x.estado, tipo: x.tipo, severidad: x.severidad, fecha: x.fecha }))
  return { ...base, registros, costo_materiales: costo, margen_bruto: base.cotizacion.total - costo, siguiente, quejas }
}

// ── Inventario ──────────────────────────────────────────────────────────────
export type EstadoLote = 'VIGENTE' | 'POR_VENCER' | 'VENCIDO' | 'AGOTADO' | 'PENDIENTE'

function estadoLote(l: Lote): EstadoLote {
  if (l.inspeccion !== 'APROBADA') return 'PENDIENTE'
  if (l.gramos_disponibles <= 0) return 'AGOTADO'
  if (l.vencimiento <= hoyISO()) return 'VENCIDO'
  if (diasEntre(hoyISO(), l.vencimiento) <= 60) return 'POR_VENCER'
  return 'VIGENTE'
}

export interface MaterialView extends Material {
  stock_g: number
  stock_bloqueado_g: number
  lotes_activos: number
  costo_g_vigente: number
  valor_inventario: number
  consumo_90d: number
  cobertura_dias: number | null
  bajo_minimo: boolean
  proximo_vencimiento: string | null
}

function materialView(db: DemoDB, m: Material): MaterialView {
  const lotes = db.lotes.filter((l) => l.material_id === m.id)
  const usables = lotes.filter((l) => ['VIGENTE', 'POR_VENCER'].includes(estadoLote(l)))
  const stock = usables.reduce((s, l) => s + l.gramos_disponibles, 0)
  const bloqueado = lotes.filter((l) => ['VENCIDO', 'PENDIENTE'].includes(estadoLote(l))).reduce((s, l) => s + l.gramos_disponibles, 0)
  const desde = addDays(hoyISO(), -90)
  const consumo = -db.movimientos.filter((mv) => mv.material_id === m.id && mv.tipo === 'CONSUMO' && mv.fecha.slice(0, 10) >= desde).reduce((s, mv) => s + mv.gramos, 0)
  const diario = consumo / 90
  return {
    ...m,
    stock_g: stock,
    stock_bloqueado_g: bloqueado,
    lotes_activos: usables.length,
    costo_g_vigente: costoGramo(m, anioActual(), db.incremento_anual),
    valor_inventario: usables.reduce((s, l) => s + l.gramos_disponibles * l.costo_g, 0),
    consumo_90d: consumo,
    cobertura_dias: diario > 0 ? Math.round(stock / diario) : null,
    bajo_minimo: stock < m.stock_minimo_g,
    proximo_vencimiento: usables.map((l) => l.vencimiento).sort()[0] ?? null,
  }
}

// ── Equipos ─────────────────────────────────────────────────────────────────
export type EstadoEquipo = 'APTO' | 'POR_VENCER' | 'NO_APTO'
export interface EquipoView extends Equipo { estado: EstadoEquipo; motivo: string | null; usos_90d: number; dias_calibracion: number; dias_mantenimiento: number; materiales_compatibles: { id: string; nombre: string }[]; frec_calibracion: number; frec_mantenimiento: number }

function equipoView(db: DemoDB, e: Equipo): EquipoView {
  const hoy = hoyISO()
  const { apto, motivo } = equipoApto(e)
  const dc = diasEntre(hoy, e.proxima_calibracion)
  const dm = diasEntre(hoy, e.proximo_mantenimiento)
  const desde = addDays(hoy, -90)
  const usos = db.casos.reduce((s, c) => s + c.registros.filter((r) => r.equipo_id === e.id && r.fin.slice(0, 10) >= desde).length, 0)
  const mats = e.procesos.includes('FABRICACION') ? materialesEquipo(e).map((id) => ({ id, nombre: db.materiales.find((m) => m.id === id)?.nombre ?? id })) : []
  return { ...e, estado: !apto ? 'NO_APTO' : dc <= 30 || dm <= 30 ? 'POR_VENCER' : 'APTO', motivo: motivo ?? (dc <= 30 ? `Calibración vence en ${dc} días` : dm <= 30 ? `Mantenimiento vence en ${dm} días` : null), usos_90d: usos, dias_calibracion: dc, dias_mantenimiento: dm, materiales_compatibles: mats, frec_calibracion: frecCalibracion(e), frec_mantenimiento: frecMantenimiento(e) }
}

// ── Cartera ─────────────────────────────────────────────────────────────────
export type EstadoFactura = 'PAGADA' | 'AL_DIA' | 'VENCIDA'
export interface FacturaView extends Factura {
  saldo: number
  recaudado: number
  saldo_moneda: number
  recaudado_moneda: number
  estado: EstadoFactura
  dias_vencida: number
  caso: { id: string; codigo: string; producto: string }
  cliente: { id: string; nombre: string; tipo: string; pais: Pais }
  cuenta_final: { id: string; nombre: string; tipo: string } | null
}

function facturaView(db: DemoDB, f: Factura): FacturaView {
  const saldo = saldoFactura(f)
  const saldoM = saldoMoneda(f)
  const caso = db.casos.find((c) => c.id === f.caso_id)!
  const prod = db.productos.find((p) => p.id === caso.producto_id)!
  const cli = db.clientes.find((c) => c.id === f.cliente_id)!
  const dv = diasEntre(f.vence)
  return {
    ...f,
    saldo,
    recaudado: f.valor - saldo,
    saldo_moneda: saldoM,
    recaudado_moneda: f.valor_moneda - saldoM,
    estado: saldoM <= 0 ? 'PAGADA' : dv > 0 ? 'VENCIDA' : 'AL_DIA',
    dias_vencida: saldoM > 0 && dv > 0 ? dv : 0,
    caso: { id: caso.id, codigo: caso.codigo, producto: prod.nombre },
    cliente: { id: cli.id, nombre: cli.nombre, tipo: cli.tipo, pais: cli.pais },
    cuenta_final: cuentaFinal(db, cuentaDeCaso(db, caso)),
  }
}

const fmtMon = (v: number, m: Moneda) => `${m === 'USD' ? 'US$ ' : m === 'EUR' ? '€ ' : '$'}${Math.round(v).toLocaleString('es-CO')}`

// ── Quejas y reclamos ───────────────────────────────────────────────────────
export type SlaQueja = 'EN_TIEMPO' | 'POR_VENCER' | 'VENCIDA' | 'CUMPLIDA' | 'INCUMPLIDA'

export interface QuejaView extends Queja {
  cliente: { id: string; nombre: string; pais: Pais }
  cuenta_final: { id: string; nombre: string; tipo: string } | null
  caso: { id: string; codigo: string; producto: string } | null
  responsable: string
  /** Días abierta (o días que tardó en cerrarse) */
  dias: number
  limite: string
  sla: SlaQueja
  acuse_vencido: boolean
  reporte_pendiente: boolean
}

const quejaAbierta = (q: Queja) => q.estado !== 'CERRADA'

function quejaView(db: DemoDB, q: Queja): QuejaView {
  const hoy = hoyISO()
  const cli = db.clientes.find((c) => c.id === q.cliente_id)!
  const caso = q.caso_id ? db.casos.find((k) => k.id === q.caso_id) : undefined
  const limite = addDays(q.fecha, SEVERIDAD_QUEJA[q.severidad].plazo)
  const cerrada = q.estado === 'CERRADA'
  const sla: SlaQueja = cerrada
    ? q.cierre_fecha! <= limite ? 'CUMPLIDA' : 'INCUMPLIDA'
    : hoy > limite ? 'VENCIDA' : diasEntre(hoy, limite) <= 5 ? 'POR_VENCER' : 'EN_TIEMPO'
  return {
    ...q,
    cliente: { id: cli.id, nombre: cli.nombre, pais: cli.pais },
    cuenta_final: cuentaFinal(db, cuentaDeCaso(db, caso)),
    caso: caso ? { id: caso.id, codigo: caso.codigo, producto: db.productos.find((p) => p.id === caso.producto_id)?.nombre ?? '' } : null,
    responsable: db.usuarios.find((u) => u.id === q.responsable_id)?.nombre ?? '—',
    dias: diasEntre(q.fecha, cerrada ? q.cierre_fecha! : hoy),
    limite,
    sla,
    acuse_vencido: !q.acuse_fecha && diasEntre(q.fecha) > PLAZO_ACUSE_QUEJA,
    reporte_pendiente: q.evento_adverso && !q.reporte_autoridad,
  }
}

/** Urgencia para ordenar: vencidas y críticas primero */
function urgenciaQueja(v: QuejaView): number {
  if (v.estado === 'CERRADA') return 9
  return (v.reporte_pendiente ? 0 : 3) + (v.sla === 'VENCIDA' ? 0 : v.sla === 'POR_VENCER' ? 1 : 2) + (v.severidad === 'CRITICA' ? 0 : 1) + (v.acuse_vencido ? 0 : 1) - 3
}

export interface QuejaDetalle extends QuejaView {
  seguimientos_view: (Queja['seguimientos'][number] & { usuario: string })[]
  lotes: { id: string; codigo: string; material: string; otros_casos: number }[]
  puede_gestionar: boolean
}

function quejaDetalle(db: DemoDB, q: Queja, u: Usuario | null): QuejaDetalle {
  const base = quejaView(db, q)
  const usuarios = idx(db.usuarios)
  const caso = q.caso_id ? db.casos.find((k) => k.id === q.caso_id) : undefined
  const loteIds = Array.from(new Set(caso?.registros.flatMap((r) => r.consumos.map((k) => k.lote_id)) ?? []))
  const lotes = loteIds.map((lid) => {
    const l = db.lotes.find((x) => x.id === lid)!
    const otros = db.casos.filter((k) => k.id !== caso?.id && k.registros.some((r) => r.consumos.some((c) => c.lote_id === lid))).length
    return { id: l.id, codigo: l.codigo, material: db.materiales.find((m) => m.id === l.material_id)?.nombre ?? '', otros_casos: otros }
  })
  return {
    ...base,
    seguimientos_view: [...q.seguimientos].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((s) => ({ ...s, usuario: usuarios.get(s.usuario_id)?.nombre ?? '—' })),
    lotes,
    puede_gestionar: !!u && (u.rol === 'CALIDAD' || u.rol === 'GERENCIA' || u.id === q.responsable_id),
  }
}

const RESPONSABLE_QUEJA: Record<TipoQueja, (pais: Pais) => string> = {
  PRODUCTO: () => 'u-cal',
  DOCUMENTAL: () => 'u-cal',
  ENTREGA: (p) => (p === 'CO' ? 'u-pro1' : 'u-int'),
  SERVICIO: () => 'u-dis1',
  FACTURACION: () => 'u-car',
}

// ── Cliente 360 ─────────────────────────────────────────────────────────────
export interface FactorSalud { texto: string; tono: 'bueno' | 'malo' | 'neutro' }

export interface ClienteMetricas {
  ventas_12m: number
  ventas_12m_cop: number
  crecimiento: number | null
  cotizaciones_12m: number
  aprobadas_12m: number
  tasa_aprobacion: number
  ticket_promedio: number
  ventas_anio: number
  meta_avance: number | null
  avance_esperado: number
  saldo: number
  vencido: number
  saldo_cop: number
  uso_cupo: number
  dias_pago: number | null
  casos_curso: number
  casos_atrasados: number
  ultima_cotizacion: string | null
  dias_sin_cotizar: number | null
  ultima_interaccion: string | null
  dias_sin_contacto: number | null
  proxima_accion: { texto: string; fecha: string | null } | null
  quejas_abiertas: number
  quejas_12m: number
  serie: { mes: string; aprobado: number }[]
  salud: { score: number; estado: EstadoSalud; factores: FactorSalud[] } | null
  /** Margen de los casos aprobados en 12 meses, en los dos niveles */
  margen: Margen
}

export type ClienteView = Cliente & {
  ejecutivo: string
  metricas: ClienteMetricas
  /** Cliente final: distribuidores por los que compra (mayor valor primero) */
  distribuidores: { id: string; nombre: string; part: number }[]
  /** Distribuidor: número de clientes finales con cotizaciones en 12 meses */
  n_cuentas: number
}

function clienteMetricas(db: DemoDB, c: Cliente): ClienteMetricas {
  const hoy = hoyISO()
  const d365 = addDays(hoy, -365)
  const d180 = addDays(hoy, -180)
  const d360 = addDays(hoy, -360)
  const anioIni = `${anioActual()}-01-01`
  const amb = ambitoCliente(db, c)
  const cots = amb.cots
  const aprob = cots.filter((x) => x.estado === 'APROBADA')
  const aprob12 = aprob.filter((x) => x.fecha >= d365)
  const cots12 = cots.filter((x) => x.fecha >= d365)
  const decididas12 = cots12.filter((x) => x.estado !== 'COTIZADA').length
  const v6 = sumar(aprob.filter((x) => x.fecha >= d180), (x) => x.total_moneda)
  const v6p = sumar(aprob.filter((x) => x.fecha >= d360 && x.fecha < d180), (x) => x.total_moneda)
  const ventas12 = sumar(aprob12, (x) => x.total_moneda)
  const ventasAnio = sumar(aprob.filter((x) => x.fecha >= anioIni), (x) => x.total_moneda)
  const facs = amb.facs
  const saldo = sumar(facs, saldoMoneda)
  const vencido = sumar(facs.filter((f) => saldoMoneda(f) > 0 && f.vence < hoy), saldoMoneda)
  const vencido30 = sumar(facs.filter((f) => saldoMoneda(f) > 0 && diasEntre(f.vence) > 30), saldoMoneda)
  const pagadas = facs.filter((f) => f.fecha >= d365 && saldoMoneda(f) <= 0 && f.recaudos.length)
  const diasPago = pagadas.length ? Math.round(sumar(pagadas, (f) => diasEntre(f.fecha, f.recaudos[f.recaudos.length - 1]!.fecha)) / pagadas.length) : null
  const abiertos = amb.casos.filter((k) => !esEntregado(k))
  const ultimaCot = cots.map((x) => x.fecha).sort().pop() ?? null
  const inters = [...amb.inters].sort((a, b) => b.fecha.localeCompare(a.fecha))
  const ultimaInt = inters[0]?.fecha.slice(0, 10) ?? null
  const conProxima = inters.find((i) => i.proxima_accion)
  const quejasAbiertas = amb.quejas.filter(quejaAbierta)
  const serie: { mes: string; aprobado: number }[] = []
  for (let i = 11; i >= 0; i--) {
    const m = format(subMonths(new Date(), i), 'yyyy-MM')
    serie.push({ mes: m, aprobado: sumar(aprob.filter((x) => x.fecha.startsWith(m)), (x) => x.total_moneda) })
  }
  // Avance esperado de la meta: proporcional al tiempo transcurrido del año (o desde que inició la relación, si es nuevo)
  const inicioMeta = c.creado_en > anioIni ? c.creado_en : anioIni
  const finAnio = `${anioActual()}-12-31`
  const avanceEsperado = Math.round(((diasEntre(inicioMeta) + 1) / (diasEntre(inicioMeta, finAnio) + 1)) * 100)
  const metaAvance = c.meta_anual ? Math.round((ventasAnio / c.meta_anual) * 100) : null
  // Solo se compara con base suficiente (3+ casos aprobados por semestre); con pocos casos la variación no es representativa
  const n6 = aprob.filter((x) => x.fecha >= d180).length
  const n6p = aprob.filter((x) => x.fecha >= d360 && x.fecha < d180).length
  const crecimiento = n6 >= 3 && n6p >= 3 ? variacion(v6, v6p) : null
  const diasSinCot = ultimaCot ? diasEntre(ultimaCot) : null
  const diasSinCont = ultimaInt ? diasEntre(ultimaInt) : null

  let salud: ClienteMetricas['salud'] = null
  // La salud comercial se mide sobre los distribuidores (clientes directos de Innmetec)
  if (esDistribuidor(c)) {
    let score = 100
    const f: FactorSalud[] = []
    if (diasSinCot === null || diasSinCot > 45) { score -= 25; f.push({ texto: diasSinCot === null ? 'Aún no ha cotizado' : `Sin cotizaciones hace ${diasSinCot} días`, tono: 'malo' }) }
    else if (diasSinCot > 25) { score -= 10; f.push({ texto: `Última cotización hace ${diasSinCot} días`, tono: 'neutro' }) }
    if (crecimiento !== null && crecimiento < -30) { score -= 20; f.push({ texto: `Ventas ${crecimiento}% frente al semestre anterior`, tono: 'malo' }) }
    else if (crecimiento !== null && crecimiento < 0) { score -= 8; f.push({ texto: `Ventas ${crecimiento}% frente al semestre anterior`, tono: 'neutro' }) }
    else if (crecimiento === null && v6 > 0 && c.creado_en > d365) f.push({ texto: 'Cliente nuevo: primer año de compras', tono: 'bueno' })
    else if (crecimiento !== null && crecimiento >= 10) f.push({ texto: `Ventas +${crecimiento}% frente al semestre anterior`, tono: 'bueno' })
    const pctVencido = saldo > 0 ? vencido30 / saldo : 0
    if (pctVencido > 0.35) { score -= 25; f.push({ texto: `${Math.round(pctVencido * 100)}% de su cartera con más de 30 días de mora`, tono: 'malo' }) }
    else if (pctVencido > 0.1) { score -= 10; f.push({ texto: `${Math.round(pctVencido * 100)}% de su cartera con más de 30 días de mora`, tono: 'neutro' }) }
    else if (vencido > 0) f.push({ texto: 'Mora menor a 30 días', tono: 'neutro' })
    else if (saldo > 0) f.push({ texto: 'Cartera al día', tono: 'bueno' })
    if (diasSinCont === null || diasSinCont > 30) { score -= 15; f.push({ texto: diasSinCont === null ? 'Sin interacciones registradas' : `Sin contacto hace ${diasSinCont} días`, tono: 'malo' }) }
    if (c.cupo && saldo > c.cupo) { score -= 15; f.push({ texto: 'Saldo por encima del cupo de crédito', tono: 'malo' }) }
    if (metaAvance !== null && metaAvance < avanceEsperado * 0.75) { score -= 10; f.push({ texto: `Meta ${anioActual()} al ${metaAvance}% (esperado ${avanceEsperado}%)`, tono: 'malo' }) }
    else if (metaAvance !== null && metaAvance >= avanceEsperado) f.push({ texto: `Meta ${anioActual()} al ${metaAvance}%, por encima de lo esperado`, tono: 'bueno' })
    if (quejasAbiertas.length) {
      const graves = quejasAbiertas.filter((x) => x.severidad !== 'MENOR').length
      const vencidas = quejasAbiertas.filter((x) => quejaView(db, x).sla === 'VENCIDA').length
      score -= Math.min(25, graves * 10 + (quejasAbiertas.length - graves) * 3 + vencidas * 5)
      f.push({ texto: `${quejasAbiertas.length} queja(s) abierta(s)${vencidas ? `, ${vencidas} fuera de plazo` : ''}`, tono: graves || vencidas ? 'malo' : 'neutro' })
    } else if (amb.quejas.some((x) => x.fecha >= d365)) f.push({ texto: 'Sin quejas abiertas', tono: 'bueno' })
    if (c.pais !== 'CO') {
      const porVencer = db.registros_sanitarios.filter((r) => r.pais === c.pais && estadoRegistro(r, hoy) === 'POR_VENCER')
      if (porVencer.length) { score -= 5; f.push({ texto: `Registro ${PAISES[c.pais].autoridad} de ${porVencer.map((r) => LINEA[r.linea].label.toLowerCase()).join(', ')} por vencer`, tono: 'neutro' }) }
    }
    score = Math.max(0, Math.min(100, score))
    salud = { score, estado: score >= 75 ? 'SALUDABLE' : score >= 50 ? 'ATENCION' : 'EN_RIESGO', factores: f.sort((a, b) => ({ malo: 0, neutro: 1, bueno: 2 })[a.tono] - ({ malo: 0, neutro: 1, bueno: 2 })[b.tono]) }
  }

  return {
    ventas_12m: ventas12,
    ventas_12m_cop: sumar(aprob12, (x) => x.total),
    crecimiento,
    cotizaciones_12m: cots12.length,
    aprobadas_12m: aprob12.length,
    tasa_aprobacion: decididas12 ? Math.round((aprob12.length / decididas12) * 100) : 0,
    ticket_promedio: aprob12.length ? Math.round(ventas12 / aprob12.length) : 0,
    ventas_anio: ventasAnio,
    meta_avance: metaAvance,
    avance_esperado: avanceEsperado,
    saldo,
    vencido,
    saldo_cop: sumar(facs, saldoFactura),
    uso_cupo: c.cupo ? Math.round((saldo / c.cupo) * 100) : 0,
    dias_pago: diasPago,
    casos_curso: abiertos.length,
    casos_atrasados: abiertos.filter(casoAtrasado).length,
    ultima_cotizacion: ultimaCot,
    dias_sin_cotizar: diasSinCot,
    ultima_interaccion: ultimaInt,
    dias_sin_contacto: diasSinCont,
    proxima_accion: conProxima?.proxima_accion ? { texto: conProxima.proxima_accion, fecha: conProxima.proxima_fecha } : null,
    quejas_abiertas: quejasAbiertas.length,
    quejas_12m: amb.quejas.filter((x) => x.fecha >= d365).length,
    serie,
    salud,
    margen: margenDe(db, aprob12),
  }
}

/** Clientes finales de un distribuidor: sell-out de los últimos 12 meses por cliente final */
function cuentasDeDistribuidor(db: DemoDB, d: Cliente) {
  const hoy = hoyISO()
  const d365 = addDays(hoy, -365)
  const d180 = addDays(hoy, -180)
  const instIdx = new Map(db.instituciones.map((i) => [i.id, i]))
  const acc: Record<string, { cots: Cotizacion[] }> = {}
  for (const x of db.cotizaciones) {
    if (x.cliente_id !== d.id || !x.cuenta_final_id || x.fecha < d365) continue
    ;(acc[x.cuenta_final_id] ??= { cots: [] }).cots.push(x)
  }
  const filas = Object.entries(acc).map(([id, { cots }]) => {
    const c = db.clientes.find((x) => x.id === id)!
    const aprob = cots.filter((x) => x.estado === 'APROBADA')
    const decididas = cots.filter((x) => x.estado !== 'COTIZADA').length
    const v6 = sumar(aprob.filter((x) => x.fecha >= d180), (x) => x.total_moneda)
    const v6p = sumar(aprob.filter((x) => x.fecha < d180), (x) => x.total_moneda)
    const n6 = aprob.filter((x) => x.fecha >= d180).length
    const n6p = aprob.length - n6
    const ciudades: Record<string, number> = {}
    for (const x of cots) { const ci = instIdx.get(x.institucion_id)?.ciudad; if (ci) ciudades[ci] = (ciudades[ci] ?? 0) + 1 }
    const ultima = cots.map((x) => x.fecha).sort().pop() ?? null
    return {
      id, nombre: c.nombre, tipo: c.tipo,
      ventas: sumar(aprob, (x) => x.total_moneda),
      cotizaciones: cots.length,
      aprobadas: aprob.length,
      pendientes: cots.filter((x) => x.estado === 'COTIZADA').length,
      tasa_aprobacion: decididas ? Math.round((aprob.length / decididas) * 100) : 0,
      crecimiento: n6 >= 3 && n6p >= 3 ? variacion(v6, v6p) : null,
      ciudades: Object.entries(ciudades).sort((a, b) => b[1] - a[1]).map(([ci]) => ci),
      ultima_cotizacion: ultima,
      dias_sin_cotizar: ultima ? diasEntre(ultima) : null,
      margen: margenDe(db, aprob),
      part: 0,
    }
  })
  const tot = sumar(filas, (x) => x.ventas) || 1
  for (const x of filas) x.part = Math.round((x.ventas / tot) * 1000) / 10
  return filas.sort((a, b) => b.ventas - a.ventas || b.cotizaciones - a.cotizaciones)
}

function clienteView(db: DemoDB, c: Cliente): ClienteView {
  const d365 = addDays(hoyISO(), -365)
  let distribuidores: ClienteView['distribuidores'] = []
  let nCuentas = 0
  if (esDistribuidor(c)) {
    nCuentas = new Set(db.cotizaciones.filter((x) => x.cliente_id === c.id && x.fecha >= d365 && x.cuenta_final_id).map((x) => x.cuenta_final_id)).size
  } else {
    const acc: Record<string, number> = {}
    for (const x of db.cotizaciones) if (x.cuenta_final_id === c.id && x.fecha >= d365) acc[x.cliente_id] = (acc[x.cliente_id] ?? 0) + x.total
    const tot = Object.values(acc).reduce((s, v) => s + v, 0) || 1
    distribuidores = Object.entries(acc)
      .sort((a, b) => b[1] - a[1])
      .map(([id, v]) => ({ id, nombre: db.clientes.find((x) => x.id === id)?.nombre ?? '', part: Math.round((v / tot) * 100) }))
    if (!distribuidores.length && c.distribuidor_id) distribuidores = [{ id: c.distribuidor_id, nombre: db.clientes.find((x) => x.id === c.distribuidor_id)?.nombre ?? '', part: 100 }]
  }
  return { ...c, ejecutivo: db.usuarios.find((u) => u.id === c.ejecutivo_id)?.nombre ?? '—', metricas: clienteMetricas(db, c), distribuidores, n_cuentas: nCuentas }
}

export interface RegistroSanitarioView { linea: Linea; estado: EstadoRegistro; numero: string | null; vence: string | null; otorgado: string | null; autoridad: string; dias_para_vencer: number | null }

function registrosPais(db: DemoDB, pais: Pais): RegistroSanitarioView[] {
  const hoy = hoyISO()
  return (Object.keys(LINEA) as Linea[]).map((linea) => {
    const r = db.registros_sanitarios.find((x) => x.pais === pais && x.linea === linea)
    return {
      linea,
      estado: estadoRegistro(r, hoy),
      numero: r?.numero ?? null,
      vence: r?.vence ?? null,
      otorgado: r?.otorgado ?? null,
      autoridad: PAISES[pais].autoridad,
      dias_para_vencer: r?.vence && !r.tramite ? diasEntre(hoy, r.vence) : null,
    }
  })
}

export interface EventoTimeline { fecha: string; tipo: 'COTIZACION' | 'APROBACION' | 'ENTREGA' | 'DESPACHO' | 'FACTURA' | 'RECAUDO' | 'INTERACCION' | 'QUEJA'; titulo: string; detalle: string; href: string | null }

// ── Alertas ─────────────────────────────────────────────────────────────────
export interface Alerta { id: string; tipo: 'OPERATIVA' | 'FINANCIERA' | 'INTEGRACION' | 'COMERCIAL' | 'REGULATORIA' | 'CALIDAD'; severidad: 'ALTA' | 'MEDIA' | 'BAJA'; titulo: string; detalle: string; href: string }

function alertas(db: DemoDB): Alerta[] {
  const out: Alerta[] = []
  const hoy = hoyISO()
  for (const l of db.lotes) {
    const est = estadoLote(l)
    const mat = db.materiales.find((m) => m.id === l.material_id)!
    if (est === 'POR_VENCER') out.push({ id: `al-lv-${l.id}`, tipo: 'OPERATIVA', severidad: 'MEDIA', titulo: `Lote ${l.codigo} por vencer`, detalle: `${mat.nombre} · ${l.gramos_disponibles.toLocaleString('es-CO')} g · vence ${l.vencimiento}`, href: `/inventario?lote=${l.id}` })
    if (est === 'VENCIDO') out.push({ id: `al-lx-${l.id}`, tipo: 'OPERATIVA', severidad: 'ALTA', titulo: `Lote ${l.codigo} vencido con existencias`, detalle: `${mat.nombre} · ${l.gramos_disponibles.toLocaleString('es-CO')} g bloqueados`, href: `/inventario?lote=${l.id}` })
    if (est === 'PENDIENTE') out.push({ id: `al-li-${l.id}`, tipo: 'OPERATIVA', severidad: 'MEDIA', titulo: `Lote ${l.codigo} sin inspección de recepción`, detalle: `${mat.nombre} · ${l.gramos_disponibles.toLocaleString('es-CO')} g bloqueados hasta inspeccionar`, href: `/inventario?lote=${l.id}` })
  }
  for (const m of db.materiales) {
    const v = materialView(db, m)
    if (v.bajo_minimo) out.push({ id: `al-sm-${m.id}`, tipo: 'OPERATIVA', severidad: 'ALTA', titulo: `${m.nombre} bajo el mínimo`, detalle: `${v.stock_g.toLocaleString('es-CO')} g disponibles · mínimo ${m.stock_minimo_g.toLocaleString('es-CO')} g`, href: '/inventario' })
  }
  for (const e of db.equipos) {
    const v = equipoView(db, e)
    if (v.estado !== 'APTO') out.push({ id: `al-eq-${e.id}`, tipo: 'OPERATIVA', severidad: v.estado === 'NO_APTO' ? 'ALTA' : 'BAJA', titulo: `${e.nombre}`, detalle: v.motivo ?? '', href: `/equipos?equipo=${e.id}` })
  }
  for (const c of db.casos) {
    if (!esEntregado(c) && casoAtrasado(c)) out.push({ id: `al-ca-${c.id}`, tipo: 'OPERATIVA', severidad: 'ALTA', titulo: `Caso ${c.codigo} atrasado`, detalle: `Cirugía ${c.fecha_cirugia} · etapa ${ETAPA[c.etapa].label.toLowerCase()}`, href: `/casos?caso=${c.id}` })
    if (esEntregado(c) && !c.factura_id) out.push({ id: `al-sf-${c.id}`, tipo: 'INTEGRACION', severidad: 'MEDIA', titulo: `Caso ${c.codigo} entregado sin facturar`, detalle: 'No hay factura de Siigo con este código de caso', href: `/cartera` })
  }
  for (const f of db.facturas) {
    const v = facturaView(db, f)
    if (v.estado === 'VENCIDA' && v.dias_vencida > 30) out.push({ id: `al-fv-${f.id}`, tipo: 'FINANCIERA', severidad: v.dias_vencida > 90 ? 'ALTA' : 'MEDIA', titulo: `Factura ${f.numero} vencida hace ${v.dias_vencida} días`, detalle: `${v.cliente.nombre} · saldo ${fmtMon(v.saldo_moneda, f.moneda)}`, href: `/cartera?factura=${f.id}` })
  }
  for (const c of db.clientes) {
    if (!esDistribuidor(c)) continue
    if (c.cupo) {
      const saldo = sumar(db.facturas.filter((f) => f.cliente_id === c.id), saldoMoneda)
      if (saldo > c.cupo) out.push({ id: `al-cu-${c.id}`, tipo: 'FINANCIERA', severidad: 'ALTA', titulo: `${c.nombre} sobre su cupo`, detalle: `Saldo ${fmtMon(saldo, c.moneda)} · cupo ${fmtMon(c.cupo, c.moneda)}`, href: `/clientes/${c.id}` })
    }
    if (c.tipo === 'PARTICULAR') continue
    if (c.contrato_vence) {
      const dias = diasEntre(hoy, c.contrato_vence)
      if (dias <= 60) out.push({ id: `al-ct-${c.id}`, tipo: 'COMERCIAL', severidad: dias <= 0 ? 'ALTA' : 'MEDIA', titulo: `Contrato o convenio de ${c.nombre} ${dias <= 0 ? 'vencido' : `vence en ${dias} días`}`, detalle: `${c.territorio} · renovar condiciones y exclusividad`, href: `/clientes/${c.id}` })
    }
    const ultima = db.interacciones.filter((i) => i.cliente_id === c.id).map((i) => i.fecha.slice(0, 10)).sort().pop()
    const sinContacto = ultima ? diasEntre(ultima) : 999
    if (sinContacto > 30) out.push({ id: `al-sc-${c.id}`, tipo: 'COMERCIAL', severidad: sinContacto > 45 ? 'ALTA' : 'MEDIA', titulo: `${c.nombre} sin seguimiento hace ${sinContacto} días`, detalle: 'Registrar visita, llamada o reunión con el cliente', href: `/clientes/${c.id}` })
  }
  for (const r of db.registros_sanitarios) {
    const est = estadoRegistro(r, hoy)
    // El registro se gestiona desde el 360 del cliente de ese país
    const dist = db.clientes.find((x) => x.pais === r.pais && esDistribuidor(x))
    if (est === 'POR_VENCER' || est === 'VENCIDO') out.push({ id: `al-rs-${r.id}`, tipo: 'REGULATORIA', severidad: est === 'VENCIDO' ? 'ALTA' : 'MEDIA', titulo: `Registro ${r.autoridad} de ${LINEA[r.linea].label.toLowerCase()} ${est === 'VENCIDO' ? 'vencido' : `vence en ${diasEntre(hoy, r.vence!)} días`}`, detalle: `${PAISES[r.pais].nombre} · ${r.numero ?? ''} · sin registro vigente no se puede cotizar ni despachar`, href: dist ? `/clientes/${dist.id}` : '/clientes' })
  }
  for (const x of db.quejas) {
    if (x.estado === 'CERRADA') continue
    const v = quejaView(db, x)
    const href = `/quejas?queja=${x.id}`
    if (v.reporte_pendiente) out.push({ id: `al-qr-${x.id}`, tipo: 'REGULATORIA', severidad: 'ALTA', titulo: `${x.codigo}: posible evento adverso sin reportar a ${PAISES[v.cliente.pais].autoridad}`, detalle: `${v.cliente.nombre} · tecnovigilancia: reportar dentro de las 72 h`, href })
    if (v.sla === 'VENCIDA') out.push({ id: `al-qv-${x.id}`, tipo: 'CALIDAD', severidad: 'ALTA', titulo: `Queja ${x.codigo} fuera de plazo (${v.dias} días)`, detalle: `${v.cliente.nombre} · ${TIPO_QUEJA[x.tipo].label.toLowerCase()} · responsable ${v.responsable}`, href })
    else if (v.acuse_vencido) out.push({ id: `al-qa-${x.id}`, tipo: 'CALIDAD', severidad: 'MEDIA', titulo: `Queja ${x.codigo} sin acuse de recibo hace ${v.dias} días`, detalle: `${v.cliente.nombre} · el acuse debe enviarse en ${PLAZO_ACUSE_QUEJA} días`, href })
    else if (x.severidad === 'CRITICA') out.push({ id: `al-qc-${x.id}`, tipo: 'CALIDAD', severidad: 'MEDIA', titulo: `Queja crítica ${x.codigo} abierta`, detalle: `${v.cliente.nombre} · plazo hasta ${v.limite}`, href })
  }
  const orden = { ALTA: 0, MEDIA: 1, BAJA: 2 }
  return out.sort((a, b) => orden[a.severidad] - orden[b.severidad])
}

// ── Router ──────────────────────────────────────────────────────────────────
export async function handle(method: string, rawPath: string, body: Body | undefined): Promise<ApiResponse<unknown>> {
  const [path = '', qs = ''] = rawPath.split('?')
  const q = new URLSearchParams(qs)
  const seg = path.split('/').filter(Boolean)
  const db = getDB()
  const u = getSessionUser()
  const hoy = hoyISO()

  // ── Sesión ──
  if (seg[0] === 'usuarios' && method === 'GET') return ok(db.usuarios)

  // ── Demo ──
  if (seg[0] === 'demo' && seg[1] === 'reset' && method === 'POST') {
    resetDB()
    return ok({ reset: true })
  }
  if (seg[0] === 'config') {
    if (method === 'GET') return ok({ incremento_anual: db.incremento_anual, recargo_exportacion: db.recargo_exportacion, trm_actual: trmHoy(db), trm_referencia: trmReferencia(anioActual()), eur_actual: tasaHoy(db, 'EUR'), eur_referencia: eurReferencia(anioActual()), generado_en: db.generado_en, anio_actual: anioActual() })
    if (method === 'PATCH') {
      if (body && 'incremento_anual' in body) {
        const inc = Number(body.incremento_anual)
        if (!(inc >= 0 && inc <= 0.3)) return fail('VALIDACION', 'El incremento debe estar entre 0 % y 30 %')
        db.incremento_anual = inc
        audit(db, 'Configuración', 'UPDATE', `Incremento anual de listas de precios: ${(inc * 100).toFixed(1)} %`)
      }
      if (body && 'recargo_exportacion' in body) {
        const r = Number(body.recargo_exportacion)
        if (!(r >= 0 && r <= 0.5)) return fail('VALIDACION', 'El recargo de exportación debe estar entre 0 % y 50 %')
        db.recargo_exportacion = r
        audit(db, 'Configuración', 'UPDATE', `Recargo de la lista de exportación (USD): ${(r * 100).toFixed(1)} %`)
      }
      saveDB()
      return ok({ incremento_anual: db.incremento_anual, recargo_exportacion: db.recargo_exportacion })
    }
  }

  // ── Catálogos simples ──
  if (seg[0] === 'instituciones') return ok(db.instituciones.filter((i) => !q.get('pais') || i.pais === q.get('pais')))
  if (seg[0] === 'especialistas') return ok(db.especialistas.filter((e) => !q.get('pais') || e.pais === q.get('pais')))
  if (seg[0] === 'ciudades') return ok(Array.from(new Set(db.instituciones.filter((i) => enMercado(i.pais, q)).map((i) => i.ciudad))).sort())
  if (seg[0] === 'auditoria') {
    const usuarios = idx(db.usuarios)
    const modulo = q.get('modulo')
    const rows = db.auditoria.filter((a) => !modulo || a.modulo === modulo).map((a) => ({ ...a, usuario: usuarios.get(a.usuario_id)?.nombre ?? '—' }))
    const p = paginar(rows, q)
    return ok(p.data, p.meta)
  }

  // ── Pacientes ──
  if (seg[0] === 'pacientes') {
    if (method === 'GET') {
      const s = q.get('search') ?? ''
      const rows = (s ? db.pacientes.filter((p) => contiene(p.nombre, s) || p.documento.includes(s)) : db.pacientes).filter((p) => !q.get('pais') || p.pais === q.get('pais'))
      return ok([...rows].reverse().slice(0, s ? 30 : 2000).map((p) => pacienteView(p, u)))
    }
    if (method === 'POST') {
      const nombre = String(body?.nombre ?? '').trim()
      const documento = String(body?.documento ?? '').trim()
      if (!nombre || !documento) return fail('VALIDACION', 'Nombre y documento son obligatorios')
      if (db.pacientes.some((p) => p.documento === documento)) return fail('DUPLICADO', 'Ya existe un paciente con ese documento')
      const edad = Number(body?.edad ?? 40)
      const pais = (Object.keys(PAISES) as Pais[]).includes(body?.pais as Pais) ? (body!.pais as Pais) : 'CO'
      const p: Paciente = {
        id: `pa-n${Date.now()}`,
        nombre,
        documento,
        sexo: body?.sexo === 'M' ? 'M' : 'F',
        fecha_nacimiento: format(subMonths(new Date(), edad * 12 + 6), 'yyyy-MM-dd'),
        ciudad: String(body?.ciudad ?? ''),
        pais,
      }
      db.pacientes.push(p)
      audit(db, 'Pacientes', 'CREATE', `Paciente registrado (${PAISES[pais].docPaciente} ${documento})`)
      saveDB()
      return ok(pacienteView(p, u))
    }
  }

  // ── Productos y listas de precios (COP y exportación USD) ──
  if (seg[0] === 'productos') {
    const anioQ = parseInt(q.get('anio') ?? String(anioActual()), 10)
    const linea = q.get('linea')
    const s = q.get('search') ?? ''
    const desde12 = addDays(hoy, -365)
    const paisQ = q.get('pais') as Pais | null
    const rows = db.productos
      .filter((p) => (!linea || p.linea === linea) && (!s || contiene(p.nombre, s) || contiene(p.codigo, s)))
      .map((p) => {
        const mat = p.material_id ? db.materiales.find((m) => m.id === p.material_id) : undefined
        const costoMat = mat ? p.gramos_estimados * costoGramo(mat, anioQ, db.incremento_anual) : 0
        const precio = precioLista(p, anioQ, db.incremento_anual)
        const historico: { anio: number; precio: number }[] = []
        for (let y = p.anio_fuente; y <= Math.max(anioQ, anioActual()); y++) historico.push({ anio: y, precio: precioLista(p, y, db.incremento_anual) })
        const cots = db.cotizaciones.filter((c) => c.fecha >= desde12 && c.items.some((i) => i.producto_id === p.id))
        const registro = paisQ ? registrosPais(db, paisQ).find((r) => r.linea === p.linea) : undefined
        return {
          ...p,
          material: mat?.nombre ?? '—',
          precio_vigente: precio,
          precio_usd: precioUSD(p, anioQ, db.incremento_anual, db.recargo_exportacion),
          precio_eur: precioEUR(p, anioQ, db.incremento_anual, db.recargo_exportacion),
          costo_materiales: costoMat,
          margen_materiales: precio ? Math.round(((precio - costoMat) / precio) * 100) : 0,
          historico,
          cotizaciones_12m: cots.length,
          aprobadas_12m: cots.filter((c) => c.estado === 'APROBADA').length,
          exportacion_12m: cots.filter((c) => paisDe(db, c.cliente_id) !== 'CO').length,
          registro: registro ?? null,
          paises_habilitados: (Object.keys(PAISES) as Pais[]).filter((pa) => lineaHabilitada(db.registros_sanitarios, pa, p.linea, hoy)),
        }
      })
    return ok(rows)
  }

  // ── Clientes (360) ──
  if (seg[0] === 'clientes') {
    // Mapa de calor: ventas aprobadas de los últimos 12 meses por ciudad de la institución
    if (method === 'GET' && seg[1] === 'mapa') {
      const int = q.get('mercado') === 'INT'
      const desde = addDays(hoy, -365)
      const instIdx = idx(db.instituciones)
      const acc: Record<string, { ciudad: string; pais: Pais; valor: number; valor_cop: number; casos: number; cotizaciones: number; clientes: Record<string, number> }> = {}
      for (const c of db.cotizaciones) {
        if (c.fecha < desde) continue
        const pais = paisDe(db, c.cliente_id)
        if (int ? pais === 'CO' : pais !== 'CO') continue
        const inst = instIdx.get(c.institucion_id)
        if (!inst) continue
        const e = (acc[inst.ciudad] ??= { ciudad: inst.ciudad, pais, valor: 0, valor_cop: 0, casos: 0, cotizaciones: 0, clientes: {} })
        e.cotizaciones++
        if (c.estado !== 'APROBADA') continue
        e.casos++
        const v = int ? usdEq(db, c.moneda, c.total_moneda, c.total, c.fecha) : c.total
        e.valor += v
        e.valor_cop += c.total
        const quien = c.cuenta_final_id ?? c.cliente_id
        e.clientes[quien] = (e.clientes[quien] ?? 0) + v
      }
      const ciudades = Object.values(acc)
        .map((e) => ({
          ...e,
          clientes: Object.entries(e.clientes)
            .map(([id, valor]) => ({ id, nombre: db.clientes.find((x) => x.id === id)?.nombre ?? '', valor }))
            .sort((a, b) => b.valor - a.valor),
        }))
        .sort((a, b) => b.valor_cop - a.valor_cop)
      return ok({ moneda: int ? 'USD' : 'COP', total: sumar(ciudades, (x) => x.valor), ciudades })
    }

    if (method === 'GET' && !seg[1]) {
      const s = q.get('search') ?? ''
      const tipo = q.get('tipo')
      // Filtro desde el mapa: una ciudad (?ciudad=) o todas las de un departamento / país (?ciudades=a,b,c)
      const listaCiudades = new Set([q.get('ciudad'), ...(q.get('ciudades') ?? '').split(',')].filter((x): x is string => !!x))
      // nivel=FINAL: clientes finales de los distribuidores; por defecto, los distribuidores (clientes directos)
      const finales = q.get('nivel') === 'FINAL'
      const dist = q.get('distribuidor')
      const enCiudad = listaCiudades.size ? new Set(db.cotizaciones.filter((c) => listaCiudades.has(db.instituciones.find((i) => i.id === c.institucion_id)?.ciudad ?? '')).map((c) => (finales ? c.cuenta_final_id : c.cliente_id))) : null
      const deDist = dist ? new Set(db.cotizaciones.filter((c) => c.cliente_id === dist).map((c) => c.cuenta_final_id)) : null
      const rows = db.clientes
        .filter((c) => esDistribuidor(c) !== finales)
        .filter((c) => !deDist || deDist.has(c.id))
        .filter((c) => (!s || contiene(c.nombre, s) || c.nit.includes(s) || contiene(c.ciudad, s)) && (!tipo || c.tipo === tipo) && enMercado(c.pais, q) && (!enCiudad || enCiudad.has(c.id)))
        .map((c) => clienteView(db, c))
        .filter((c) => !q.get('salud') || c.metricas.salud?.estado === q.get('salud'))
        .sort((a, b) => Number(a.tipo === 'PARTICULAR') - Number(b.tipo === 'PARTICULAR') || b.metricas.ventas_12m_cop - a.metricas.ventas_12m_cop)
      return ok(rows)
    }

    const cli = seg[1] ? db.clientes.find((c) => c.id === seg[1]) : undefined
    if (seg[1] && method === 'GET' && !seg[2]) {
      if (!cli) return fail('NO_ENCONTRADO', 'Cliente no encontrado')
      const base = clienteView(db, cli)
      const amb = ambitoCliente(db, cli)
      const cots = amb.cots
      const aprob = cots.filter((x) => x.estado === 'APROBADA')
      const facs = amb.facs
      // Serie de 18 meses en la moneda del cliente
      const serie = Array.from({ length: 18 }, (_, i) => {
        const m = format(subMonths(new Date(), 17 - i), 'yyyy-MM')
        const cm = cots.filter((x) => x.fecha.startsWith(m))
        return {
          mes: m,
          cotizado: sumar(cm, (x) => x.total_moneda),
          aprobado: sumar(cm.filter((x) => x.estado === 'APROBADA'), (x) => x.total_moneda),
          facturado: sumar(facs.filter((f) => f.fecha.startsWith(m)), (f) => f.valor_moneda),
          recaudado: sumar(facs.flatMap((f) => f.recaudos).filter((r) => r.fecha.startsWith(m)), (r) => r.valor_moneda),
        }
      })
      const d365 = addDays(hoy, -365)
      const aprob12 = aprob.filter((x) => x.fecha >= d365)
      const porLinea: Record<string, { valor: number; casos: number }> = {}
      for (const c of aprob12) {
        const l = db.productos.find((p) => p.id === c.items[0]?.producto_id)?.linea ?? 'CRANEAL'
        const e = (porLinea[l] ??= { valor: 0, casos: 0 })
        e.valor += c.total_moneda
        e.casos++
      }
      const top = <K extends string>(key: (c: Cotizacion) => K) => {
        const acc: Record<string, { casos: number; valor: number }> = {}
        for (const c of aprob12) {
          const e = (acc[key(c)] ??= { casos: 0, valor: 0 })
          e.casos++
          e.valor += c.total_moneda
        }
        return Object.entries(acc).sort((a, b) => b[1].valor - a[1].valor).slice(0, 5)
      }
      const usuarios = idx(db.usuarios)
      const interacciones = [...amb.inters]
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
        .map((i) => ({ ...i, usuario: usuarios.get(i.usuario_id)?.nombre ?? '—' }))

      // Línea de tiempo unificada (comercial, producción, facturación y relación)
      const timeline: EventoTimeline[] = []
      for (const c of cots) {
        timeline.push({ fecha: c.fecha, tipo: 'COTIZACION', titulo: `Cotización ${c.numero}`, detalle: `${db.productos.find((p) => p.id === c.items[0]?.producto_id)?.nombre ?? ''} · ${fmtMon(c.total_moneda, c.moneda)}`, href: `/cotizaciones?cotizacion=${c.id}` })
      }
      for (const k of amb.casos) {
        timeline.push({ fecha: k.apertura, tipo: 'APROBACION', titulo: `Caso ${k.codigo} abierto`, detalle: db.productos.find((p) => p.id === k.producto_id)?.nombre ?? '', href: `/casos?caso=${k.id}` })
        const ent = k.registros.find((r) => r.etapa === 'ENTREGADO')
        if (ent) timeline.push({ fecha: ent.fin.slice(0, 10), tipo: cli.pais === 'CO' ? 'ENTREGA' : 'DESPACHO', titulo: cli.pais === 'CO' ? `Caso ${k.codigo} entregado` : `Caso ${k.codigo} despachado a ${PAISES[cli.pais].nombre}`, detalle: ent.condiciones, href: `/casos?caso=${k.id}` })
      }
      for (const f of facs) {
        timeline.push({ fecha: f.fecha, tipo: 'FACTURA', titulo: `Factura ${f.numero}`, detalle: `${fmtMon(f.valor_moneda, f.moneda)}${f.moneda !== 'COP' ? ` · tasa ${f.trm.toLocaleString('es-CO')}` : ''}`, href: `/cartera?factura=${f.id}` })
        for (const r of f.recaudos) timeline.push({ fecha: r.fecha, tipo: 'RECAUDO', titulo: `Recaudo ${r.recibo}`, detalle: `${fmtMon(r.valor_moneda, f.moneda)} aplicado a ${f.numero}`, href: `/cartera?factura=${f.id}` })
      }
      for (const i of interacciones) timeline.push({ fecha: i.fecha.slice(0, 10), tipo: 'INTERACCION', titulo: i.resumen, detalle: `${i.usuario}`, href: null })
      for (const x of amb.quejas) {
        timeline.push({ fecha: x.fecha, tipo: 'QUEJA', titulo: `Queja ${x.codigo} · ${TIPO_QUEJA[x.tipo].label.toLowerCase()}`, detalle: x.descripcion, href: `/quejas?queja=${x.id}` })
        if (x.cierre_fecha) timeline.push({ fecha: x.cierre_fecha, tipo: 'QUEJA', titulo: `Queja ${x.codigo} cerrada${x.satisfaccion ? ` · satisfacción ${x.satisfaccion}/5` : ''}`, detalle: x.accion_correctiva ?? '', href: `/quejas?queja=${x.id}` })
      }
      timeline.sort((a, b) => b.fecha.localeCompare(a.fecha) || (a.tipo === 'INTERACCION' ? -1 : 1))

      return ok({
        ...base,
        ejecutivo_cargo: usuarios.get(cli.ejecutivo_id)?.cargo ?? '',
        serie,
        por_linea: Object.entries(porLinea).map(([linea, v]) => ({ linea: linea as Linea, ...v })).sort((a, b) => b.valor - a.valor),
        instituciones: top((c) => c.institucion_id).map(([id, v]) => ({ id, nombre: db.instituciones.find((i) => i.id === id)?.nombre ?? '', ciudad: db.instituciones.find((i) => i.id === id)?.ciudad ?? '', ...v })),
        especialistas: top((c) => c.especialista_id).map(([id, v]) => ({ id, nombre: db.especialistas.find((e) => e.id === id)?.nombre ?? '', especialidad: db.especialistas.find((e) => e.id === id)?.especialidad ?? '', ...v })),
        interacciones,
        timeline: timeline.slice(0, 40),
        registros: esDistribuidor(cli) ? registrosPais(db, cli.pais) : [],
        cuentas_finales: esDistribuidor(cli) ? cuentasDeDistribuidor(db, cli) : [],
        motivos: resumenMotivos(cots.filter((x) => x.fecha >= d365)),
        trm_actual: trmHoy(db),
      })
    }

    if (cli && method === 'POST' && seg[2] === 'interacciones') {
      const tipo = String(body?.tipo ?? '') as TipoInteraccion
      const resumen = String(body?.resumen ?? '').trim()
      if (!['VISITA', 'REUNION_VIRTUAL', 'LLAMADA', 'CORREO', 'CAPACITACION', 'FERIA'].includes(tipo)) return fail('VALIDACION', 'Selecciona el tipo de interacción')
      if (resumen.length < 10) return fail('VALIDACION', 'Describe la interacción (mínimo 10 caracteres)')
      const fecha = String(body?.fecha ?? hoy)
      if (fecha > hoy) return fail('VALIDACION', 'La fecha no puede ser futura')
      const proxFecha = body?.proxima_fecha ? String(body.proxima_fecha) : null
      if (proxFecha && proxFecha < hoy) return fail('VALIDACION', 'La próxima acción debe ser hoy o posterior')
      // La próxima acción anterior queda atendida
      for (const i of db.interacciones) if (i.cliente_id === cli.id) { i.proxima_accion = null; i.proxima_fecha = null }
      const it: Interaccion = {
        id: `int-n${Date.now()}`,
        cliente_id: cli.id,
        fecha: fecha === hoy ? ahora() : `${fecha}T09:00:00`,
        tipo,
        usuario_id: u?.id ?? cli.ejecutivo_id,
        resumen,
        proxima_accion: body?.proxima_accion ? String(body.proxima_accion).trim() || null : null,
        proxima_fecha: proxFecha,
      }
      db.interacciones.unshift(it)
      audit(db, 'Clientes', 'CREATE', `Interacción con ${cli.nombre} registrada (${tipo.toLowerCase().replace('_', ' ')})`)
      saveDB()
      return ok(it)
    }

    if (cli && method === 'POST' && seg[2] === 'contactos') {
      const nombre = String(body?.nombre ?? '').trim()
      const email = String(body?.email ?? '').trim()
      if (!nombre) return fail('VALIDACION', 'El nombre es obligatorio')
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('VALIDACION', 'Correo inválido')
      const k = { id: `${cli.id}-k${Date.now()}`, nombre, cargo: String(body?.cargo ?? ''), email, telefono: String(body?.telefono ?? ''), principal: cli.contactos.length === 0 }
      cli.contactos.push(k)
      audit(db, 'Clientes', 'UPDATE', `Contacto ${nombre} agregado a ${cli.nombre}`)
      saveDB()
      return ok(k)
    }

    if (method === 'POST' && !seg[1]) {
      const nombre = String(body?.nombre ?? '').trim()
      const nit = String(body?.nit ?? '').trim()
      if (!nombre) return fail('VALIDACION', 'El nombre es obligatorio')
      if (nit && db.clientes.some((c) => c.nit === nit)) return fail('DUPLICADO', 'Ya existe un cliente con esa identificación fiscal')
      const pais = (Object.keys(PAISES) as Pais[]).includes(body?.pais as Pais) ? (body!.pais as Pais) : 'CO'
      const tipoNuevo = (body?.tipo as Cliente['tipo']) ?? 'DISTRIBUIDOR'
      const distNuevo = tipoNuevo === 'DISTRIBUIDOR' ? null : db.clientes.find((c) => c.id === body?.distribuidor_id && esDistribuidor(c) && c.pais === pais)
      if (distNuevo === undefined) return fail('VALIDACION', 'Selecciona el distribuidor que atiende a este cliente final')
      const c: Cliente = {
        id: `c-n${Date.now()}`,
        nombre,
        tipo: tipoNuevo,
        nit: nit || '—',
        pais,
        ciudad: String(body?.ciudad ?? ''),
        departamento: String(body?.departamento ?? ''),
        moneda: PAISES[pais].moneda,
        plazo_dias: Number(body?.plazo_dias ?? 60),
        cupo: Number(body?.cupo ?? 0),
        meta_anual: Number(body?.meta_anual ?? 0),
        territorio: String(body?.territorio ?? '') || (pais === 'CO' ? String(body?.ciudad ?? '') : `${PAISES[pais].nombre} (exclusivo)`),
        exclusivo: pais !== 'CO',
        incoterm: pais === 'CO' ? null : String(body?.incoterm ?? '') || `CIP ${String(body?.ciudad ?? '')}`,
        contrato_vence: null,
        ejecutivo_id: pais === 'CO' ? (u?.rol === 'COMERCIAL' ? u.id : 'u-com2') : 'u-int',
        contacto: String(body?.contacto ?? ''),
        telefono: String(body?.telefono ?? ''),
        email: String(body?.email ?? ''),
        contactos: body?.contacto ? [{ id: `c-n${Date.now()}-k1`, nombre: String(body.contacto), cargo: 'Contacto principal', email: String(body?.email ?? ''), telefono: String(body?.telefono ?? ''), principal: true }] : [],
        distribuidor_id: distNuevo ? distNuevo.id : null,
        creado_en: hoy,
      }
      db.clientes.push(c)
      audit(db, 'Clientes', 'CREATE', `Cliente ${c.nombre} (${PAISES[pais].nombre}) creado (copia desde Zoho CRM)`)
      saveDB()
      return ok(c)
    }
    if (seg[1] && !cli) return fail('NO_ENCONTRADO', 'Cliente no encontrado')
  }

  // ── Quejas y reclamos ──
  if (seg[0] === 'quejas') {
    const fcQ = filtroCiudad(db, q.get('ciudad'))
    const delMercado = (q2: Queja) => enMercado(paisDe(db, q2.cliente_id), q) && fcQ.queja(q2)

    if (seg[1] === 'resumen') {
      const rows = db.quejas.filter(delMercado)
      const vistas = rows.map((x) => quejaView(db, x))
      const abiertas = vistas.filter((v) => v.estado !== 'CERRADA')
      const d365 = addDays(hoy, -365)
      const cerradas12 = vistas.filter((v) => v.estado === 'CERRADA' && v.cierre_fecha! >= d365)
      const con12 = vistas.filter((v) => v.fecha >= d365)
      const porTipo: Record<string, number> = {}
      for (const v of con12) porTipo[v.tipo] = (porTipo[v.tipo] ?? 0) + 1
      const porCliente: Record<string, { n: number; abiertas: number }> = {}
      for (const v of con12) {
        const e = (porCliente[v.cliente_id] ??= { n: 0, abiertas: 0 })
        e.n++
        if (v.estado !== 'CERRADA') e.abiertas++
      }
      const serie = Array.from({ length: 12 }, (_, i) => {
        const m = format(subMonths(new Date(), 11 - i), 'yyyy-MM')
        return { mes: m, recibidas: vistas.filter((v) => v.fecha.startsWith(m)).length, cerradas: vistas.filter((v) => v.cierre_fecha?.startsWith(m)).length }
      })
      const sats = cerradas12.map((v) => v.satisfaccion).filter((s): s is number => s !== null)
      return ok({
        abiertas: abiertas.length,
        criticas_abiertas: abiertas.filter((v) => v.severidad === 'CRITICA').length,
        vencidas: abiertas.filter((v) => v.sla === 'VENCIDA').length,
        sin_acuse: abiertas.filter((v) => v.acuse_vencido).length,
        reportes_pendientes: abiertas.filter((v) => v.reporte_pendiente).length,
        recibidas_12m: con12.length,
        cierre_promedio: cerradas12.length ? Math.round(sumar(cerradas12, (v) => v.dias) / cerradas12.length) : null,
        cumplimiento_sla: cerradas12.length ? Math.round((cerradas12.filter((v) => v.sla === 'CUMPLIDA').length / cerradas12.length) * 100) : null,
        satisfaccion: sats.length ? Math.round((sats.reduce((s, x) => s + x, 0) / sats.length) * 10) / 10 : null,
        por_tipo: Object.entries(porTipo).map(([tipo, n]) => ({ tipo: tipo as TipoQueja, n })).sort((a, b) => b.n - a.n),
        por_cliente: Object.entries(porCliente)
          .map(([id, v]) => { const c = db.clientes.find((x) => x.id === id); return { id, nombre: c?.nombre ?? '', pais: c?.pais ?? 'CO', ...v } })
          .sort((a, b) => b.n - a.n)
          .slice(0, 6),
        serie,
      })
    }

    if (method === 'GET' && !seg[1]) {
      const s = q.get('search') ?? ''
      const est = q.get('estado')
      const rows = db.quejas
        .filter((x) => {
          if (!delMercado(x)) return false
          if (est === 'ABIERTAS' ? x.estado === 'CERRADA' : est && x.estado !== est) return false
          if (q.get('tipo') && x.tipo !== q.get('tipo')) return false
          if (q.get('severidad') && x.severidad !== q.get('severidad')) return false
          if (q.get('cliente_id') && x.cliente_id !== q.get('cliente_id') && cuentaDeCaso(db, db.casos.find((k) => k.id === x.caso_id)) !== q.get('cliente_id')) return false
          if (q.get('caso_id') && x.caso_id !== q.get('caso_id')) return false
          if (!enRango(x.fecha, q)) return false
          if (s) {
            const cli = db.clientes.find((c) => c.id === x.cliente_id)
            const caso = x.caso_id ? db.casos.find((k) => k.id === x.caso_id) : undefined
            if (!(contiene(x.codigo, s) || contiene(cli?.nombre, s) || contiene(x.descripcion, s) || contiene(caso?.codigo, s) || contiene(x.reportado_por, s))) return false
          }
          return true
        })
        .map((x) => quejaView(db, x))
        .sort((a, b) => urgenciaQueja(a) - urgenciaQueja(b) || b.fecha.localeCompare(a.fecha))
      const p = paginar(rows, q)
      return ok(p.data, p.meta)
    }

    if (method === 'POST' && !seg[1]) {
      const cli = db.clientes.find((c) => c.id === body?.cliente_id)
      if (!cli) return fail('VALIDACION', 'Selecciona el cliente')
      const tipo = String(body?.tipo ?? '') as TipoQueja
      const severidad = String(body?.severidad ?? '') as SeveridadQueja
      const canal = String(body?.canal ?? '') as CanalQueja
      if (!['PRODUCTO', 'ENTREGA', 'SERVICIO', 'DOCUMENTAL', 'FACTURACION'].includes(tipo)) return fail('VALIDACION', 'Selecciona el tipo de queja')
      if (!['CRITICA', 'MAYOR', 'MENOR'].includes(severidad)) return fail('VALIDACION', 'Selecciona la severidad')
      if (!['DISTRIBUIDOR', 'ESPECIALISTA', 'INSTITUCION', 'PACIENTE'].includes(canal)) return fail('VALIDACION', 'Selecciona el canal')
      const descripcion = String(body?.descripcion ?? '').trim()
      if (descripcion.length < 15) return fail('VALIDACION', 'Describe la queja (mínimo 15 caracteres)')
      const reportado = String(body?.reportado_por ?? '').trim()
      if (!reportado) return fail('VALIDACION', 'Indica quién reporta la queja')
      const caso = body?.caso_id ? db.casos.find((k) => k.id === body.caso_id) : undefined
      if (body?.caso_id && (!caso || caso.cliente_id !== cli.id)) return fail('VALIDACION', 'El caso no pertenece a este cliente')
      const evento = !!body?.evento_adverso && tipo === 'PRODUCTO'
      const y = hoy.slice(2, 4)
      const seq = db.quejas.filter((x) => x.codigo.startsWith(`QJ-${y}-`)).map((x) => parseInt(x.codigo.slice(6), 10))
      const qj: Queja = {
        id: `qj-n${Date.now()}`,
        codigo: `QJ-${y}-${String((seq.length ? Math.max(...seq) : 0) + 1).padStart(3, '0')}`,
        fecha: hoy,
        cliente_id: cli.id,
        caso_id: caso?.id ?? null,
        canal,
        reportado_por: reportado,
        tipo,
        severidad: evento ? 'CRITICA' : severidad,
        descripcion,
        responsable_id: RESPONSABLE_QUEJA[tipo](cli.pais),
        estado: 'RECIBIDA',
        acuse_fecha: null,
        evento_adverso: evento,
        reporte_autoridad: null,
        investigacion: null,
        causa_raiz: null,
        accion_correctiva: null,
        capa: null,
        respuesta_cliente: null,
        satisfaccion: null,
        cierre_fecha: null,
        seguimientos: [{ fecha: ahora(), usuario_id: u?.id ?? cli.ejecutivo_id, estado: 'RECIBIDA', nota: `Queja registrada (${CANAL_QUEJA[canal].toLowerCase()}: ${reportado})${caso ? ` sobre el caso ${caso.codigo}` : ''}.` }],
      }
      db.quejas.push(qj)
      audit(db, 'Calidad', 'CREATE', `${qj.codigo}: queja de ${cli.nombre} registrada (${tipo.toLowerCase()}, ${qj.severidad.toLowerCase()})${evento ? ' · posible evento adverso' : ''}`)
      saveDB()
      return ok(quejaView(db, qj))
    }

    const qj = seg[1] ? db.quejas.find((x) => x.id === seg[1]) : undefined
    if (seg[1] && !qj) return fail('NO_ENCONTRADO', 'Queja no encontrada')
    if (qj && method === 'GET') return ok(quejaDetalle(db, qj, u))

    if (qj && method === 'POST' && seg[2] === 'seguimiento') {
      const nota = String(body?.nota ?? '').trim()
      if (nota.length < 5) return fail('VALIDACION', 'Escribe la nota de seguimiento')
      qj.seguimientos.push({ fecha: ahora(), usuario_id: u?.id ?? 'u-cal', estado: qj.estado, nota })
      audit(db, 'Calidad', 'UPDATE', `${qj.codigo}: seguimiento registrado`)
      saveDB()
      return ok(quejaDetalle(db, qj, u))
    }

    if (qj && method === 'POST' && seg[2] === 'reporte') {
      if (!qj.evento_adverso) return fail('VALIDACION', 'Solo los posibles eventos adversos se reportan a la autoridad')
      const numero = String(body?.numero ?? '').trim()
      if (numero.length < 4) return fail('VALIDACION', 'Indica el número de radicado del reporte')
      const aut = PAISES[paisDe(db, qj.cliente_id)].autoridad
      qj.reporte_autoridad = { autoridad: aut, numero, fecha: hoy }
      qj.seguimientos.push({ fecha: ahora(), usuario_id: u?.id ?? 'u-cal', estado: qj.estado, nota: `Posible evento adverso reportado a ${aut} (radicado ${numero}).` })
      audit(db, 'Calidad', 'UPDATE', `${qj.codigo}: reporte de tecnovigilancia a ${aut} (${numero})`)
      saveDB()
      return ok(quejaDetalle(db, qj, u))
    }

    if (qj && method === 'POST' && seg[2] === 'avanzar') {
      if (!u || !(u.rol === 'CALIDAD' || u.rol === 'GERENCIA' || u.id === qj.responsable_id)) return fail('NO_AUTORIZADO', 'Solo Calidad, Gerencia o el responsable asignado gestionan la queja')
      const largo = (k: string, min: number) => String(body?.[k] ?? '').trim().length >= min
      if (qj.estado === 'RECIBIDA') {
        if (body?.responsable_id) {
          if (!db.usuarios.some((x) => x.id === body.responsable_id)) return fail('VALIDACION', 'Responsable inválido')
          qj.responsable_id = String(body.responsable_id)
        }
        qj.acuse_fecha = hoy
        qj.estado = 'EN_INVESTIGACION'
        const resp = db.usuarios.find((x) => x.id === qj.responsable_id)?.nombre ?? ''
        qj.seguimientos.push({ fecha: ahora(), usuario_id: u.id, estado: 'EN_INVESTIGACION', nota: `Acuse de recibo enviado a ${qj.reportado_por}. Investigación asignada a ${resp}.${body?.nota ? ` ${String(body.nota).trim()}` : ''}` })
      } else if (qj.estado === 'EN_INVESTIGACION') {
        if (!largo('investigacion', 15)) return fail('VALIDACION', 'Describe la investigación realizada (mínimo 15 caracteres)')
        if (!largo('causa_raiz', 10)) return fail('VALIDACION', 'Indica la causa raíz')
        if (qj.evento_adverso && !qj.reporte_autoridad) return fail('REPORTE_PENDIENTE', `Posible evento adverso: registra primero el reporte a ${PAISES[paisDe(db, qj.cliente_id)].autoridad}`)
        qj.investigacion = String(body!.investigacion).trim()
        qj.causa_raiz = String(body!.causa_raiz).trim()
        const y = hoy.slice(2, 4)
        const n = db.quejas.filter((x) => x.capa?.startsWith(`CAPA-${y}-`)).length + 1
        qj.capa = `CAPA-${y}-${String(n + 40).padStart(3, '0')}`
        qj.estado = 'ACCION_CORRECTIVA'
        qj.seguimientos.push({ fecha: ahora(), usuario_id: u.id, estado: 'ACCION_CORRECTIVA', nota: `Causa raíz identificada. Se abre ${qj.capa}.` })
      } else if (qj.estado === 'ACCION_CORRECTIVA') {
        if (!largo('accion_correctiva', 15)) return fail('VALIDACION', 'Describe la acción correctiva (mínimo 15 caracteres)')
        if (!largo('respuesta_cliente', 15)) return fail('VALIDACION', 'Registra la respuesta enviada al cliente')
        const sat = body?.satisfaccion ? Number(body.satisfaccion) : null
        if (sat !== null && !(sat >= 1 && sat <= 5)) return fail('VALIDACION', 'La satisfacción va de 1 a 5')
        qj.accion_correctiva = String(body!.accion_correctiva).trim()
        qj.respuesta_cliente = String(body!.respuesta_cliente).trim()
        qj.satisfaccion = sat
        qj.cierre_fecha = hoy
        qj.estado = 'CERRADA'
        qj.seguimientos.push({ fecha: ahora(), usuario_id: u.id, estado: 'CERRADA', nota: `Queja cerrada y respondida al cliente${sat ? `. Satisfacción: ${sat}/5` : ''}.` })
      } else {
        return fail('ESTADO_INVALIDO', 'La queja ya está cerrada')
      }
      audit(db, 'Calidad', 'UPDATE', `${qj.codigo}: pasa a ${qj.estado.toLowerCase().replace('_', ' ')}`)
      saveDB()
      return ok(quejaDetalle(db, qj, u))
    }
  }

  // ── Cotizaciones ──
  if (seg[0] === 'cotizaciones') {
    const filtrar = (c: Cotizacion, incluirEstado: boolean) => {
      const prod = db.productos.find((p) => p.id === c.items[0]?.producto_id)
      const inst = db.instituciones.find((i) => i.id === c.institucion_id)
      const s = q.get('search') ?? ''
      if (incluirEstado && q.get('estado') && c.estado !== q.get('estado')) return false
      if (q.get('linea') && prod?.linea !== q.get('linea')) return false
      if (q.get('cliente_id') && c.cliente_id !== q.get('cliente_id') && c.cuenta_final_id !== q.get('cliente_id')) return false
      if (q.get('comercial_id') && c.comercial_id !== q.get('comercial_id')) return false
      if (q.get('ciudad') && inst?.ciudad !== q.get('ciudad')) return false
      if (!enMercado(paisDe(db, c.cliente_id), q)) return false
      if (!enRango(c.fecha, q)) return false
      if (s) {
        const pac = db.pacientes.find((p) => p.id === c.paciente_id)
        const cli = db.clientes.find((x) => x.id === c.cliente_id)
        const cuenta = c.cuenta_final_id ? db.clientes.find((x) => x.id === c.cuenta_final_id) : undefined
        const puedeVer = !!u && ROLES_VEN_PACIENTES.includes(u.rol)
        if (!(contiene(c.numero, s) || contiene(cli?.nombre, s) || contiene(cuenta?.nombre, s) || (puedeVer && (contiene(pac?.nombre, s) || pac?.documento.includes(s))))) return false
      }
      return true
    }

    if (seg[1] === 'resumen') {
      const rows = db.cotizaciones.filter((c) => filtrar(c, false))
      const aprob = rows.filter((c) => c.estado === 'APROBADA')
      const decididas = rows.filter((c) => c.estado !== 'COTIZADA').length
      return ok({
        total: rows.length,
        cotizadas: rows.filter((c) => c.estado === 'COTIZADA').length,
        aprobadas: aprob.length,
        no_aprobadas: rows.filter((c) => c.estado === 'NO_APROBADA').length,
        valor_cotizado: rows.reduce((s, c) => s + c.total, 0),
        valor_aprobado: aprob.reduce((s, c) => s + c.total, 0),
        valor_abierto: rows.filter((c) => c.estado === 'COTIZADA').reduce((s, c) => s + c.total, 0),
        tasa_aprobacion: decididas ? Math.round((aprob.length / decididas) * 100) : 0,
        exportacion: rows.filter((c) => paisDe(db, c.cliente_id) !== 'CO').length,
        motivos: resumenMotivos(rows),
        valor_usd: Math.round(sumar(rows.filter((c) => c.moneda !== 'COP'), (c) => usdEq(db, c.moneda, c.total_moneda, c.total, c.fecha))),
      })
    }

    if (method === 'GET' && !seg[1]) {
      const rows = db.cotizaciones.filter((c) => filtrar(c, true)).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.numero.localeCompare(a.numero))
      const p = paginar(rows, q)
      return ok(p.data.map((c) => cotizacionView(db, c, u)), p.meta)
    }

    if (method === 'GET' && seg[1]) {
      const c = db.cotizaciones.find((x) => x.id === seg[1])
      return c ? ok(cotizacionView(db, c, u)) : fail('NO_ENCONTRADO', 'Cotización no encontrada')
    }

    if (method === 'POST' && !seg[1]) {
      const productoId = String(body?.producto_id ?? '')
      const prod = db.productos.find((p) => p.id === productoId)
      const cliente = db.clientes.find((c) => c.id === body?.cliente_id)
      const paciente = db.pacientes.find((p) => p.id === body?.paciente_id)
      if (!prod || !cliente || !paciente) return fail('VALIDACION', 'Cliente, paciente y producto son obligatorios')
      if (!esDistribuidor(cliente)) return fail('VALIDACION', 'Innmetec cotiza al distribuidor: selecciona el distribuidor y luego su cliente final')
      const cuenta = body?.cuenta_final_id ? db.clientes.find((c) => c.id === body.cuenta_final_id && !esDistribuidor(c)) : undefined
      if (cliente.pais === 'CO' && !cuenta) return fail('VALIDACION', 'Selecciona el cliente final del distribuidor (EPS, IPS, comercializadora o particular)')
      if (!body?.institucion_id || !body?.especialista_id) return fail('VALIDACION', 'Institución y especialista son obligatorios')
      const anioLista = anioActual()
      const extraId = body?.adicional_id ? String(body.adicional_id) : ''
      const extra = extraId ? db.productos.find((p) => p.id === extraId) : undefined
      // Regla regulatoria: solo se cotiza lo que tiene registro sanitario vigente en el país del cliente
      for (const p of [prod, ...(extra ? [extra] : [])]) {
        if (!lineaHabilitada(db.registros_sanitarios, cliente.pais, p.linea, hoy)) {
          const est = registrosPais(db, cliente.pais).find((r) => r.linea === p.linea)?.estado ?? 'SIN_REGISTRO'
          return fail('SIN_REGISTRO_SANITARIO', `${LINEA[p.linea].label} no tiene registro ${PAISES[cliente.pais].autoridad} vigente en ${PAISES[cliente.pais].nombre} (${est === 'EN_TRAMITE' ? 'en trámite' : est === 'VENCIDO' ? 'vencido' : 'sin registro'}). No se puede cotizar.`)
        }
      }
      const usd = cliente.moneda !== 'COP'
      const tasa = tasaHoy(db, cliente.moneda)
      const item = (p: Producto): ItemCotizacion => {
        const pm = precioEnMoneda(p, cliente.moneda, anioLista, db.incremento_anual, db.recargo_exportacion)
        return { producto_id: p.id, descripcion: p.nombre, cantidad: 1, precio_moneda: pm, precio_unitario: pm * tasa }
      }
      const items = [item(prod), ...(extra ? [item(extra)] : [])]
      const subtotalM = items.reduce((s, i) => s + i.precio_moneda * i.cantidad, 0)
      const desc = Math.min(30, Math.max(0, Number(body?.descuento_pct ?? 0)))
      const totalM = usd ? Math.round((subtotalM * (1 - desc / 100)) / 10) * 10 : Math.round((subtotalM * (1 - desc / 100)) / 1000) * 1000
      const y = String(anioLista).slice(2)
      const ultimos = db.cotizaciones.filter((c) => c.numero.startsWith(`COT-${y}-`)).map((c) => parseInt(c.numero.slice(7), 10))
      const seq = (ultimos.length ? Math.max(...ultimos) : 0) + 1
      const inst = db.instituciones.find((i) => i.id === body.institucion_id)
      const cot: Cotizacion = {
        id: `cot-n${Date.now()}`,
        numero: `COT-${y}-${String(seq).padStart(4, '0')}`,
        fecha: hoy,
        cliente_id: cliente.id,
        cuenta_final_id: cuenta?.id ?? null,
        competidor: null,
        precio_cliente: null,
        costos_distribuidor: null,
        institucion_id: String(body.institucion_id),
        especialista_id: String(body.especialista_id),
        paciente_id: paciente.id,
        comercial_id: u?.rol === 'COMERCIAL' ? u.id : cliente.pais !== 'CO' ? cliente.ejecutivo_id : ['Barranquilla', 'Cartagena', 'Montería', 'Santa Marta', 'Sincelejo', 'Riohacha', 'Valledupar'].includes(inst?.ciudad ?? '') ? 'u-com1' : 'u-com2',
        items,
        descuento_pct: desc,
        moneda: cliente.moneda,
        trm: tasa,
        subtotal_moneda: subtotalM,
        total_moneda: totalM,
        subtotal: subtotalM * tasa,
        total: totalM * tasa,
        lista_anio: anioLista,
        forma_pago: String(body?.forma_pago ?? '50% anticipado, 50% a 60 días'),
        fecha_cirugia: body?.fecha_cirugia ? String(body.fecha_cirugia) : null,
        estado: 'COTIZADA',
        motivo_no_aprobada: null,
        observaciones: body?.observaciones ? String(body.observaciones) : null,
        caso_id: null,
        zoho_id: `ZD-${5_900_000_000 + Math.round(Math.random() * 9_999_999)}`,
      }
      // Sell-out: lo que el distribuidor cotiza al cliente final (si no se informa, se estima con el markup histórico del pagador)
      if (cuenta) {
        const pc = Number(body?.precio_cliente) || Math.round((cot.total * (MARKUP_CUENTA[cuenta.id] ?? MARKUP_DEFAULT)) / 100_000) * 100_000
        cot.precio_cliente = pc
        cot.costos_distribuidor = Math.round(pc * COSTOS_DISTRIBUIDOR_PCT)
      }
      db.cotizaciones.push(cot)
      audit(db, 'Cotizaciones', 'CREATE', `Cotización ${cot.numero} creada con lista de precios ${anioLista}${usd ? ` (exportación USD, TRM ${tasa.toLocaleString('es-CO')})` : ''}`)
      saveDB()
      return ok(cotizacionView(db, cot, u))
    }

    if (method === 'PATCH' && seg[1]) {
      const c = db.cotizaciones.find((x) => x.id === seg[1])
      if (!c) return fail('NO_ENCONTRADO', 'Cotización no encontrada')
      if (c.estado === 'APROBADA') return fail('NO_EDITABLE', 'Una cotización aprobada no se puede modificar: ya tiene un caso abierto')
      const estado = body?.estado as EstadoCotizacion | undefined
      if (estado === 'NO_APROBADA' && !MOTIVOS_NO_APROBADA.includes(body?.motivo_no_aprobada as MotivoNoAprobada)) return fail('VALIDACION', 'Indica el motivo de no aprobación')
      if (estado && estado !== 'APROBADA') c.estado = estado
      if (estado === 'NO_APROBADA') {
        c.motivo_no_aprobada = body!.motivo_no_aprobada as MotivoNoAprobada
        c.competidor = body?.competidor ? String(body.competidor).trim() || null : null
      }
      if (estado === 'COTIZADA') { c.motivo_no_aprobada = null; c.competidor = null }
      if (body && 'observaciones' in body) c.observaciones = body.observaciones ? String(body.observaciones) : null
      if (body?.fecha_cirugia) c.fecha_cirugia = String(body.fecha_cirugia)
      audit(db, 'Cotizaciones', 'UPDATE', `Cotización ${c.numero} actualizada (${c.estado.toLowerCase().replace('_', ' ')})`)
      saveDB()
      return ok(cotizacionView(db, c, u))
    }

    if (method === 'POST' && seg[2] === 'aprobar') {
      const c = db.cotizaciones.find((x) => x.id === seg[1])
      if (!c) return fail('NO_ENCONTRADO', 'Cotización no encontrada')
      if (c.estado !== 'COTIZADA') return fail('ESTADO_INVALIDO', 'Solo se aprueban cotizaciones en estado Cotizada')
      const prod = db.productos.find((p) => p.id === c.items[0]?.producto_id)!
      const y = String(anioActual()).slice(2)
      const ultimos = db.casos.filter((k) => k.codigo.startsWith(`INN-${y}-`)).map((k) => parseInt(k.codigo.slice(7), 10))
      const caso: Caso = {
        id: `caso-n${Date.now()}`,
        codigo: `INN-${y}-${String((ultimos.length ? Math.max(...ultimos) : 0) + 1).padStart(4, '0')}`,
        cotizacion_id: c.id,
        paciente_id: c.paciente_id,
        cliente_id: c.cliente_id,
        producto_id: prod.id,
        apertura: hoy,
        fecha_cirugia: c.fecha_cirugia,
        etapa: prod.ruta[0]!,
        responsable_id: String(body?.responsable_id ?? 'u-dis1'),
        registros: [],
        estado_calidad: null,
        nota_calidad: null,
        factura_id: null,
      }
      c.estado = 'APROBADA'
      c.caso_id = caso.id
      db.casos.push(caso)
      audit(db, 'Casos', 'CREATE', `Cotización ${c.numero} aprobada · caso ${caso.codigo} abierto`)
      saveDB()
      return ok(casoView(db, caso, u))
    }
  }

  // ── Casos y producción ──
  if (seg[0] === 'casos') {
    if (seg[1] === 'resumen') {
      const fcR = filtroCiudad(db, q.get('ciudad'))
      const delQ = (c: Caso) => fcR.caso(c) && enMercado(paisDe(db, c.cliente_id), q)
      const abiertos = db.casos.filter((c) => !esEntregado(c) && delQ(c))
      const porEtapa: Record<string, number> = {}
      for (const c of abiertos) porEtapa[c.etapa] = (porEtapa[c.etapa] ?? 0) + 1
      const mesActual = hoy.slice(0, 7)
      return ok({
        abiertos: abiertos.length,
        atrasados: abiertos.filter(casoAtrasado).length,
        entregados_mes: db.casos.filter((c) => delQ(c) && c.registros.some((r) => r.etapa === 'ENTREGADO' && r.fin.startsWith(mesActual))).length,
        con_calidad: db.casos.filter((c) => delQ(c) && c.estado_calidad).length,
        por_etapa: porEtapa,
      })
    }
    if (method === 'GET' && !seg[1]) {
      const s = q.get('search') ?? ''
      const etapa = q.get('etapa')
      const linea = q.get('linea')
      const estado = q.get('estado') // ABIERTOS | ENTREGADOS | ATRASADOS
      const puedeVer = !!u && ROLES_VEN_PACIENTES.includes(u.rol)
      const fcC = filtroCiudad(db, q.get('ciudad'))
      const rows = db.casos
        .filter((c) => {
          if (!fcC.caso(c)) return false
          const prod = db.productos.find((p) => p.id === c.producto_id)
          if (linea && prod?.linea !== linea) return false
          if (etapa && (c.etapa !== etapa || esEntregado(c))) return false
          if (estado === 'ABIERTOS' && esEntregado(c)) return false
          if (estado === 'ENTREGADOS' && !esEntregado(c)) return false
          if (estado === 'ATRASADOS' && (esEntregado(c) || !casoAtrasado(c))) return false
          if (q.get('cliente_id') && c.cliente_id !== q.get('cliente_id') && cuentaDeCaso(db, c) !== q.get('cliente_id')) return false
          if (!enMercado(paisDe(db, c.cliente_id), q)) return false
          if (q.get('calidad') === '1' && !c.estado_calidad) return false
          if (!enRango(c.apertura, q)) return false
          if (s) {
            const pac = db.pacientes.find((p) => p.id === c.paciente_id)
            const cli = db.clientes.find((x) => x.id === c.cliente_id)
            if (!(contiene(c.codigo, s) || contiene(cli?.nombre, s) || (puedeVer && (contiene(pac?.nombre, s) || pac?.documento.includes(s))))) return false
          }
          return true
        })
        .sort((a, b) => Number(esEntregado(a)) - Number(esEntregado(b)) || b.apertura.localeCompare(a.apertura))
      const p = paginar(rows, q)
      return ok(p.data.map((c) => casoView(db, c, u)), p.meta)
    }
    const caso = seg[1] ? db.casos.find((c) => c.id === seg[1]) : undefined
    if (seg[1] && !caso) return fail('NO_ENCONTRADO', 'Caso no encontrado')
    if (caso && method === 'GET') return ok(casoDetalle(db, caso, u))

    if (caso && method === 'POST' && seg[2] === 'avanzar') {
      if (esEntregado(caso)) return fail('ESTADO_INVALIDO', 'El caso ya fue entregado')
      const etapa = caso.etapa
      const aut = AUTORIZADOS[etapa]
      const prod = db.productos.find((p) => p.id === caso.producto_id)!
      const ejecuta = String(body?.ejecuta_id ?? '')
      const verifica = String(body?.verifica_id ?? '')
      if (!aut.ejecuta.includes(ejecuta)) return fail('PERSONAL_NO_AUTORIZADO', 'Quien ejecuta no está autorizado para este proceso')
      if (!aut.verifica.includes(verifica) || verifica === ejecuta) return fail('PERSONAL_NO_AUTORIZADO', 'Quien verifica debe estar autorizado y ser distinto de quien ejecuta')
      const requiereEquipo = etapa !== 'ENTREGADO'
      let equipoId: string | null = null
      if (requiereEquipo) {
        const eq = db.equipos.find((e) => e.id === body?.equipo_id)
        if (!eq || !equipoCompatible(eq, etapa, prod.material_id)) return fail('EQUIPO_REQUERIDO', 'Selecciona un equipo habilitado para este proceso y material')
        const apto = equipoApto(eq)
        if (!apto.apto) return fail('EQUIPO_NO_APTO', `${eq.nombre}: ${apto.motivo}. No se puede registrar en un proceso.`)
        equipoId = eq.id
      }
      const condiciones = String(body?.condiciones ?? '').trim()
      if (!condiciones) return fail('VALIDACION', 'Registra las condiciones del proceso')
      if (etapa === 'LIBERACION' && caso.estado_calidad === 'NO_CONFORMIDAD' && !body?.no_conformidad_cerrada) {
        return fail('NO_CONFORMIDAD_ABIERTA', 'El caso tiene una no conformidad abierta: ciérrala antes de liberar')
      }
      const consumosIn = Array.isArray(body?.consumos) ? (body.consumos as { lote_id: string; gramos: number }[]) : []
      const consumos = consumosIn.filter((k) => k.lote_id && Number(k.gramos) > 0).map((k) => ({ lote_id: k.lote_id, gramos: Math.round(Number(k.gramos)) }))
      if (etapa === 'FABRICACION' && prod.material_id) {
        if (!consumos.length) return fail('CONSUMO_REQUERIDO', 'Registra los lotes y gramos consumidos')
        for (const k of consumos) {
          const l = db.lotes.find((x) => x.id === k.lote_id)
          if (!l || l.material_id !== prod.material_id) return fail('LOTE_INVALIDO', 'El lote no corresponde al material del producto')
          const b = loteBloqueo(l)
          if (b) return fail('LOTE_BLOQUEADO', `Lote ${l.codigo}: ${b}`)
          if (k.gramos > l.gramos_disponibles) return fail('STOCK_INSUFICIENTE', `Lote ${l.codigo}: solo hay ${l.gramos_disponibles} g disponibles`)
        }
      }
      const anterior = caso.registros[caso.registros.length - 1]
      const registro = {
        etapa,
        inicio: anterior ? anterior.fin : `${caso.apertura}T08:00:00`,
        fin: ahora(),
        ejecuta_id: ejecuta,
        verifica_id: verifica,
        equipo_id: equipoId,
        condiciones,
        consumos: etapa === 'FABRICACION' ? consumos : [],
      }
      for (const k of registro.consumos) {
        const l = db.lotes.find((x) => x.id === k.lote_id)!
        l.gramos_disponibles -= k.gramos
        db.movimientos.push({ id: `mov-n${Date.now()}-${k.lote_id}`, fecha: ahora(), tipo: 'CONSUMO', lote_id: l.id, material_id: l.material_id, gramos: -k.gramos, caso_id: caso.id, usuario_id: ejecuta, nota: `Consumo caso ${caso.codigo}` })
      }
      caso.registros.push(registro)
      const i = prod.ruta.indexOf(etapa)
      const sig = prod.ruta[i + 1]
      if (sig) caso.etapa = sig
      if (etapa === 'LIBERACION' && caso.estado_calidad === 'NO_CONFORMIDAD') caso.nota_calidad = `${caso.nota_calidad ?? ''} (cerrada en liberación)`.trim()
      audit(db, 'Producción', 'UPDATE', `${caso.codigo}: ${ETAPA[etapa].label.toLowerCase()} registrada${registro.consumos.length ? ` · ${registro.consumos.reduce((s, k) => s + k.gramos, 0)} g consumidos` : ''}`)
      saveDB()
      return ok(casoDetalle(db, caso, u))
    }

    if (caso && method === 'PATCH' && seg[2] === 'calidad') {
      const est = (body?.estado_calidad ?? null) as EstadoCalidad | null
      caso.estado_calidad = est
      caso.nota_calidad = est ? String(body?.nota_calidad ?? '') || null : null
      audit(db, 'Calidad', 'UPDATE', `${caso.codigo}: estado de calidad ${est ? est.toLowerCase().replace('_', ' ') : 'retirado'}`)
      saveDB()
      return ok(casoDetalle(db, caso, u))
    }
  }

  // ── Trazabilidad ──
  if (seg[0] === 'trazabilidad') {
    if (seg[1] === 'buscar') {
      const s = q.get('q') ?? ''
      if (s.trim().length < 2) return ok({ lotes: [], casos: [] })
      const puedeVer = !!u && ROLES_VEN_PACIENTES.includes(u.rol)
      const lotes = db.lotes.filter((l) => contiene(l.codigo, s) || contiene(l.certificado, s) || contiene(l.orden_compra, s)).slice(0, 8)
      const casos = db.casos
        .filter((c) => {
          const pac = db.pacientes.find((p) => p.id === c.paciente_id)
          return contiene(c.codigo, s) || (puedeVer && (contiene(pac?.nombre, s) || pac?.documento.includes(s)))
        })
        .slice(0, 8)
      const mats = idx(db.materiales)
      return ok({
        lotes: lotes.map((l) => ({ id: l.id, codigo: l.codigo, material: mats.get(l.material_id)?.nombre ?? '', certificado: l.certificado, estado: estadoLote(l) })),
        casos: casos.map((c) => ({ id: c.id, codigo: c.codigo, paciente: pacienteView(db.pacientes.find((p) => p.id === c.paciente_id), u).nombre, producto: db.productos.find((p) => p.id === c.producto_id)?.nombre ?? '' })),
      })
    }
    if (seg[1] === 'lote' && seg[2]) {
      const l = db.lotes.find((x) => x.id === seg[2])
      if (!l) return fail('NO_ENCONTRADO', 'Lote no encontrado')
      const usos = db.casos.flatMap((c) =>
        c.registros.flatMap((r) =>
          r.consumos.filter((k) => k.lote_id === l.id).map((k) => {
            const cot = db.cotizaciones.find((x) => x.id === c.cotizacion_id)!
            return {
              caso_id: c.id,
              caso: c.codigo,
              fecha: r.inicio,
              gramos: k.gramos,
              paciente: pacienteView(db.pacientes.find((p) => p.id === c.paciente_id), u),
              producto: db.productos.find((p) => p.id === c.producto_id)?.nombre ?? '',
              cliente: db.clientes.find((x) => x.id === c.cliente_id)?.nombre ?? '',
              institucion: db.instituciones.find((x) => x.id === cot.institucion_id)?.nombre ?? '',
              entregado: esEntregado(c),
            }
          }),
        ),
      )
      const mat = db.materiales.find((m) => m.id === l.material_id)!
      return ok({ lote: { ...l, material: mat.nombre, estado: estadoLote(l) }, usos: usos.sort((a, b) => b.fecha.localeCompare(a.fecha)) })
    }
  }

  // ── Inventario ──
  if (seg[0] === 'inventario') {
    if (seg[1] === 'materiales') return ok(db.materiales.map((m) => materialView(db, m)))
    if (seg[1] === 'lotes' && method === 'GET') {
      const mid = q.get('material_id')
      const est = q.get('estado')
      const s = q.get('search') ?? ''
      const mats = idx(db.materiales)
      const rows = db.lotes
        .filter((l) => (!q.get('id') || l.id === q.get('id')) && (!mid || l.material_id === mid) && (!est || estadoLote(l) === est) && (!s || contiene(l.codigo, s) || contiene(l.certificado, s) || contiene(l.proveedor, s)))
        .sort((a, b) => {
          const ea = estadoLote(a) === 'AGOTADO' ? 1 : 0
          const eb = estadoLote(b) === 'AGOTADO' ? 1 : 0
          return ea - eb || b.recepcion.localeCompare(a.recepcion)
        })
        .map((l) => ({ ...l, material: mats.get(l.material_id)?.nombre ?? '', estado: estadoLote(l), usado_en: db.movimientos.filter((m) => m.lote_id === l.id && m.tipo === 'CONSUMO').length }))
      const p = paginar(rows, q)
      return ok(p.data, p.meta)
    }
    if (seg[1] === 'lotes' && method === 'POST' && !seg[2]) {
      const mat = db.materiales.find((m) => m.id === body?.material_id)
      const gramos = Math.round(Number(body?.gramos ?? 0))
      if (!mat) return fail('VALIDACION', 'Selecciona el material')
      if (!(gramos > 0)) return fail('VALIDACION', 'Los gramos recibidos deben ser mayores a 0')
      if (!body?.certificado) return fail('VALIDACION', 'El número de certificado del proveedor es obligatorio')
      const log = MATERIAL_LOGISTICA[mat.id]!
      const pref = `${log.prefijo}-${hoy.slice(2, 4)}${hoy.slice(5, 7)}-`
      const n = db.lotes.filter((l) => l.codigo.startsWith(pref)).length + 1
      const lote: Lote = {
        id: `lote-n${Date.now()}`,
        codigo: `${pref}${String(n).padStart(2, '0')}`,
        material_id: mat.id,
        proveedor: String(body?.proveedor || mat.proveedor),
        certificado: String(body.certificado),
        orden_compra: String(body?.orden_compra || `OC-${hoy.slice(2, 4)}-${Math.round(Math.random() * 900 + 100)}`),
        recepcion: hoy,
        vencimiento: String(body?.vencimiento || format(addMonths(new Date(), log.vida_meses), 'yyyy-MM-dd')),
        gramos_iniciales: gramos,
        gramos_disponibles: gramos,
        costo_g: costoGramo(mat, anioActual(), db.incremento_anual),
        inspeccion: body?.inspeccion === 'APROBADA' ? 'APROBADA' : 'PENDIENTE',
      }
      db.lotes.push(lote)
      db.movimientos.push({ id: `mov-n${Date.now()}`, fecha: ahora(), tipo: 'ENTRADA', lote_id: lote.id, material_id: mat.id, gramos, caso_id: null, usuario_id: u?.id ?? 'u-pro1', nota: `Recepción ${lote.orden_compra} · inspección ${lote.inspeccion === 'APROBADA' ? 'aprobada' : 'pendiente'}` })
      audit(db, 'Inventario', 'CREATE', `Lote ${lote.codigo} recibido (${gramos} g de ${mat.nombre})`)
      saveDB()
      return ok(lote)
    }
    if (seg[1] === 'lotes' && seg[3] === 'inspeccion' && method === 'POST') {
      const l = db.lotes.find((x) => x.id === seg[2])
      if (!l) return fail('NO_ENCONTRADO', 'Lote no encontrado')
      l.inspeccion = 'APROBADA'
      audit(db, 'Inventario', 'UPDATE', `Lote ${l.codigo}: inspección de recepción aprobada`)
      saveDB()
      return ok(l)
    }
    if (seg[1] === 'movimientos') {
      const mid = q.get('material_id')
      const tipo = q.get('tipo')
      const lotes = idx(db.lotes)
      const mats = idx(db.materiales)
      const usuarios = idx(db.usuarios)
      const casos = idx(db.casos)
      const rows = db.movimientos
        .filter((m) => (!mid || m.material_id === mid) && (!tipo || m.tipo === tipo) && enRango(m.fecha, q))
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
        .map((m) => ({ ...m, lote: lotes.get(m.lote_id)?.codigo ?? '', material: mats.get(m.material_id)?.nombre ?? '', usuario: usuarios.get(m.usuario_id)?.nombre ?? '', caso: m.caso_id ? casos.get(m.caso_id)?.codigo ?? null : null, valor: Math.abs(m.gramos) * (lotes.get(m.lote_id)?.costo_g ?? 0) }))
      const p = paginar(rows, q)
      return ok(p.data, p.meta)
    }
  }

  // ── Equipos ──
  if (seg[0] === 'equipos') {
    if (method === 'GET' && !seg[1]) return ok(db.equipos.map((e) => equipoView(db, e)))
    if (method === 'POST' && !seg[1]) {
      if (!u || !['GERENCIA', 'PRODUCCION', 'CALIDAD'].includes(u.rol)) return fail('NO_AUTORIZADO', 'Solo Gerencia, Producción o Calidad registran equipos')
      const nombre = String(body?.nombre ?? '').trim()
      const tipo = String(body?.tipo ?? '')
      const marca = String(body?.marca ?? '').trim()
      const serie = String(body?.serie ?? '').trim()
      const ubicacion = String(body?.ubicacion ?? '').trim()
      const procesos = (Array.isArray(body?.procesos) ? body.procesos : []).filter((p): p is Etapa => ['DISENO', 'PLANEACION', 'FABRICACION', 'ESTERILIZACION', 'LIBERACION'].includes(String(p)))
      const materiales = (Array.isArray(body?.materiales) ? body.materiales : []).map(String).filter((m) => db.materiales.some((x) => x.id === m))
      const fCal = Number(body?.frecuencia_calibracion_dias)
      const fMan = Number(body?.frecuencia_mantenimiento_dias)
      const uCal = String(body?.ultima_calibracion ?? '')
      const uMan = String(body?.ultimo_mantenimiento ?? '')
      if (nombre.length < 4) return fail('VALIDACION', 'El nombre del equipo es obligatorio')
      if (!(tipo in PREFIJO_EQUIPO)) return fail('VALIDACION', 'Selecciona el tipo de equipo')
      if (!marca) return fail('VALIDACION', 'La marca y modelo son obligatorios')
      if (!serie) return fail('VALIDACION', 'El número de serie es obligatorio')
      if (db.equipos.some((e) => e.serie.toLowerCase() === serie.toLowerCase())) return fail('DUPLICADO', `Ya existe un equipo con la serie ${serie}`)
      if (!ubicacion) return fail('VALIDACION', 'La ubicación es obligatoria')
      if (!procesos.length) return fail('VALIDACION', 'Selecciona al menos un proceso donde se usa')
      if (procesos.includes('FABRICACION') && !materiales.length) return fail('VALIDACION', 'Un equipo de fabricación debe indicar qué materiales procesa')
      if (!(fCal >= 30 && fCal <= 730) || !(fMan >= 30 && fMan <= 730)) return fail('VALIDACION', 'Frecuencias de calibración y mantenimiento inválidas')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(uCal) || uCal > hoy) return fail('VALIDACION', 'Fecha de la última calibración inválida (no puede ser futura)')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(uMan) || uMan > hoy) return fail('VALIDACION', 'Fecha del último mantenimiento inválida (no puede ser futura)')
      const pref = `EQ-${PREFIJO_EQUIPO[tipo]}-`
      const n = Math.max(0, ...db.equipos.filter((e) => e.codigo.startsWith(pref)).map((e) => parseInt(e.codigo.slice(pref.length), 10) || 0)) + 1
      const eq: Equipo = {
        id: `eq-n${Date.now()}`,
        codigo: `${pref}${String(n).padStart(2, '0')}`,
        nombre,
        tipo,
        marca,
        serie,
        ubicacion,
        procesos,
        materiales: procesos.includes('FABRICACION') ? materiales : [],
        frecuencia_calibracion_dias: fCal,
        frecuencia_mantenimiento_dias: fMan,
        certificado_calibracion: String(body?.certificado ?? '').trim() || undefined,
        ultima_calibracion: uCal,
        proxima_calibracion: addDays(uCal, fCal),
        ultimo_mantenimiento: uMan,
        proximo_mantenimiento: addDays(uMan, fMan),
        creado_en: hoy,
      }
      db.equipos.push(eq)
      const v = equipoView(db, eq)
      audit(db, 'Equipos', 'CREATE', `${eq.codigo} ${eq.nombre} registrado (serie ${serie}) · ${v.estado === 'NO_APTO' ? 'bloqueado: ' + v.motivo : 'apto para ' + procesos.map((p) => ETAPA[p].label.toLowerCase()).join(', ')}`)
      saveDB()
      return ok(v)
    }
    const eq = db.equipos.find((e) => e.id === seg[1])
    if (!eq) return fail('NO_ENCONTRADO', 'Equipo no encontrado')
    if (method === 'GET') {
      const usos = db.casos
        .flatMap((c) => c.registros.filter((r) => r.equipo_id === eq.id).map((r) => ({ caso_id: c.id, caso: c.codigo, etapa: r.etapa, fecha: r.fin, ejecuta: db.usuarios.find((x) => x.id === r.ejecuta_id)?.nombre ?? '' })))
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
        .slice(0, 25)
      return ok({ ...equipoView(db, eq), usos })
    }
    if (method === 'POST' && seg[2] === 'calibracion') {
      eq.ultima_calibracion = hoy
      eq.proxima_calibracion = addDays(hoy, frecCalibracion(eq))
      eq.certificado_calibracion = String(body?.certificado ?? 'CAL-' + Date.now().toString().slice(-6))
      audit(db, 'Equipos', 'UPDATE', `${eq.codigo}: calibración registrada (certificado ${eq.certificado_calibracion})`)
      saveDB()
      return ok(equipoView(db, eq))
    }
    if (method === 'POST' && seg[2] === 'mantenimiento') {
      eq.ultimo_mantenimiento = hoy
      eq.proximo_mantenimiento = addDays(hoy, frecMantenimiento(eq))
      audit(db, 'Equipos', 'UPDATE', `${eq.codigo}: mantenimiento preventivo registrado`)
      saveDB()
      return ok(equipoView(db, eq))
    }
  }

  // ── Cartera ──
  if (seg[0] === 'facturas') {
    if (method === 'GET' && !seg[1]) {
      const s = q.get('search') ?? ''
      const est = q.get('estado')
      const cid = q.get('cliente_id')
      const edad = q.get('edad')
      const fcF = filtroCiudad(db, q.get('ciudad'))
      const rows = db.facturas
        .filter(fcF.fac)
        .map((f) => facturaView(db, f))
        .filter((f) => {
          if (est && f.estado !== est) return false
          if (cid && f.cliente_id !== cid) return false
          if (!enMercado(f.cliente.pais, q)) return false
          if (!enRango(f.fecha, q)) return false
          if (edad) {
            const d = f.dias_vencida
            const ok2 = edad === '1-30' ? d >= 1 && d <= 30 : edad === '31-60' ? d > 30 && d <= 60 : edad === '61-90' ? d > 60 && d <= 90 : edad === '90+' ? d > 90 : true
            if (!ok2) return false
          }
          return !s || contiene(f.numero, s) || contiene(f.cliente.nombre, s) || contiene(f.caso.codigo, s)
        })
        .sort((a, b) => Number(a.estado === 'PAGADA') - Number(b.estado === 'PAGADA') || b.dias_vencida - a.dias_vencida || b.fecha.localeCompare(a.fecha))
      const p = paginar(rows, q)
      return ok(p.data, p.meta)
    }
    if (method === 'POST' && seg[2] === 'recaudos') {
      const f = db.facturas.find((x) => x.id === seg[1])
      if (!f) return fail('NO_ENCONTRADO', 'Factura no encontrada')
      // El valor llega en la moneda de la factura (USD para exportación)
      const valorM = f.moneda !== 'COP' ? Math.round(Number(body?.valor ?? 0) * 100) / 100 : Math.round(Number(body?.valor ?? 0))
      const saldoM = saldoMoneda(f)
      if (!(valorM > 0)) return fail('VALIDACION', 'El valor debe ser mayor a 0')
      if (valorM > saldoM) return fail('VALIDACION', `El valor supera el saldo (${fmtMon(saldoM, f.moneda)})`)
      const max = Math.max(7_000, ...db.facturas.flatMap((x) => x.recaudos.map((r) => parseInt(r.recibo.slice(3), 10))))
      f.recaudos.push({ id: `rec-n${Date.now()}`, fecha: hoy, valor_moneda: valorM, valor: Math.round(valorM * f.trm), recibo: `RC-${max + 1}` })
      audit(db, 'Cartera', 'SYNC', `Recibo de caja RC-${max + 1} aplicado a ${f.numero} (${fmtMon(valorM, f.moneda)})`)
      saveDB()
      return ok(facturaView(db, f))
    }
  }

  if (seg[0] === 'cartera' && seg[1] === 'resumen') {
    const fcK = filtroCiudad(db, q.get('ciudad'))
    const fs = db.facturas.filter(fcK.fac).map((f) => facturaView(db, f)).filter((f) => enMercado(f.cliente.pais, q))
    const pend = fs.filter((f) => f.saldo_moneda > 0)
    const buckets = [
      { label: 'Al día', min: -99999, max: 0, color: '#27ae60' },
      { label: '1–30 días', min: 1, max: 30, color: '#7db3e1' },
      { label: '31–60 días', min: 31, max: 60, color: '#f39c12' },
      { label: '61–90 días', min: 61, max: 90, color: '#e67e22' },
      { label: '+90 días', min: 91, max: 99999, color: '#e74c3c' },
    ].map((b) => {
      const sel = pend.filter((f) => (b.max === 0 ? f.dias_vencida === 0 : f.dias_vencida >= b.min && f.dias_vencida <= b.max))
      return { ...b, valor: sel.reduce((s, f) => s + f.saldo, 0), facturas: sel.length }
    })
    const anioIni = `${anioActual()}-01-01`
    const sinFactura = db.casos.filter((c) => esEntregado(c) && !c.factura_id && enMercado(paisDe(db, c.cliente_id), q))
    const usd = pend.filter((f) => f.moneda !== 'COP')
    return ok({
      facturado_anio: fs.filter((f) => f.fecha >= anioIni).reduce((s, f) => s + f.valor, 0),
      recaudado_anio: fs.flatMap((f) => f.recaudos).filter((r) => r.fecha >= anioIni).reduce((s, r) => s + r.valor, 0),
      saldo: pend.reduce((s, f) => s + f.saldo, 0),
      vencido: pend.filter((f) => f.estado === 'VENCIDA').reduce((s, f) => s + f.saldo, 0),
      facturas_pendientes: pend.length,
      saldo_usd: Math.round(sumar(usd, (f) => (f.moneda === 'USD' ? f.saldo_moneda : f.saldo / trmHoy(db)))),
      vencido_usd: Math.round(sumar(usd.filter((f) => f.estado === 'VENCIDA'), (f) => (f.moneda === 'USD' ? f.saldo_moneda : f.saldo / trmHoy(db)))),
      trm_actual: trmHoy(db),
      buckets,
      sin_factura: sinFactura.map((c) => casoView(db, c, u)),
    })
  }

  if (seg[0] === 'siigo' && seg[1] === 'sincronizar' && method === 'POST') {
    const pend = db.casos.filter((c) => esEntregado(c) && !c.factura_id)
    let max = Math.max(...db.facturas.map((f) => parseInt(f.numero.slice(3), 10)), 18_000)
    const creadas: string[] = []
    for (const caso of pend) {
      const cot = db.cotizaciones.find((x) => x.id === caso.cotizacion_id)!
      const fp = cot.forma_pago
      const plazo = fp.includes('90') ? 90 : fp.includes('60') ? 60 : fp.includes('30') ? 30 : 0
      const tasa = tasaHoy(db, cot.moneda)
      const f: Factura = { id: `fac-n${Date.now()}-${caso.id}`, numero: `FE-${++max}`, caso_id: caso.id, cliente_id: caso.cliente_id, fecha: hoy, vence: addDays(hoy, plazo), moneda: cot.moneda, trm: tasa, valor_moneda: cot.total_moneda, valor: cot.total_moneda * tasa, recaudos: [] }
      db.facturas.push(f)
      caso.factura_id = f.id
      creadas.push(f.numero)
      audit(db, 'Integración Siigo', 'SYNC', `Factura ${f.numero} leída de Siigo y vinculada al caso ${caso.codigo}${f.moneda !== 'COP' ? ` (exportación ${fmtMon(f.valor_moneda, f.moneda)}, tasa ${tasa.toLocaleString('es-CO')})` : ''}`)
    }
    saveDB()
    return ok({ vinculadas: creadas.length, facturas: creadas })
  }

  // ── Alertas ──
  if (seg[0] === 'alertas') return ok(alertas(db))

  // ── Dashboard (filtrable por mercado: Colombia / internacional) ──
  if (seg[0] === 'dashboard') {
    const delMercado = (clienteId: string) => enMercado(paisDe(db, clienteId), q)
    const fc = filtroCiudad(db, q.get('ciudad'))
    const cotsM = db.cotizaciones.filter((c) => delMercado(c.cliente_id) && fc.cot(c))
    const facsM = db.facturas.filter((f) => delMercado(f.cliente_id) && fc.fac(f))
    const meses = 12
    const serie: { mes: string; cotizado: number; aprobado: number; facturado: number; recaudado: number; cotizaciones: number; internacional: number }[] = []
    for (let i = meses - 1; i >= 0; i--) {
      const m = format(subMonths(new Date(), i), 'yyyy-MM')
      const cots = cotsM.filter((c) => c.fecha.startsWith(m))
      serie.push({
        mes: m,
        cotizado: cots.reduce((s, c) => s + c.total, 0),
        aprobado: cots.filter((c) => c.estado === 'APROBADA').reduce((s, c) => s + c.total, 0),
        internacional: cots.filter((c) => c.estado === 'APROBADA' && paisDe(db, c.cliente_id) !== 'CO').reduce((s, c) => s + c.total, 0),
        facturado: facsM.filter((f) => f.fecha.startsWith(m)).reduce((s, f) => s + f.valor, 0),
        recaudado: facsM.flatMap((f) => f.recaudos).filter((r) => r.fecha.startsWith(m)).reduce((s, r) => s + r.valor, 0),
        cotizaciones: cots.length,
      })
    }
    const desde = q.get('fecha_desde') ?? `${anioActual()}-01-01`
    const hasta = q.get('fecha_hasta') ?? hoy
    const cots = cotsM.filter((c) => c.fecha >= desde && c.fecha <= hasta)
    const aprob = cots.filter((c) => c.estado === 'APROBADA')
    const decididas = cots.filter((c) => c.estado !== 'COTIZADA').length
    const facs = facsM.filter((f) => f.fecha >= desde && f.fecha <= hasta)
    const porLinea: Record<string, number> = {}
    for (const c of aprob) {
      const l = db.productos.find((p) => p.id === c.items[0]?.producto_id)?.linea ?? 'CRANEAL'
      porLinea[l] = (porLinea[l] ?? 0) + c.total
    }
    const porPais: Record<string, { valor: number; casos: number }> = {}
    for (const c of aprob) {
      const p = paisDe(db, c.cliente_id)
      const e = (porPais[p] ??= { valor: 0, casos: 0 })
      e.valor += c.total
      e.casos++
    }
    const porCliente: Record<string, number> = {}
    for (const c of aprob) porCliente[c.cliente_id] = (porCliente[c.cliente_id] ?? 0) + c.total
    // Sell-out: clientes finales de los distribuidores en Colombia
    const porCuenta: Record<string, number> = {}
    for (const c of aprob) if (c.cuenta_final_id) porCuenta[c.cuenta_final_id] = (porCuenta[c.cuenta_final_id] ?? 0) + c.total
    const fsAll = facsM.map((f) => facturaView(db, f))
    const abiertos = db.casos.filter((c) => !esEntregado(c) && delMercado(c.cliente_id) && fc.caso(c))
    const porEtapa: Record<string, number> = {}
    for (const c of abiertos) porEtapa[c.etapa] = (porEtapa[c.etapa] ?? 0) + 1
    const quejasM = db.quejas.filter((x) => x.estado !== 'CERRADA' && delMercado(x.cliente_id) && fc.queja(x)).map((x) => quejaView(db, x))
    const valorAprob = aprob.reduce((s, c) => s + c.total, 0)
    const valorInt = aprob.filter((c) => paisDe(db, c.cliente_id) !== 'CO').reduce((s, c) => s + c.total, 0)
    return ok({
      kpis: {
        valor_cotizado: cots.reduce((s, c) => s + c.total, 0),
        cotizaciones: cots.length,
        valor_aprobado: valorAprob,
        aprobadas: aprob.length,
        tasa_aprobacion: decididas ? Math.round((aprob.length / decididas) * 100) : 0,
        facturado: facs.reduce((s, f) => s + f.valor, 0),
        recaudado: facsM.flatMap((f) => f.recaudos).filter((r) => r.fecha >= desde && r.fecha <= hasta).reduce((s, r) => s + r.valor, 0),
        cartera: fsAll.reduce((s, f) => s + f.saldo, 0),
        cartera_vencida: fsAll.filter((f) => f.estado === 'VENCIDA').reduce((s, f) => s + f.saldo, 0),
        casos_abiertos: abiertos.length,
        casos_atrasados: abiertos.filter(casoAtrasado).length,
        participacion_int: valorAprob ? Math.round((valorInt / valorAprob) * 100) : 0,
        exportaciones_usd: Math.round(sumar(aprob.filter((c) => c.moneda !== 'COP'), (c) => usdEq(db, c.moneda, c.total_moneda, c.total, c.fecha))),
        paises: Object.keys(porPais).length,
      },
      estados: {
        cotizadas: cots.filter((c) => c.estado === 'COTIZADA').length,
        aprobadas: aprob.length,
        no_aprobadas: cots.filter((c) => c.estado === 'NO_APROBADA').length,
      },
      serie,
      por_linea: Object.entries(porLinea).map(([linea, valor]) => ({ linea, valor })).sort((a, b) => b.valor - a.valor),
      por_pais: Object.entries(porPais).map(([pais, v]) => ({ pais: pais as Pais, ...v })).sort((a, b) => b.valor - a.valor),
      top_clientes: Object.entries(porCliente)
        .map(([id, valor]) => {
          const c = db.clientes.find((x) => x.id === id)
          return { id, nombre: c?.nombre ?? '', pais: c?.pais ?? 'CO', valor }
        })
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 6),
      top_cuentas: Object.entries(porCuenta)
        .map(([id, valor]) => {
          const c = db.clientes.find((x) => x.id === id)
          const vias = Array.from(new Set(aprob.filter((x) => x.cuenta_final_id === id).map((x) => db.clientes.find((k) => k.id === x.cliente_id)?.nombre ?? '')))
          return { id, nombre: c?.nombre ?? '', pais: c?.pais ?? 'CO', valor, via: vias.join(' · ') }
        })
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 6),
      por_etapa: porEtapa,
      quejas: {
        abiertas: quejasM.length,
        vencidas: quejasM.filter((x) => x.sla === 'VENCIDA').length,
        criticas: quejasM.filter((x) => x.severidad === 'CRITICA').length,
        lista: quejasM.sort((a, b) => urgenciaQueja(a) - urgenciaQueja(b) || b.fecha.localeCompare(a.fecha)).slice(0, 5),
      },
      proximas_cirugias: abiertos
        .filter((c) => c.fecha_cirugia && c.fecha_cirugia >= hoy)
        .sort((a, b) => (a.fecha_cirugia ?? '').localeCompare(b.fecha_cirugia ?? ''))
        .slice(0, 6)
        .map((c) => casoView(db, c, u)),
    })
  }

  // ── Reportes ──
  if (seg[0] === 'reportes') {
    const anioQ = q.get('anio') ?? String(anioActual())
    const fc = filtroCiudad(db, q.get('ciudad'))
    const cots = db.cotizaciones.filter((c) => c.fecha.startsWith(anioQ) && enMercado(paisDe(db, c.cliente_id), q) && fc.cot(c))
    const casosAnio = db.casos.filter((c) => c.apertura.startsWith(anioQ) && enMercado(paisDe(db, c.cliente_id), q) && fc.caso(c))
    // Mirada por ciudad (institución donde se opera): conversión, ventas, margen y motivo principal de pérdida
    const instIdxR = new Map(db.instituciones.map((i) => [i.id, i]))
    const cotsPorCiudad: Record<string, Cotizacion[]> = {}
    for (const c of cots) {
      const ci = instIdxR.get(c.institucion_id)?.ciudad
      if (ci) (cotsPorCiudad[ci] ??= []).push(c)
    }
    const porCiudad = Object.entries(cotsPorCiudad).map(([ciudad, rows]) => {
      const aprobC = rows.filter((c) => c.estado === 'APROBADA')
      const dec = rows.filter((c) => c.estado !== 'COTIZADA').length
      const mg = margenDe(db, aprobC)
      const mot = resumenMotivos(rows)
      const top = (key: (c: Cotizacion) => string | null) => {
        const acc: Record<string, number> = {}
        for (const c of aprobC) { const k = key(c); if (k) acc[k] = (acc[k] ?? 0) + c.total }
        return Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => db.clientes.find((x) => x.id === id)?.nombre ?? '')
      }
      return {
        ciudad,
        pais: instIdxR.get(rows[0]!.institucion_id)?.pais ?? 'CO',
        cotizaciones: rows.length,
        aprobadas: aprobC.length,
        tasa: dec ? Math.round((aprobC.length / dec) * 100) : null,
        ventas: mg.ventas,
        margen_pct: mg.pct,
        margen_dist_pct: mg.pct_dist,
        motivo: mot.motivos[0]?.motivo ?? null,
        no_aprobadas: mot.no_aprobadas,
        distribuidores: top((c) => c.cliente_id),
        clientes_finales: top((c) => c.cuenta_final_id),
      }
    }).sort((a, b) => b.ventas - a.ventas)
    // Margen de materiales por producto (consumos reales)
    const porProducto = db.productos.map((p) => {
      const cs = casosAnio.filter((c) => c.producto_id === p.id)
      let ventas = 0
      let costo = 0
      for (const c of cs) {
        ventas += db.cotizaciones.find((x) => x.id === c.cotizacion_id)?.total ?? 0
        for (const r of c.registros) for (const k of r.consumos) costo += k.gramos * (db.lotes.find((l) => l.id === k.lote_id)?.costo_g ?? 0)
      }
      const cotP = cots.filter((c) => c.items[0]?.producto_id === p.id)
      const dec = cotP.filter((c) => c.estado !== 'COTIZADA').length
      return { id: p.id, codigo: p.codigo, nombre: p.nombre, linea: p.linea, casos: cs.length, ventas, costo_materiales: costo, margen: ventas ? Math.round(((ventas - costo) / ventas) * 100) : 0, cotizaciones: cotP.length, tasa: dec ? Math.round((cotP.filter((c) => c.estado === 'APROBADA').length / dec) * 100) : 0 }
    }).filter((r) => r.cotizaciones > 0)
    const conversion = Array.from({ length: 12 }, (_, i) => {
      const m = `${anioQ}-${String(i + 1).padStart(2, '0')}`
      const cm = cots.filter((c) => c.fecha.startsWith(m))
      const dec = cm.filter((c) => c.estado !== 'COTIZADA').length
      return { mes: m, cotizadas: cm.length, aprobadas: cm.filter((c) => c.estado === 'APROBADA').length, no_aprobadas: cm.filter((c) => c.estado === 'NO_APROBADA').length, tasa: dec ? Math.round((cm.filter((c) => c.estado === 'APROBADA').length / dec) * 100) : null }
    })
    // Margen por cliente en cada nivel (casos aprobados del año)
    const aprobAnio = cots.filter((c) => c.estado === 'APROBADA')
    const margenTotal = margenDe(db, aprobAnio)
    const filaMargen = (c: Cliente, rows: Cotizacion[]) => ({ id: c.id, nombre: c.nombre, pais: c.pais, tipo: c.tipo, ...margenDe(db, rows) })
    const margenDistribuidores = db.clientes.filter(esDistribuidor).map((d) => filaMargen(d, aprobAnio.filter((c) => c.cliente_id === d.id))).filter((x) => x.casos > 0).sort((a, b) => b.margen - a.margen)
    const margenFinales = db.clientes.filter((c) => !esDistribuidor(c)).map((k) => ({
      ...filaMargen(k, aprobAnio.filter((c) => c.cuenta_final_id === k.id)),
      via: Array.from(new Set(aprobAnio.filter((c) => c.cuenta_final_id === k.id).map((c) => db.clientes.find((x) => x.id === c.cliente_id)?.nombre ?? ''))).join(' · '),
    })).filter((x) => x.casos > 0).sort((a, b) => b.margen - a.margen)

    // Motivos de no aprobación: global y por distribuidor
    const motivos = resumenMotivos(cots)
    const motivosPorDistribuidor = db.clientes
      .filter(esDistribuidor)
      .map((d) => {
        const r = resumenMotivos(cots.filter((c) => c.cliente_id === d.id))
        const por = Object.fromEntries(r.motivos.map((m) => [m.motivo, m.n])) as Partial<Record<MotivoNoAprobada, number>>
        return { id: d.id, nombre: d.nombre, pais: d.pais, decididas: r.decididas, no_aprobadas: r.no_aprobadas, valor_perdido: r.valor_perdido, tasa_no: r.decididas ? Math.round((r.no_aprobadas / r.decididas) * 100) : 0, por_motivo: por }
      })
      .filter((x) => x.decididas > 0)
      .sort((a, b) => b.no_aprobadas - a.no_aprobadas)
    // Motivos por trimestre (tendencia)
    const motivosTrimestre = [1, 2, 3, 4].map((tq) => {
      const r = resumenMotivos(cots.filter((c) => Math.ceil(parseInt(c.fecha.slice(5, 7), 10) / 3) === tq))
      return { trimestre: `T${tq}`, ...Object.fromEntries(r.motivos.map((m) => [m.motivo, m.n])) }
    })
    const especialistas: Record<string, { casos: number; valor: number }> = {}
    for (const c of cots.filter((x) => x.estado === 'APROBADA')) {
      const e = (especialistas[c.especialista_id] ??= { casos: 0, valor: 0 })
      e.casos++
      e.valor += c.total
    }
    // Tiempos de ciclo (apertura → entrega)
    const ciclos = casosAnio.filter(esEntregado).map((c) => diasEntre(c.apertura, c.registros.find((r) => r.etapa === 'ENTREGADO')!.fin.slice(0, 10)))
    return ok({
      anio: anioQ,
      por_producto: porProducto.sort((a, b) => b.ventas - a.ventas),
      conversion,
      motivos,
      por_ciudad: porCiudad,
      margen_total: margenTotal,
      margen_distribuidores: margenDistribuidores,
      margen_finales: margenFinales,
      motivos_distribuidor: motivosPorDistribuidor,
      motivos_trimestre: motivosTrimestre,
      especialistas: Object.entries(especialistas)
        .map(([id, v]) => {
          const e = db.especialistas.find((x) => x.id === id)
          return { id, nombre: e?.nombre ?? '', especialidad: e?.especialidad ?? '', ...v }
        })
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 8),
      tiempo_ciclo_promedio: ciclos.length ? Math.round(ciclos.reduce((s, d) => s + d, 0) / ciclos.length) : null,
      casos_entregados: ciclos.length,
    })
  }

  return fail('NO_ENCONTRADO', `Ruta no implementada: ${method} /${seg.join('/')}`)
}

export type { Producto }
