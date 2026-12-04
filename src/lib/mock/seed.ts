import { CANAL_QUEJA, LINEA, PAISES, PESO_MOTIVO, SEVERIDAD_QUEJA } from '@/lib/constants'
import { costoGramo, INCREMENTO_ANUAL_DEFAULT, precioEnMoneda, RECARGO_EXPORTACION_DEFAULT, trmReferencia } from '@/lib/pricing'
import { hoyISO } from '@/lib/utils'
import type {
  Auditoria, CanalQueja, Caso, Cliente, Consumo, Cotizacion, DemoDB, Equipo, Especialista, EstadoQueja, Etapa, Factura, Interaccion,
  ItemCotizacion, Linea, Lote, MotivoNoAprobada, Movimiento, Paciente, Pais, Producto, Queja, RegistroEtapa, RegistroSanitario, SeveridadQueja,
  TipoInteraccion, TipoQueja,
} from '@/types'
import { addDays as addDaysFns, addMonths, format, parseISO } from 'date-fns'
import {
  APELLIDOS, APELLIDOS_POR_PAIS, AUTORIZADOS, CIUDADES, CIUDADES_INT, CLIENTES, COSTOS_DISTRIBUIDOR_PCT, MARKUP_CUENTA, MARKUP_DEFAULT, COMPETIDORES_CO, COMPETIDORES_INT, CONTRATO_VENCE_DIAS, DISTRIBUIDORES_CO, DISTRIBUIDORES_SIM, EQUIPOS_BASE,
  ESPECIALIDADES_POR_LINEA, ESPECIALISTAS_INT, INSTITUCIONES, MATERIAL_LOGISTICA, MATERIALES, MEZCLA_PAIS, MEZCLA_PRODUCTOS,
  NOMBRES_AE_F, NOMBRES_AE_M, NOMBRES_F, NOMBRES_M, PESO_EXPORTACION, PERFIL_CO, PRODUCTOS, REGISTROS_BASE, SEGUNDOS, USUARIOS,
} from './catalogo'
import { lineaHabilitada, tasaDe, trmDe } from './reglas'

export const DB_VERSION = 16

// ── PRNG determinístico (mismo seed → mismos datos) ─────────────────────────
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let rnd = mulberry32(2026)
const rint = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)] as T
const chance = (p: number) => rnd() < p
function weighted<T>(pairs: readonly (readonly [T, number])[]): T {
  const total = pairs.reduce((s, [, w]) => s + w, 0)
  let r = rnd() * total
  for (const [v, w] of pairs) {
    r -= w
    if (r <= 0) return v
  }
  return pairs[pairs.length - 1]![0]
}

const addDays = (iso: string, n: number) => format(addDaysFns(parseISO(iso), n), 'yyyy-MM-dd')
const plusMonths = (iso: string, n: number) => format(addMonths(parseISO(iso), n), 'yyyy-MM-dd')
const at = (iso: string, h: number, m = 0) => `${iso}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`
const anio = (iso: string) => parseInt(iso.slice(0, 4), 10)
const isWeekend = (iso: string) => {
  const d = parseISO(iso).getDay()
  return d === 0 || d === 6
}
const diasEntreISO = (a: string, b: string) => Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86_400_000)

function nombrePersona(sexo: 'F' | 'M', pais: Pais = 'CO'): string {
  if (pais === 'AE') return `${pick(sexo === 'F' ? NOMBRES_AE_F : NOMBRES_AE_M)} ${pick(APELLIDOS_POR_PAIS.AE)}`
  const apellidos = pais === 'CO' ? APELLIDOS : APELLIDOS_POR_PAIS[pais]
  const n = sexo === 'F' ? pick(NOMBRES_F) : pick(NOMBRES_M)
  const segundo = chance(0.35) ? ` ${pick(SEGUNDOS.filter((s) => (sexo === 'F' ? /a$/.test(s) : !/a$/.test(s))))}` : ''
  return `${n}${segundo} ${pick(apellidos)} ${pick(apellidos)}`
}

function documentoPaciente(pais: Pais, edad: number, nacimiento: string): string {
  switch (pais) {
    case 'PE': return String(rint(40_000_000, 79_999_999))
    case 'EC': return `${pick(['09', '17', '13'])}${rint(10_000_000, 99_999_999)}`
    case 'DO': return `${pick(['001', '402', '031'])}-${rint(1_000_000, 9_999_999)}-${rint(0, 9)}`
    case 'AE': return `784-${nacimiento.slice(0, 4)}-${rint(1_000_000, 9_999_999)}-${rint(1, 9)}`
    case 'ES': return `${rint(10_000_000, 79_999_999)}${pick(['T', 'R', 'W', 'A', 'G', 'M', 'Y', 'F', 'P', 'D', 'X', 'B'])}`
    default:
      return edad < 18 ? String(rint(1_000_000_000, 1_099_999_999)) : String(chance(0.4) ? rint(10_000_000, 99_999_999) : rint(1_000_000_000, 1_150_000_000))
  }
}

const EDAD_POR_LINEA: Record<string, [number, number]> = {
  CRANEAL: [18, 72], ATM: [25, 65], MANDIBULAR: [30, 70], ORTOGNATICA: [17, 38],
  ORBITA: [20, 60], ORTOPEDIA: [18, 60], BIOMODELO: [12, 60],
}

const CARIBE = new Set(['Barranquilla', 'Cartagena', 'Montería', 'Santa Marta', 'Sincelejo', 'Riohacha', 'Valledupar'])

const DURACION: Record<Etapa, [number, number]> = {
  DISENO: [5, 16], PLANEACION: [4, 24], FABRICACION: [3, 8], ESTERILIZACION: [1, 3], LIBERACION: [1, 2], ENTREGADO: [2, 10],
}
/** Exportación: despacho aéreo + nacionalización en destino */
const DURACION_ENTREGA_INT: [number, number] = [4, 12]

/** Comportamiento de pago por cliente: días de desfase frente al vencimiento y probabilidad de pagar a tiempo */
const PAGO: Record<string, { desfase: [number, number]; prob: number }> = {
  'c-20': { desfase: [-8, 18], prob: 0.92 },
  'c-21': { desfase: [5, 45], prob: 0.7 },
  'c-26': { desfase: [10, 50], prob: 0.6 },
  'c-25': { desfase: [-5, 20], prob: 0.9 },
  'c-08': { desfase: [-5, 20], prob: 0.88 },
  'c-09': { desfase: [10, 55], prob: 0.6 },
}

function equipoPara(etapa: Etapa, materialId: string | null): string | null {
  switch (etapa) {
    case 'DISENO':
    case 'PLANEACION': return 'eq-01'
    case 'FABRICACION':
      if (materialId === 'mat-peek') return pick(['eq-02', 'eq-03'])
      if (materialId === 'mat-pmma') return 'eq-06'
      if (materialId === 'mat-ti') return 'eq-05'
      return 'eq-04'
    case 'ESTERILIZACION': return 'eq-07'
    case 'LIBERACION': return 'eq-08'
    default: return null
  }
}

export function condicionesPara(etapa: Etapa, materialId: string | null, pais: Pais = 'CO', incoterm: string | null = null): string {
  switch (etapa) {
    case 'DISENO': return `Segmentación de TAC (corte ${pick(['0,5', '0,6', '0,625'])} mm) · modelo validado con el especialista`
    case 'PLANEACION': return pais === 'CO' ? 'Planeación virtual aprobada por el especialista (sesión remota)' : `Planeación virtual aprobada por el especialista (sesión remota con ${PAISES[pais].nombre})`
    case 'FABRICACION':
      if (materialId === 'mat-peek') return `Boquilla ${rint(405, 420)} °C · cama 130 °C · cámara ${rint(85, 95)} °C · HR ${rint(32, 45)} %`
      if (materialId === 'mat-pmma') return `Polimerización a ${rint(20, 24)} °C · HR ${rint(40, 55)} % · fraguado ${rint(12, 16)} min`
      if (materialId === 'mat-ti') return `Mecanizado 5 ejes · ${rint(7, 9)}.000 rpm · tolerancia ±0,05 mm`
      return `Capa 50 µm · poscurado UV a 60 °C por ${rint(20, 40)} min`
    case 'ESTERILIZACION': return `Ciclo 134 °C · 2,1 bar · ${rint(18, 20)} min · indicador biológico negativo`
    case 'LIBERACION': {
      const base = `Inspección dimensional conforme (desv. máx. 0,${rint(10, 24)} mm) · empaque íntegro`
      if (pais === 'AE') return `${base} · etiquetado bilingüe inglés/árabe`
      if (pais !== 'CO') return `${base} · etiqueta con registro ${PAISES[pais].autoridad}`
      return base
    }
    case 'ENTREGADO':
      if (pais === 'CO') return 'Acta de entrega firmada por la institución'
      return `Despacho ${pick(['DHL Express', 'FedEx International Priority', 'UPS Worldwide Express'])} · AWB ${rint(1_000_000_000, 9_999_999_999)} · ${incoterm ?? 'CIP'} · factura comercial, certificado de origen, CoA y registro ${PAISES[pais].autoridad}`
  }
}

function personal(etapa: Etapa, pais: Pais): { ejecuta: string; verifica: string } {
  const a = AUTORIZADOS[etapa]
  const ejecuta = etapa === 'ENTREGADO' && pais !== 'CO' ? 'u-int' : pick(a.ejecuta.filter((x) => x !== 'u-int'))
  const opciones = a.verifica.filter((v) => v !== ejecuta)
  return { ejecuta, verifica: pick(opciones.length ? opciones : a.verifica) }
}

const NUM_REGISTRO: Record<Pais, (y: string) => string> = {
  CO: (y) => `INVIMA 20${y}DM-00${rint(20_000, 29_999)}`,
  EC: (y) => `ARCSA-DM-${rint(1000, 9999)}-${y}`,
  PE: () => `DM${rint(10_000, 99_999)}E`,
  DO: (y) => `DIGEMAPS-DM-${y}-${rint(1000, 9999)}`,
  AE: () => `MOHAP MD-${rint(100_000, 999_999)}`,
  ES: (y) => `AEMPS ${rint(1000, 9999)}-PS-${y}`,
}

const PLANTILLAS: Record<TipoInteraccion, { co: string[]; int: string[] }> = {
  VISITA: {
    co: ['Visita a {inst}: presentación de casos recientes al servicio de {esp}.', 'Visita de seguimiento al cliente: cotizaciones abiertas y cirugías programadas.', 'Acompañamiento en cirugía de {linea} en {inst}.'],
    int: ['Viaje comercial a {ciudad}: visita a {inst} y comité con el distribuidor.', 'Acompañamiento en primera cirugía de {linea} en {inst}.'],
  },
  REUNION_VIRTUAL: {
    co: ['Comité mensual: forecast, metas del trimestre y lista de precios {anio}.', 'Planeación virtual de caso con el especialista y el cliente.'],
    int: ['Comité mensual de exportación: forecast, metas y lista USD {anio}.', 'Revisión de documentos de importación y tiempos de despacho a {pais}.', 'Planeación virtual de caso con {esp_nombre} ({pais}).', 'Seguimiento del trámite de registro ante {autoridad}.'],
  },
  LLAMADA: {
    co: ['Seguimiento a cotizaciones pendientes de aprobación.', 'Confirmación de fecha de cirugía y logística de entrega.', 'Gestión de cobro de facturas próximas a vencer.'],
    int: ['Seguimiento a cotizaciones pendientes en {pais}.', 'Confirmación de vuelo y nacionalización del despacho.', 'Gestión de cobro: facturas en USD próximas a vencer.'],
  },
  CORREO: {
    co: ['Envío de lista de precios {anio} y fichas técnicas.', 'Envío de estado de cuenta del mes.'],
    int: ['Envío de lista de exportación {anio} (USD, {incoterm}).', 'Envío de certificado de libre venta y documentos para {autoridad}.', 'Envío de estado de cuenta en USD.'],
  },
  CAPACITACION: {
    co: ['Capacitación a instrumentadores en implantes de {linea}.', 'Taller de planeación virtual para cirujanos del territorio.'],
    int: ['Capacitación remota al equipo del distribuidor en implantes de {linea}.', 'Webinar de planeación virtual para cirujanos de {pais}.'],
  },
  FERIA: {
    co: ['Congreso nacional de cirugía maxilofacial: agenda conjunta con el cliente.'],
    int: ['Feria internacional de dispositivos médicos: agenda conjunta con el distribuidor.', 'Congreso regional de neurocirugía en {ciudad}: stand compartido.'],
  },
}

const PROXIMAS = {
  co: ['Enviar propuesta de casos para el próximo trimestre', 'Visita de seguimiento con el gerente', 'Revisar cartera vencida con tesorería', 'Agendar capacitación a instrumentadores'],
  int: ['Enviar lista de exportación actualizada', 'Confirmar documentos para el próximo despacho', 'Comité mensual de exportación', 'Revisar avance del registro sanitario', 'Planear viaje comercial del próximo trimestre'],
}

/** Descripciones de quejas simuladas por tipo (Colombia / exportación) */
const DESC_QUEJA: Record<TipoQueja, { co: string[]; int: string[] }> = {
  PRODUCTO: {
    co: [
      'El implante requirió ajuste intraoperatorio en el borde temporal; el especialista reporta desviación frente al modelo planeado.',
      'El empaque secundario llegó con el sello comprometido; no se usó el dispositivo y se solicitó reposición.',
      'La tornillería de fijación entregada no corresponde al calibre definido en la planeación.',
      'El cirujano reporta rugosidad en la superficie del implante PEEK al momento de la inspección prequirúrgica.',
    ],
    int: [
      'El especialista reporta que la placa requirió doblado adicional para adaptarse a la anatomía del paciente.',
      'El empaque estéril llegó con humedad en la caja externa tras el tránsito aéreo; se puso en cuarentena.',
      'La guía quirúrgica presentó holgura en el asentamiento sobre el maxilar.',
    ],
  },
  ENTREGA: {
    co: [
      'El implante llegó a la institución el día de la cirugía, después de la hora programada.',
      'La entrega se hizo en una sede diferente de la institución indicada en la cotización.',
      'No se avisó al cliente del despacho; la institución no tenía quién recibiera.',
    ],
    int: [
      'El despacho quedó retenido en la aduana de destino por diferencias en la factura comercial.',
      'El courier entregó tres días después de la fecha comprometida; se reprogramó la cirugía.',
      'La guía aérea no reflejaba el Incoterm acordado y el distribuidor asumió costos de nacionalización.',
    ],
  },
  SERVICIO: {
    co: [
      'La sesión de planeación virtual se demoró más de una semana frente a lo acordado con el especialista.',
      'Los cambios de diseño solicitados no se reflejaron en la versión aprobada.',
    ],
    int: [
      'La planeación virtual se agendó fuera del horario acordado por la diferencia horaria con {pais}.',
      'El distribuidor no recibió a tiempo el informe de planeación para presentarlo al especialista.',
    ],
  },
  DOCUMENTAL: {
    co: [
      'Faltó el certificado de esterilización en la documentación de entrega.',
      'El acta de entrega no incluía el número de lote del material.',
    ],
    int: [
      'El certificado de libre venta enviado estaba vencido para el trámite ante {autoridad}.',
      'El etiquetado no incluía el número de registro sanitario de {pais}.',
      'Faltó el certificado de origen en el paquete de exportación.',
    ],
  },
  FACTURACION: {
    co: [
      'La factura se emitió con un valor diferente al de la cotización aprobada.',
      'El recaudo se aplicó a una factura equivocada en el estado de cuenta.',
    ],
    int: [
      'La factura en USD no coincidía con el valor de la cotización de exportación.',
      'El estado de cuenta en USD mostraba una factura ya pagada como pendiente.',
    ],
  },
}

/** Investigación, causa raíz y acción correctiva típicas por tipo */
const CAUSA_QUEJA: Record<TipoQueja, Record<'co' | 'int', { investigacion: string; causa: string; accion: string }>> = {
  PRODUCTO: {
    co: { investigacion: 'Revisión del batch record, condiciones de fabricación y medición dimensional de la pieza de retención.', causa: 'No se aplicó la compensación de contracción del material en el archivo de impresión.', accion: 'Se actualizó el procedimiento de fabricación y se revalidó la tolerancia con tres piezas de prueba.' },
    int: { investigacion: 'Revisión del batch record, del empaque y de las condiciones de transporte reportadas por el courier.', causa: 'El empaque secundario no estaba calificado para la ruta aérea larga.', accion: 'Se calificó un empaque con barrera de humedad para exportación y se actualizó la instrucción de despacho.' },
  },
  ENTREGA: {
    co: { investigacion: 'Revisión de la programación de despachos frente a la fecha de cirugía.', causa: 'El despacho se programó sin margen frente a la fecha de cirugía.', accion: 'Nueva regla: despacho mínimo 72 h antes de la cirugía y confirmación con la institución.' },
    int: { investigacion: 'Revisión de los documentos de exportación y de la trazabilidad del courier.', causa: 'La factura comercial no incluía la partida arancelaria del dispositivo.', accion: 'Lista de chequeo de documentos de exportación validada por comercio exterior antes de cada despacho.' },
  },
  SERVICIO: {
    co: { investigacion: 'Revisión de la agenda de diseño y de los tiempos de respuesta al especialista.', causa: 'La capacidad de diseño estaba saturada esa semana.', accion: 'Agenda de planeación con cupos reservados por distribuidor.' },
    int: { investigacion: 'Revisión de la agenda de planeación con especialistas del exterior.', causa: 'La agenda no consideraba la zona horaria del especialista.', accion: 'La agenda muestra la hora local del país del especialista y se confirma por correo.' },
  },
  DOCUMENTAL: {
    co: { investigacion: 'Revisión de la plantilla documental de entrega.', causa: 'La plantilla documental estaba desactualizada.', accion: 'Control de versiones de certificados con fecha de vencimiento en el sistema.' },
    int: { investigacion: 'Revisión del expediente regulatorio del país de destino.', causa: 'No había control de vencimiento de los certificados para exportación.', accion: 'Alerta de vencimiento de certificados y registros por país en el sistema.' },
  },
  FACTURACION: {
    co: { investigacion: 'Cruce de la factura de Siigo con la cotización aprobada del caso.', causa: 'La factura se creó manualmente en Siigo sin cruzarla con la cotización.', accion: 'Validación automática cotización ↔ factura por código de caso.' },
    int: { investigacion: 'Cruce de la factura en USD con la cotización de exportación y la TRM aplicada.', causa: 'Se digitó el valor en COP en lugar de USD.', accion: 'Validación automática de moneda y valor contra la cotización de exportación.' },
  },
}

export function generarDB(): DemoDB {
  rnd = mulberry32(2026)
  const hoy = hoyISO()
  const inicio = addDays(hoy, -540)
  const inc = INCREMENTO_ANUAL_DEFAULT
  const recargo = RECARGO_EXPORTACION_DEFAULT

  const productos: Producto[] = PRODUCTOS.map((p) => ({ ...p }))
  const prodById = new Map(productos.map((p) => [p.id, p]))

  // ── TRM mensual simulada (random walk alrededor de la referencia anual) ──
  const trm: Record<string, number> = {}
  {
    const r2 = mulberry32(77)
    let prev = trmReferencia(anio(inicio))
    for (let m = -3; m <= 19; m++) {
      const mes = format(addMonths(parseISO(inicio), m), 'yyyy-MM')
      const base = trmReferencia(parseInt(mes.slice(0, 4), 10))
      prev = Math.round(prev * 0.65 + base * 0.35 + (r2() - 0.5) * 140)
      trm[mes] = prev
    }
  }
  // Tasa EUR/COP: TRM × EUR/USD (≈ 1,08 → 1,15 con ruido), coherente con la referencia anual en euros
  const trm_eur: Record<string, number> = {}
  {
    const r3 = mulberry32(91)
    const meses = Object.keys(trm).sort()
    meses.forEach((mes, i) => {
      const eurusd = 1.08 + 0.07 * (i / Math.max(1, meses.length - 1)) + (r3() - 0.5) * 0.03
      trm_eur[mes] = Math.round(trm[mes]! * eurusd)
    })
  }
  const tasaMoneda = (moneda: 'COP' | 'USD' | 'EUR', fecha: string) => tasaDe({ trm, trm_eur }, moneda, fecha)

  // ── Clientes: los de la fuente (Colombia) y los distribuidores de exportación ────────────────────────────────────
  const clientes: Cliente[] = CLIENTES.map(({ antiguedad_dias, contactos, ...c }) => ({
    ...c,
    plazo_dias: c.id === 'c-07' ? 60 : c.plazo_dias,
    creado_en: addDays(hoy, -antiguedad_dias),
    contrato_vence: CONTRATO_VENCE_DIAS[c.id] !== undefined ? addDays(hoy, CONTRATO_VENCE_DIAS[c.id]!) : null,
    meta_anual: 0,
    contactos: contactos.map((k, i) => ({ ...k, id: `${c.id}-k${i + 1}` })),
    distribuidor_id: null,
  }))
  const cliById = new Map(clientes.map((c) => [c.id, c]))
  const rpDental = cliById.get(DISTRIBUIDORES_CO.rp)!
  const jpTrading = cliById.get(DISTRIBUIDORES_CO.jp)!

  // ── Registros sanitarios por país ──────────────────────────────────────
  const registros: RegistroSanitario[] = REGISTROS_BASE.map((r, i) => {
    const otorgado = r.otorgado_dias === null ? null : addDays(hoy, r.otorgado_dias)
    const vence = r.vence_dias !== undefined ? addDays(hoy, r.vence_dias) : otorgado ? plusMonths(otorgado, 60) : null
    return {
      id: `rs-${i + 1}`,
      pais: r.pais,
      linea: r.linea,
      autoridad: PAISES[r.pais].autoridad,
      numero: otorgado ? NUM_REGISTRO[r.pais](otorgado.slice(2, 4)) : null,
      tramite: otorgado === null,
      otorgado,
      vence,
    }
  })

  // ── Especialistas simulados ────────────────────────────────────────────
  const especialistas: Especialista[] = []
  const especialidades = ['Neurocirugía', 'Neurocirugía', 'Neurocirugía', 'Neurocirugía', 'Cirugía maxilofacial', 'Cirugía maxilofacial', 'Cirugía maxilofacial', 'Cirugía maxilofacial', 'Cirugía maxilofacial', 'Cirugía maxilofacial', 'Cirugía de cabeza y cuello', 'Cirugía plástica', 'Ortopedia y traumatología', 'Neurocirugía', 'Cirugía maxilofacial', 'Cirugía maxilofacial', 'Neurocirugía', 'Cirugía maxilofacial']
  especialidades.forEach((esp, i) => {
    const sexo = chance(0.4) ? 'F' : 'M'
    const n = sexo === 'F' ? pick(NOMBRES_F) : pick(NOMBRES_M)
    const ciudad = weighted(CIUDADES.map((c) => [c.ciudad, c.peso] as const))
    especialistas.push({
      id: `e-${String(i + 1).padStart(2, '0')}`,
      nombre: `${sexo === 'F' ? 'Dra.' : 'Dr.'} ${n} ${pick(APELLIDOS)}`,
      especialidad: esp,
      registro_medico: `RM ${rint(10000, 99999)}-${rint(10, 99)}`,
      ciudad,
      pais: 'CO',
    })
  })
  ESPECIALISTAS_INT.forEach((e, i) => especialistas.push({ ...e, id: `e-${String(i + 31).padStart(2, '0')}` }))

  // ── Equipos con vencimientos relativos a hoy ───────────────────────────
  const equipos: Equipo[] = EQUIPOS_BASE.map((e) => {
    const periodo = e.id === 'eq-07' ? 180 : 365
    const ultima = addDays(hoy, -rint(40, periodo - 40))
    const ultMant = addDays(hoy, -rint(20, 150))
    return {
      ...e,
      ultima_calibracion: ultima,
      proxima_calibracion: addDays(ultima, periodo),
      ultimo_mantenimiento: ultMant,
      proximo_mantenimiento: addDays(ultMant, 180),
    }
  })
  // Casos de alerta para la demo
  const eqSla = equipos.find((e) => e.id === 'eq-04')!
  eqSla.ultima_calibracion = addDays(hoy, -371); eqSla.proxima_calibracion = addDays(hoy, -6)
  const eqBal = equipos.find((e) => e.id === 'eq-09')!
  eqBal.ultima_calibracion = addDays(hoy, -353); eqBal.proxima_calibracion = addDays(hoy, 12)
  const eqCnc = equipos.find((e) => e.id === 'eq-05')!
  eqCnc.ultimo_mantenimiento = addDays(hoy, -172); eqCnc.proximo_mantenimiento = addDays(hoy, 8)

  // ── Cotizaciones ────────────────────────────────────────────────────────
  const pacientes: Paciente[] = []
  const cotizaciones: Cotizacion[] = []
  const seqCot: Record<number, number> = {}
  let pacSeq = 0
  const totalDias = 540

  for (let d = 0; d <= totalDias; d++) {
    const dia = addDays(inicio, d)
    if (isWeekend(dia)) continue
    const crecimiento = 0.85 + 0.35 * (d / totalDias)
    const n = (rnd() < 0.55 * crecimiento ? 1 : 0) + (rnd() < 0.32 * crecimiento ? 1 : 0)
    // Exportación: demanda adicional a la de Colombia que crece con cada mercado abierto
    const activosInt = PESO_EXPORTACION.filter(([p]) => clientes.some((c) => c.pais === p && c.creado_en <= dia))
    const nInt = activosInt.length && rnd() < 0.05 + 0.1 * activosInt.length * (0.6 + 0.4 * (d / totalDias)) ? 1 : 0
    // Demás distribuidores de Colombia: volumen simulado, adicional al libro real de RP Dental
    const simHoy = DISTRIBUIDORES_SIM.filter((s) => cliById.get(s.id)!.creado_en <= dia && rnd() < s.prob[0] + (s.prob[1] - s.prob[0]) * Math.pow(d / totalDias, 1.5))
    for (let k = 0; k < n + nInt + simHoy.length; k++) {
      let cliente: Cliente
      let cuenta: Cliente | null = null
      let ciudadCaso: string
      let lineasSim: Partial<Record<Linea, number>> | undefined
      if (k >= n + nInt) {
        const s = simHoy[k - n - nInt]!
        cliente = cliById.get(s.id)!
        cuenta = cliById.get(weighted(s.cuentas))!
        ciudadCaso = weighted(s.ciudades)
        lineasSim = s.lineas
      } else if (k >= n) {
        const pais = weighted(activosInt)
        cliente = clientes.find((c) => c.pais === pais && c.tipo === 'DISTRIBUIDOR')!
        ciudadCaso = weighted(CIUDADES_INT[pais].map((c) => [c.ciudad, c.peso] as const))
      } else {
        // Colombia (RP Dental): cliente final según su peso real en la fuente y ciudad según dónde cotizó
        const id = weighted(Object.entries(PERFIL_CO).map(([cid, p]) => [cid, p.peso] as const))
        cliente = rpDental
        cuenta = cliById.get(id)!
        ciudadCaso = weighted(PERFIL_CO[id]!.ciudades)
        // Salud Total deja de cotizar en los últimos meses (cliente final que se está perdiendo)
        if (cuenta.id === 'c-05' && d > totalDias * 0.55 && chance(0.7)) continue
      }
      const pais = cliente.pais

      const base = MEZCLA_PAIS[pais] ?? (pais === 'CO' ? MEZCLA_PRODUCTOS : MEZCLA_PRODUCTOS.map(([pid, w]) => [pid, prodById.get(pid)!.linea === 'ORTOGNATICA' ? w * 0.35 : w] as [string, number]))
      const mezcla = base
        .map(([pid, w]) => [pid, w * (lineasSim?.[prodById.get(pid)!.linea] ?? 1)] as [string, number])
        .filter(([pid]) => lineaHabilitada(registros, pais, prodById.get(pid)!.linea, dia))
      if (!mezcla.length) continue
      const producto = prodById.get(weighted(mezcla))!

      const instCiudad = INSTITUCIONES.filter((i) => i.ciudad === ciudadCaso)
      const institucion = instCiudad.length ? pick(instCiudad) : pick(INSTITUCIONES.filter((i) => i.pais === pais))
      const espValidas = ESPECIALIDADES_POR_LINEA[producto.linea] ?? []
      const delPais = especialistas.filter((e) => e.pais === pais)
      const espCandidatos = delPais.filter((e) => espValidas.includes(e.especialidad))
      const espCiudad = espCandidatos.filter((e) => e.ciudad === ciudadCaso)
      const especialista = pick(espCiudad.length && chance(0.75) ? espCiudad : espCandidatos.length ? espCandidatos : delPais)

      // Paciente simulado
      const sexo: 'F' | 'M' = chance(0.5) ? 'F' : 'M'
      const [eMin, eMax] = EDAD_POR_LINEA[producto.linea] ?? [18, 65]
      const edad = rint(eMin, eMax)
      const nac = addDays(hoy, -(edad * 365 + rint(0, 360)))
      const paciente: Paciente = {
        id: `pa-${String(++pacSeq).padStart(4, '0')}`,
        nombre: nombrePersona(sexo, pais),
        documento: documentoPaciente(pais, edad, nac),
        sexo,
        fecha_nacimiento: nac,
        ciudad: ciudadCaso,
        pais,
      }
      pacientes.push(paciente)

      // Ítems con la lista del año en la moneda del cliente
      const anioLista = anio(dia)
      const ext = cliente.moneda !== 'COP'
      const tasa = tasaMoneda(cliente.moneda, dia)
      const item = (p: Producto): ItemCotizacion => {
        const precio_moneda = precioEnMoneda(p, cliente.moneda, anioLista, inc, recargo)
        return { producto_id: p.id, descripcion: p.nombre, cantidad: 1, precio_moneda, precio_unitario: precio_moneda * tasa }
      }
      const items = [item(producto)]
      if (producto.id === 'p-ort-bimax' && chance(0.3)) items.push(item(prodById.get('p-bio')!))
      const subtotal_moneda = items.reduce((s, i) => s + i.precio_moneda * i.cantidad, 0)
      const descuento = chance(0.1) ? pick([5, 10, 13]) : 0
      const total_moneda = ext ? Math.round((subtotal_moneda * (1 - descuento / 100)) / 10) * 10 : Math.round((subtotal_moneda * (1 - descuento / 100)) / 1000) * 1000

      const formaPago =
        cuenta?.tipo === 'PARTICULAR' ? '50% anticipado, 50% contraentrega'
          : pais === 'AE' ? (chance(0.5) ? 'Anticipado 100 % (exportación)' : 'Crédito a 30 días')
            : pais === 'EC' ? 'Crédito a 60 días'
              : pais !== 'CO' ? '50% anticipado, 50% a 60 días'
                // Proporciones de "FORMA DE PAGO" en la fuente
                : weighted([['50% anticipado, 50% a 60 días', 70], ['50% anticipado, 50% contraentrega', 26], ['Pago al finalizar la cirugía', 4]] as const)

      const y = anioLista
      seqCot[y] = (seqCot[y] ?? (y === anio(inicio) ? 300 : 0)) + 1

      cotizaciones.push({
        id: `cot-${cotizaciones.length + 1}`,
        numero: `COT-${String(y).slice(2)}-${String(seqCot[y]).padStart(4, '0')}`,
        fecha: dia,
        cliente_id: cliente.id,
        cuenta_final_id: cuenta?.id ?? null,
        competidor: null,
        // Sell-out del distribuidor con el markup real del pagador (costeo) y sus costos (~36,6 % de la venta)
        precio_cliente: cuenta ? Math.round((total_moneda * tasa * (MARKUP_CUENTA[cuenta.id] ?? MARKUP_DEFAULT) * (0.9 + rnd() * 0.2)) / 100_000) * 100_000 : null,
        costos_distribuidor: null,
        institucion_id: institucion.id,
        especialista_id: especialista.id,
        paciente_id: paciente.id,
        // Colombia: el comercial de la zona acompaña al distribuidor; exportación: la ejecutiva internacional
        comercial_id: pais === 'CO' ? (CARIBE.has(ciudadCaso) ? 'u-com1' : 'u-com2') : cliente.ejecutivo_id,
        items,
        descuento_pct: descuento,
        moneda: cliente.moneda,
        trm: tasa,
        subtotal_moneda,
        total_moneda,
        subtotal: subtotal_moneda * tasa,
        total: total_moneda * tasa,
        lista_anio: anioLista,
        forma_pago: formaPago,
        fecha_cirugia: addDays(dia, rint(20, 60)),
        estado: 'COTIZADA',
        motivo_no_aprobada: null,
        observaciones: null,
        caso_id: null,
        zoho_id: `ZD-${5_812_000_000 + cotizaciones.length * 137}`,
      })
    }
  }

  // ── Motivo de no aprobación: proporción real de la fuente, ajustada por tipo de cliente final y mercado ──
  const motivoNoAprobada = (cot: Cotizacion): { motivo: MotivoNoAprobada; competidor: string | null } => {
    const int = cliById.get(cot.cliente_id)!.pais !== 'CO'
    const tipo = cot.cuenta_final_id ? cliById.get(cot.cuenta_final_id)?.tipo : null
    const w: Record<MotivoNoAprobada, number> = { ...PESO_MOTIVO }
    if (int) Object.assign(w, { AUTORIZACION: 3, PRECIO: 40 })
    if (tipo === 'COMERCIALIZADORA') w.PRECIO *= 1.6
    if (tipo === 'PARTICULAR') { w.PRECIO *= 2.5; w.CX_CANCELADA *= 2; w.AUTORIZACION = 0 }
    if (tipo === 'EPS') w.AUTORIZACION *= 1.4
    const motivo = weighted(Object.entries(w) as [MotivoNoAprobada, number][])
    const competidor = motivo === 'PRECIO' && chance(0.75) ? weighted(int ? COMPETIDORES_INT : COMPETIDORES_CO) : null
    return { motivo, competidor }
  }

  // ── Decisión de cada cotización y apertura de casos ─────────────────────
  const casos: Caso[] = []
  const seqCaso: Record<number, number> = {}
  interface EventoConsumo { fecha: string; caso: Caso; registro: RegistroEtapa; material_id: string; gramos: number }
  const eventos: EventoConsumo[] = []

  for (const cot of cotizaciones) {
    const edadCot = diasEntreISO(cot.fecha, hoy)
    // Comportamiento del cliente en la fuente: tasa de aprobación y cotizaciones que quedan sin respuesta
    const perfil = PERFIL_CO[cot.cuenta_final_id ?? cot.cliente_id] ?? { aprobacion: 0.66, pendiente: 0.12 }
    const decididas = (edadCot < 10 ? 0.17 : edadCot < 40 ? 0.67 : 1) * (1 - perfil.pendiente)
    const [pAprob, pNo] = [decididas * perfil.aprobacion, decididas * (1 - perfil.aprobacion)]
    const r = rnd()
    if (r < pNo) {
      cot.estado = 'NO_APROBADA'
      const mot = motivoNoAprobada(cot)
      cot.motivo_no_aprobada = mot.motivo
      cot.competidor = mot.competidor
      continue
    }
    if (r >= pNo + pAprob) continue
    const aprobacion = addDays(cot.fecha, rint(3, 22))
    if (aprobacion > hoy) continue
    cot.estado = 'APROBADA'

    const cliente = cliById.get(cot.cliente_id)!
    const producto = prodById.get(cot.items[0]!.producto_id)!
    const y = anio(aprobacion)
    seqCaso[y] = (seqCaso[y] ?? (y === anio(inicio) ? 140 : 0)) + 1
    const caso: Caso = {
      id: `caso-${casos.length + 1}`,
      codigo: `INN-${String(y).slice(2)}-${String(seqCaso[y]).padStart(4, '0')}`,
      cotizacion_id: cot.id,
      paciente_id: cot.paciente_id,
      cliente_id: cot.cliente_id,
      producto_id: producto.id,
      apertura: aprobacion,
      fecha_cirugia: null,
      etapa: producto.ruta[0]!,
      responsable_id: pick(['u-dis1', 'u-dis2']),
      registros: [],
      estado_calidad: null,
      nota_calidad: null,
      factura_id: null,
    }
    cot.caso_id = caso.id

    let cursor = aprobacion
    let completo = true
    // Casos recientes que esperan al especialista o a la fecha de cirugía: se detienen en una etapa
    const diasAbierto = diasEntreISO(aprobacion, hoy)
    const detenerEn = diasAbierto <= 80 && chance(0.6) ? rint(1, producto.ruta.length - 1) : -1
    for (const [iEtapa, etapa] of producto.ruta.entries()) {
      const [a, b] = etapa === 'ENTREGADO' && cliente.pais !== 'CO' ? DURACION_ENTREGA_INT : DURACION[etapa]
      const fin = addDays(cursor, rint(a, b))
      if (fin > hoy || iEtapa === detenerEn) {
        caso.etapa = etapa
        completo = false
        break
      }
      const { ejecuta, verifica } = personal(etapa, cliente.pais)
      const registro: RegistroEtapa = {
        etapa,
        inicio: at(cursor, rint(7, 10), pick([0, 15, 30, 45])),
        fin: at(fin, rint(11, 17), pick([0, 15, 30, 45])),
        ejecuta_id: ejecuta,
        verifica_id: verifica,
        equipo_id: equipoPara(etapa, producto.material_id),
        condiciones: condicionesPara(etapa, producto.material_id, cliente.pais, cliente.incoterm),
        consumos: [],
      }
      caso.registros.push(registro)
      if (etapa === 'FABRICACION' && producto.material_id) {
        eventos.push({ fecha: cursor, caso, registro, material_id: producto.material_id, gramos: Math.round(producto.gramos_estimados * (0.92 + rnd() * 0.2)) })
      }
      cursor = fin
    }
    caso.etapa = completo ? 'ENTREGADO' : caso.etapa
    const entrega = caso.registros.find((r2) => r2.etapa === 'ENTREGADO')
    // Casos en curso: la cirugía queda más lejos cuantas más etapas faltan (algunos quedan justos → alerta de atraso)
    const restantes = producto.ruta.length - producto.ruta.indexOf(caso.etapa)
    caso.fecha_cirugia = entrega ? addDays(entrega.fin.slice(0, 10), rint(1, 10)) : addDays(hoy, restantes * 4 + rint(-8, 16) + (cliente.pais !== 'CO' ? 6 : 0))
    cot.fecha_cirugia = caso.fecha_cirugia
    // Estados de calidad ocasionales
    if (chance(0.05)) {
      caso.estado_calidad = pick(['NO_CONFORMIDAD', 'ANOTACION', 'ANOTACION'] as const)
      caso.nota_calidad = {
        NO_CONFORMIDAD: 'Desviación dimensional detectada en inspección; se reprocesó y se liberó conforme.',
        QUEJA: cliente.pais !== 'CO' ? 'El distribuidor reportó retención del despacho en aduana de destino.' : 'El especialista reportó demora en la entrega frente a la fecha de cirugía.',
        ANOTACION: 'Ajuste de diseño solicitado por el especialista después de la planeación.',
      }[caso.estado_calidad]
    }
    casos.push(caso)
  }

  // ── Inventario: lotes y consumos FEFO en orden cronológico ──────────────
  const lotes: Lote[] = []
  const movimientos: Movimiento[] = []
  const seqLote: Record<string, number> = {}

  function crearLote(materialId: string, recepcion: string, gramos: number, opts: Partial<Lote> = {}): Lote {
    const log = MATERIAL_LOGISTICA[materialId]!
    const mat = MATERIALES.find((m) => m.id === materialId)!
    const key = `${log.prefijo}${recepcion.slice(2, 4)}${recepcion.slice(5, 7)}`
    seqLote[key] = (seqLote[key] ?? 0) + 1
    const lote: Lote = {
      id: `lote-${lotes.length + 1}`,
      codigo: `${log.prefijo}-${recepcion.slice(2, 4)}${recepcion.slice(5, 7)}-${String(seqLote[key]).padStart(2, '0')}`,
      material_id: materialId,
      proveedor: mat.proveedor,
      certificado: `CoA-${rint(100000, 999999)}`,
      orden_compra: `OC-${recepcion.slice(2, 4)}-${String(rint(100, 999))}`,
      recepcion,
      vencimiento: plusMonths(recepcion, log.vida_meses),
      gramos_iniciales: gramos,
      gramos_disponibles: gramos,
      costo_g: costoGramo(mat, anio(recepcion), inc),
      inspeccion: 'APROBADA',
      ...opts,
    }
    lotes.push(lote)
    movimientos.push({
      id: `mov-${movimientos.length + 1}`,
      fecha: at(recepcion, rint(8, 11)),
      tipo: 'ENTRADA',
      lote_id: lote.id,
      material_id: materialId,
      gramos,
      caso_id: null,
      usuario_id: 'u-pro1',
      nota: `Recepción ${lote.orden_compra} · inspección ${lote.inspeccion === 'APROBADA' ? 'aprobada' : 'pendiente'}`,
    })
    return lote
  }

  for (const m of MATERIALES) crearLote(m.id, addDays(inicio, -rint(15, 40)), MATERIAL_LOGISTICA[m.id]!.compra_g)
  // Lote de resina próximo a vencer (alerta FEFO)
  crearLote('mat-resbm', addDays(hoy, -345), 6_000, { vencimiento: addDays(hoy, 20) })

  eventos.sort((a, b) => a.fecha.localeCompare(b.fecha))
  for (const ev of eventos) {
    const disponibles = () =>
      lotes
        .filter((l) => l.material_id === ev.material_id && l.inspeccion === 'APROBADA' && l.recepcion <= ev.fecha && l.vencimiento > ev.fecha && l.gramos_disponibles > 0)
        .sort((a, b) => a.vencimiento.localeCompare(b.vencimiento))
    let stock = disponibles().reduce((s, l) => s + l.gramos_disponibles, 0)
    const log = MATERIAL_LOGISTICA[ev.material_id]!
    if (stock < ev.gramos * 2.5) {
      crearLote(ev.material_id, addDays(ev.fecha, -rint(2, 8)), Math.max(log.compra_g, ev.gramos * 3))
      stock = disponibles().reduce((s, l) => s + l.gramos_disponibles, 0)
    }
    let pendiente = ev.gramos
    const consumos: Consumo[] = []
    for (const l of disponibles()) {
      if (pendiente <= 0) break
      const g = Math.min(l.gramos_disponibles, pendiente)
      l.gramos_disponibles -= g
      pendiente -= g
      consumos.push({ lote_id: l.id, gramos: g })
      movimientos.push({
        id: `mov-${movimientos.length + 1}`,
        fecha: ev.registro.inicio,
        tipo: 'CONSUMO',
        lote_id: l.id,
        material_id: ev.material_id,
        gramos: -g,
        caso_id: ev.caso.id,
        usuario_id: ev.registro.ejecuta_id,
        nota: `Consumo caso ${ev.caso.codigo}`,
      })
    }
    ev.registro.consumos = consumos
  }
  // Lote recibido sin inspección (queda bloqueado hasta inspeccionar)
  crearLote('mat-ti', addDays(hoy, -2), 4_000, { inspeccion: 'PENDIENTE' })

  // ── Facturas (lectura simulada de Siigo) y recaudos ─────────────────────
  const facturas: Factura[] = []
  let seqFe = 18_450
  let seqRc = 7_210
  const cotById = new Map(cotizaciones.map((c) => [c.id, c]))
  const casosOrden = [...casos].sort((a, b) => a.apertura.localeCompare(b.apertura))
  for (const caso of casosOrden) {
    const entrega = caso.registros.find((r) => r.etapa === 'ENTREGADO')
    if (!entrega) continue
    const fecha = addDays(entrega.fin.slice(0, 10), rint(0, 12))
    if (fecha > hoy) continue
    const cot = cotById.get(caso.cotizacion_id)!
    const cliente = cliById.get(caso.cliente_id)!
    const fp = cot.forma_pago
    const plazo = fp.includes('90') ? 90 : fp.includes('60') ? 60 : fp.includes('30') ? 30 : 0
    const tasa = tasaMoneda(cot.moneda, fecha)
    const factura: Factura = {
      id: `fac-${facturas.length + 1}`,
      numero: `FE-${++seqFe}`,
      caso_id: caso.id,
      cliente_id: cliente.id,
      fecha,
      vence: addDays(fecha, plazo),
      moneda: cot.moneda,
      trm: tasa,
      valor_moneda: cot.total_moneda,
      valor: cot.total_moneda * tasa,
      recaudos: [],
    }
    const recaudo = (f: string, vm: number) => factura.recaudos.push({ id: `rec-${seqRc}`, fecha: f, valor_moneda: vm, valor: vm * tasa, recibo: `RC-${++seqRc}` })
    // Las facturas antiguas quedan pagadas; la mora se concentra en los últimos meses (cartera realista)
    const antigua = addDays(fecha, 150) < hoy
    const comp = PAGO[cliente.id] ?? { desfase: [-10, 15] as [number, number], prob: 0.85 }
    const total = cot.total_moneda
    if (fp.startsWith('Anticipado')) {
      recaudo(fecha, total)
    } else if (fp.startsWith('50%')) {
      const mitad = cot.moneda === 'USD' ? Math.round(total / 2) : Math.round(total / 2)
      recaudo(fecha, mitad)
      const f2 = fp.includes('contraentrega') ? addDays(fecha, rint(0, 6)) : addDays(factura.vence, rint(comp.desfase[0], comp.desfase[1]))
      if (f2 <= hoy && (antigua || chance(comp.prob))) recaudo(f2, total - mitad)
    } else {
      const f = addDays(factura.vence, rint(comp.desfase[0], comp.desfase[1]))
      if (f <= hoy && (antigua || chance(comp.prob))) recaudo(f, total)
    }
    caso.factura_id = factura.id
    facturas.push(factura)
  }

  // ── Meta anual por cliente (en su moneda) ──────────────────────────────
  const hace12 = addDays(hoy, -365)
  for (const c of clientes) {
    if (c.tipo !== 'DISTRIBUIDOR') continue
    const aprob = cotizaciones.filter((x) => x.cliente_id === c.id && x.estado === 'APROBADA')
    const antig = Math.max(60, diasEntreISO(c.creado_en, hoy))
    const v12 = aprob.filter((x) => x.fecha >= hace12).reduce((s, x) => s + x.total_moneda, 0)
    const anualizado = antig < 365 ? (v12 * 365) / antig : v12
    const factor = c.id === DISTRIBUIDORES_CO.jp ? 1.25 : c.pais === 'AE' ? 0.95 : 1.05 + rnd() * 0.12
    const paso = c.moneda !== 'COP' ? 5_000 : 10_000_000
    c.meta_anual = Math.max(paso, Math.round((anualizado * factor) / paso) * paso)
  }

  // ── Relación con el cliente: interacciones ─────────────────────────────
  const interacciones: Interaccion[] = []
  for (const c of clientes) {
    // El equipo comercial se relaciona con los distribuidores (a los clientes finales los atiende el distribuidor)
    if (c.tipo !== 'DISTRIBUIDOR') continue
    const int = c.pais !== 'CO'
    const insts = INSTITUCIONES.filter((i) => i.pais === c.pais)
    const esps = especialistas.filter((e) => e.pais === c.pais)
    const lineas = Array.from(new Set(registros.filter((r) => r.pais === c.pais && !r.tramite).map((r) => r.linea)))
    const tramite = registros.find((r) => r.pais === c.pais && r.tramite)
    // Caribe Ortho: sin contacto en las últimas semanas (alerta de seguimiento)
    const hasta = c.id === 'c-09' ? addDays(hoy, -46) : hoy
    let cursor = addDays(c.creado_en > inicio ? c.creado_en : inicio, rint(2, 12))
    const tipos: [TipoInteraccion, number][] = int
      ? [['REUNION_VIRTUAL', 40], ['CORREO', 18], ['LLAMADA', 20], ['VISITA', 10], ['CAPACITACION', 8], ['FERIA', 4]]
      : [['VISITA', 34], ['LLAMADA', 30], ['CORREO', 14], ['REUNION_VIRTUAL', 10], ['CAPACITACION', 9], ['FERIA', 3]]
    while (cursor <= hasta) {
      if (!isWeekend(cursor)) {
        const tipo = weighted(tipos)
        const plantilla = pick(PLANTILLAS[tipo][int ? 'int' : 'co'])
        const resumen = plantilla
          .replace('{inst}', pick(insts)?.nombre ?? 'la institución')
          .replace('{esp}', pick(['neurocirugía', 'cirugía maxilofacial']))
          .replace('{esp_nombre}', pick(esps)?.nombre ?? 'el especialista')
          .replace('{linea}', LINEA[pick<Linea>(lineas.length ? lineas : ['CRANEAL'])].label.toLowerCase())
          .replace('{anio}', cursor.slice(0, 4))
          .replace('{pais}', PAISES[c.pais].nombre)
          .replace('{ciudad}', c.ciudad)
          .replace('{incoterm}', c.incoterm ?? 'CIP')
          .replace('{autoridad}', tramite ? `${tramite.autoridad} (${LINEA[tramite.linea].label.toLowerCase()})` : PAISES[c.pais].autoridad)
        interacciones.push({
          id: `int-${interacciones.length + 1}`,
          cliente_id: c.id,
          fecha: at(cursor, rint(8, 17), pick([0, 15, 30, 45])),
          tipo,
          usuario_id: tipo === 'VISITA' && chance(0.25) ? 'u-ger' : c.ejecutivo_id,
          resumen,
          proxima_accion: null,
          proxima_fecha: null,
        })
      }
      // Cadencia de contacto proporcional al tamaño del cliente
      cursor = addDays(cursor, int ? rint(7, 18) : c.id === DISTRIBUIDORES_CO.rp ? rint(3, 7) : rint(5, 11))
    }
    const ultima = [...interacciones].reverse().find((x) => x.cliente_id === c.id)
    if (ultima) {
      ultima.proxima_accion = pick(PROXIMAS[int ? 'int' : 'co'])
      ultima.proxima_fecha = c.id === 'c-09' ? addDays(hoy, -30) : addDays(hoy, rint(2, 18))
    }
  }
  interacciones.sort((a, b) => b.fecha.localeCompare(a.fecha))

  // ── Quejas y reclamos ──────────────────────────────────────────────────
  const quejas: Queja[] = []
  {
    const seqQ: Record<string, number> = {}
    const cotIdx = new Map(cotizaciones.map((c) => [c.id, c]))
    const espIdx = new Map(especialistas.map((e) => [e.id, e]))
    const instIdx = new Map(INSTITUCIONES.map((i) => [i.id, i]))

    const cuentaDeCaso = (caso: Caso | null) => (caso ? cliById.get(cotIdx.get(caso.cotizacion_id)?.cuenta_final_id ?? '') ?? null : null)
    const crearQueja = (
      cli: Cliente,
      caso: Caso | null,
      fecha: string,
      tipo: TipoQueja,
      opts: { severidad?: SeveridadQueja; hasta?: EstadoQueja; evento?: boolean; sinReporte?: boolean; demoraAcuse?: number } = {},
    ) => {
      const int = cli.pais !== 'CO'
      const severidad: SeveridadQueja = opts.severidad ?? (tipo === 'PRODUCTO' ? weighted<SeveridadQueja>([['CRITICA', 12], ['MAYOR', 45], ['MENOR', 43]]) : weighted<SeveridadQueja>([['MAYOR', 30], ['MENOR', 70]]))
      const evento = opts.evento ?? (tipo === 'PRODUCTO' && severidad === 'CRITICA')
      const canal: CanalQueja =
        tipo === 'PRODUCTO' ? weighted<CanalQueja>([['ESPECIALISTA', 50], ['DISTRIBUIDOR', 30], ['INSTITUCION', 20]])
          : tipo === 'SERVICIO' ? weighted<CanalQueja>([['ESPECIALISTA', 60], ['DISTRIBUIDOR', 40]])
            : cuentaDeCaso(caso)?.tipo === 'PARTICULAR' ? 'PACIENTE' : weighted<CanalQueja>([['DISTRIBUIDOR', 80], ['INSTITUCION', 20]])
      const cot = caso ? cotIdx.get(caso.cotizacion_id) : undefined
      const reportado =
        canal === 'ESPECIALISTA' ? espIdx.get(cot?.especialista_id ?? '')?.nombre ?? 'Especialista tratante'
          : canal === 'INSTITUCION' ? instIdx.get(cot?.institucion_id ?? '')?.nombre ?? 'Institución'
            : canal === 'PACIENTE' ? 'Paciente (vía ejecutivo comercial)'
              : cli.contactos.find((k) => k.principal)?.nombre ?? cli.contacto
      const plantilla = pick(DESC_QUEJA[tipo][int ? 'int' : 'co'])
      const descripcion = plantilla.replace('{autoridad}', PAISES[cli.pais].autoridad).replace('{pais}', PAISES[cli.pais].nombre)
      const responsable = tipo === 'PRODUCTO' || tipo === 'DOCUMENTAL' ? 'u-cal' : tipo === 'ENTREGA' ? (int ? 'u-int' : 'u-pro1') : tipo === 'SERVICIO' ? 'u-dis1' : 'u-car'
      const y = fecha.slice(2, 4)
      seqQ[y] = (seqQ[y] ?? 0) + 1

      const q: Queja = {
        id: `qj-${quejas.length + 1}`,
        codigo: `QJ-${y}-${String(seqQ[y]).padStart(3, '0')}`,
        fecha,
        cliente_id: cli.id,
        caso_id: caso?.id ?? null,
        canal,
        reportado_por: reportado,
        tipo,
        severidad,
        descripcion,
        responsable_id: responsable,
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
        seguimientos: [{ fecha: at(fecha, rint(8, 11), pick([0, 15, 30, 45])), usuario_id: cli.ejecutivo_id, estado: 'RECIBIDA', nota: `Queja recibida de ${reportado} (${CANAL_QUEJA[canal].toLowerCase()})${caso ? ` sobre el caso ${caso.codigo}` : ''}.` }],
      }

      // Ciclo de vida: la mayoría se cierra dentro del plazo; algunas se demoran
      const plazo = SEVERIDAD_QUEJA[severidad].plazo
      const tarde = chance(0.25)
      const fAcuse = addDays(fecha, opts.demoraAcuse ?? rint(0, 2))
      const fInv = addDays(fAcuse, tarde ? rint(12, 22) : rint(3, Math.max(4, Math.round(plazo * 0.4))))
      const fCierre = addDays(fInv, tarde ? rint(10, 20) : rint(3, Math.max(4, Math.round(plazo * 0.4))))
      const orden: EstadoQueja[] = ['RECIBIDA', 'EN_INVESTIGACION', 'ACCION_CORRECTIVA', 'CERRADA']
      const tope = opts.hasta ? orden.indexOf(opts.hasta) : 3
      const cfg = CAUSA_QUEJA[tipo][int ? 'int' : 'co']

      if (fAcuse <= hoy && tope >= 1) {
        q.estado = 'EN_INVESTIGACION'
        q.acuse_fecha = fAcuse
        q.seguimientos.push({ fecha: at(fAcuse, rint(9, 16), pick([0, 30])), usuario_id: responsable, estado: 'EN_INVESTIGACION', nota: `Acuse de recibo enviado a ${reportado}. Se inicia la investigación${caso ? ' revisando el batch record del caso' : ''}.` })
        if (evento && !opts.sinReporte) {
          const fRep = addDays(fAcuse, 1)
          q.reporte_autoridad = { autoridad: PAISES[cli.pais].autoridad, numero: `${PAISES[cli.pais].autoridad}-TV-${y}-${rint(1000, 9999)}`, fecha: fRep }
          q.seguimientos.push({ fecha: at(fRep, rint(9, 16)), usuario_id: 'u-cal', estado: 'EN_INVESTIGACION', nota: `Posible evento adverso reportado a ${PAISES[cli.pais].autoridad} (tecnovigilancia).` })
        }
      }
      if (q.estado === 'EN_INVESTIGACION' && fInv <= hoy && tope >= 2) {
        q.estado = 'ACCION_CORRECTIVA'
        q.investigacion = cfg.investigacion
        q.causa_raiz = cfg.causa
        q.capa = `CAPA-${fInv.slice(2, 4)}-${String(rint(10, 99)).padStart(3, '0')}`
        q.seguimientos.push({ fecha: at(fInv, rint(9, 16), pick([0, 30])), usuario_id: responsable, estado: 'ACCION_CORRECTIVA', nota: `Causa raíz identificada. Se abre ${q.capa}.` })
      }
      if (q.estado === 'ACCION_CORRECTIVA' && fCierre <= hoy && tope >= 3) {
        q.estado = 'CERRADA'
        q.accion_correctiva = cfg.accion
        q.respuesta_cliente = int ? `Se envió a ${reportado} el informe de investigación y la acción tomada; se revisará en el comité de exportación.` : `Se informó a ${reportado} la causa y la acción tomada; seguimiento en el próximo comité con el cliente.`
        q.satisfaccion = weighted<number>([[5, 38], [4, 36], [3, 16], [2, 7], [1, 3]])
        q.cierre_fecha = fCierre
        q.seguimientos.push({ fecha: at(fCierre, rint(9, 16), pick([0, 30])), usuario_id: 'u-cal', estado: 'CERRADA', nota: `Queja cerrada. Satisfacción del cliente: ${q.satisfaccion}/5.` })
      }
      quejas.push(q)
      return q
    }

    // Quejas sobre casos entregados (más frecuentes en exportación por logística y documentos)
    const entregados = casos.filter((k) => k.registros.some((r) => r.etapa === 'ENTREGADO')).sort((a, b) => a.apertura.localeCompare(b.apertura))
    for (const k of entregados) {
      const cli = cliById.get(k.cliente_id)!
      const prob = cli.pais === 'DO' ? 0.22 : cli.pais !== 'CO' ? 0.11 : cuentaDeCaso(k)?.id === 'c-05' ? 0.13 : 0.06
      if (!chance(prob)) continue
      const fecha = addDays(k.registros.find((r) => r.etapa === 'ENTREGADO')!.fin.slice(0, 10), rint(1, 20))
      if (fecha > addDays(hoy, -14)) continue
      const tipo = weighted<TipoQueja>(cli.pais !== 'CO'
        ? [['ENTREGA', 35], ['DOCUMENTAL', 25], ['PRODUCTO', 18], ['SERVICIO', 10], ['FACTURACION', 12]]
        : [['PRODUCTO', 30], ['ENTREGA', 28], ['SERVICIO', 22], ['DOCUMENTAL', 8], ['FACTURACION', 12]])
      crearQueja(cli, k, fecha, tipo)
    }

    // Casos recientes que la demo necesita mostrar (alertas de calidad y del 360)
    // Caso más reciente de un distribuidor (o de uno de sus clientes finales, si se indica)
    const ultimoCaso = (cid: string, linea?: Linea, cuentaId?: string) => {
      const del = entregados.filter((k) => k.cliente_id === cid && (!cuentaId || cuentaDeCaso(k)?.id === cuentaId))
      return del.filter((k) => !linea || prodById.get(k.producto_id)!.linea === linea).pop() ?? del.pop() ?? null
    }
    const { rp, jp } = DISTRIBUIDORES_CO
    crearQueja(cliById.get('c-09')!, ultimoCaso('c-09'), addDays(hoy, -38), 'ENTREGA', { severidad: 'MAYOR', hasta: 'EN_INVESTIGACION' })
    crearQueja(rpDental, ultimoCaso(rp, 'CRANEAL', 'c-02'), addDays(hoy, -6), 'PRODUCTO', { severidad: 'CRITICA', evento: true, hasta: 'EN_INVESTIGACION', sinReporte: true })
    crearQueja(cliById.get('c-10')!, ultimoCaso('c-10'), addDays(hoy, -4), 'DOCUMENTAL', { severidad: 'MENOR', hasta: 'RECIBIDA' })
    crearQueja(rpDental, ultimoCaso(rp, undefined, 'c-05'), addDays(hoy, -12), 'SERVICIO', { severidad: 'MAYOR', hasta: 'ACCION_CORRECTIVA', demoraAcuse: 1 })
    crearQueja(jpTrading, ultimoCaso(jp), addDays(hoy, -19), 'ENTREGA', { severidad: 'MAYOR', hasta: 'EN_INVESTIGACION', demoraAcuse: 4 })
    crearQueja(rpDental, ultimoCaso(rp, undefined, 'c-01'), addDays(hoy, -1), 'FACTURACION', { severidad: 'MENOR', hasta: 'RECIBIDA' })
    crearQueja(cliById.get('c-08')!, ultimoCaso('c-08'), addDays(hoy, -9), 'ENTREGA', { severidad: 'MENOR', hasta: 'ACCION_CORRECTIVA', demoraAcuse: 0 })

    // Numeración en orden cronológico
    quejas.sort((a, b) => a.fecha.localeCompare(b.fecha))
    const seqY: Record<string, number> = {}
    for (const q of quejas) {
      const y = q.fecha.slice(2, 4)
      seqY[y] = (seqY[y] ?? 0) + 1
      q.codigo = `QJ-${y}-${String(seqY[y]).padStart(3, '0')}`
    }
  }

  for (const c of cotizaciones) if (c.precio_cliente) c.costos_distribuidor = Math.round((c.precio_cliente * (COSTOS_DISTRIBUIDOR_PCT - 0.04 + rnd() * 0.08)) / 1000) * 1000

  // ── Cliente final → distribuidor principal (por valor cotizado, con más peso a lo aprobado) ──
  for (const c of clientes) {
    if (c.tipo === 'DISTRIBUIDOR') continue
    const porDist: Record<string, number> = {}
    for (const x of cotizaciones) if (x.cuenta_final_id === c.id) porDist[x.cliente_id] = (porDist[x.cliente_id] ?? 0) + x.total + (x.estado === 'APROBADA' ? x.total : 0)
    c.distribuidor_id = Object.entries(porDist).sort((a, b) => b[1] - a[1])[0]?.[0] ?? DISTRIBUIDORES_CO.rp
  }

  // ── Bitácora reciente ──────────────────────────────────────────────────
  const auditoria: Auditoria[] = []
  const desde = addDays(hoy, -30)
  const pacById = new Map(pacientes.map((p) => [p.id, p]))
  for (const c of cotizaciones) {
    if (c.fecha >= desde) auditoria.push({ id: `aud-${auditoria.length + 1}`, fecha: at(c.fecha, rint(8, 17), rint(0, 59)), usuario_id: c.comercial_id, modulo: 'Cotizaciones', accion: 'CREATE', detalle: `Cotización ${c.numero} creada desde Zoho (${c.zoho_id})${c.moneda !== 'COP' ? ` · ${c.moneda} a tasa ${c.trm.toLocaleString('es-CO')}` : ''}` })
  }
  for (const caso of casos) {
    if (caso.apertura >= desde) auditoria.push({ id: `aud-${auditoria.length + 1}`, fecha: at(caso.apertura, rint(8, 17), rint(0, 59)), usuario_id: 'u-com1', modulo: 'Casos', accion: 'CREATE', detalle: `Caso ${caso.codigo} abierto (paciente ${pacById.get(caso.paciente_id)?.documento ?? ''})` })
    for (const r of caso.registros) {
      if (r.fin.slice(0, 10) >= desde) auditoria.push({ id: `aud-${auditoria.length + 1}`, fecha: r.fin, usuario_id: r.ejecuta_id, modulo: 'Producción', accion: 'UPDATE', detalle: `${caso.codigo}: etapa ${r.etapa.toLowerCase()} completada` })
    }
  }
  for (const f of facturas) {
    if (f.fecha >= desde) auditoria.push({ id: `aud-${auditoria.length + 1}`, fecha: at(f.fecha, 6, 0), usuario_id: 'u-car', modulo: 'Integración Siigo', accion: 'SYNC', detalle: `Factura ${f.numero} leída de Siigo y vinculada al caso` })
  }
  for (const x of interacciones) {
    if (x.fecha.slice(0, 10) >= desde) auditoria.push({ id: `aud-${auditoria.length + 1}`, fecha: x.fecha, usuario_id: x.usuario_id, modulo: 'Clientes', accion: 'CREATE', detalle: `Interacción con ${cliById.get(x.cliente_id)?.nombre ?? ''} registrada` })
  }
  for (const q of quejas) {
    for (const s of q.seguimientos) if (s.fecha.slice(0, 10) >= desde) auditoria.push({ id: `aud-${auditoria.length + 1}`, fecha: s.fecha, usuario_id: s.usuario_id, modulo: 'Calidad', accion: s.estado === 'RECIBIDA' ? 'CREATE' : 'UPDATE', detalle: `${q.codigo}: ${s.nota}` })
  }
  auditoria.sort((a, b) => b.fecha.localeCompare(a.fecha))

  return {
    version: DB_VERSION,
    generado_en: new Date().toISOString(),
    incremento_anual: inc,
    recargo_exportacion: recargo,
    trm,
    trm_eur,
    usuarios: USUARIOS,
    clientes,
    instituciones: INSTITUCIONES,
    especialistas,
    pacientes,
    productos,
    cotizaciones,
    casos,
    materiales: MATERIALES,
    lotes,
    movimientos,
    equipos,
    facturas,
    interacciones,
    registros_sanitarios: registros,
    quejas,
    auditoria,
  }
}
