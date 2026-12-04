// ── Respuestas de la API (mismo contrato que C3) ────────────────────────────
export interface Meta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export type ApiResponse<T> =
  | { ok: true; data: T; meta?: Meta }
  | { ok: false; error: { code: string; message: string } }

// ── Seguridad ────────────────────────────────────────────────────────────────
export type Rol = 'GERENCIA' | 'COMERCIAL' | 'PRODUCCION' | 'CALIDAD' | 'CARTERA'

export interface Usuario {
  id: string
  nombre: string
  email: string
  rol: Rol
  cargo: string
}

// ── Mercados ─────────────────────────────────────────────────────────────────
/** Colombia + mercados de exportación (Perú, Ecuador, República Dominicana, Emiratos Árabes Unidos, España) */
export type Pais = 'CO' | 'PE' | 'EC' | 'DO' | 'AE' | 'ES'
export type Moneda = 'COP' | 'USD' | 'EUR'

// ── Terceros ─────────────────────────────────────────────────────────────────
/** DISTRIBUIDOR = cliente directo de Innmetec (le compra y le paga). Los demás son clientes finales de los distribuidores. */
export type TipoCliente = 'DISTRIBUIDOR' | 'IPS' | 'EPS' | 'COMERCIALIZADORA' | 'PARTICULAR'

export interface Contacto {
  id: string
  nombre: string
  cargo: string
  email: string
  telefono: string
  principal: boolean
}

export interface Cliente {
  id: string
  nombre: string
  tipo: TipoCliente
  /** Identificación fiscal del país (NIT, RUC, RNC, TRN) */
  nit: string
  pais: Pais
  ciudad: string
  departamento: string
  /** Moneda de facturación y de la cuenta (cupo, meta, saldo) */
  moneda: Moneda
  plazo_dias: number
  /** Cupo de crédito en la moneda del cliente */
  cupo: number
  /** Meta comercial del año en curso, en la moneda del cliente */
  meta_anual: number
  territorio: string
  exclusivo: boolean
  incoterm: string | null
  contrato_vence: string | null
  ejecutivo_id: string
  contacto: string
  telefono: string
  email: string
  contactos: Contacto[]
  /** Solo clientes finales: distribuidor por el que más compra (se recalcula con las cotizaciones) */
  distribuidor_id: string | null
  creado_en: string
}

export interface Institucion {
  id: string
  nombre: string
  ciudad: string
  pais: Pais
}

export interface Especialista {
  id: string
  nombre: string
  especialidad: string
  registro_medico: string
  ciudad: string
  pais: Pais
}

export interface Paciente {
  id: string
  nombre: string
  documento: string
  sexo: 'F' | 'M'
  fecha_nacimiento: string
  ciudad: string
  pais: Pais
}

// ── Relación con el cliente (CRM 360) ───────────────────────────────────────
export type TipoInteraccion = 'VISITA' | 'REUNION_VIRTUAL' | 'LLAMADA' | 'CORREO' | 'CAPACITACION' | 'FERIA'

export interface Interaccion {
  id: string
  cliente_id: string
  fecha: string
  tipo: TipoInteraccion
  usuario_id: string
  resumen: string
  proxima_accion: string | null
  proxima_fecha: string | null
}

// ── Asuntos regulatorios por país ───────────────────────────────────────────
export interface RegistroSanitario {
  id: string
  pais: Pais
  linea: Linea
  autoridad: string
  numero: string | null
  /** true = radicado, aún sin aprobar. VIGENTE / POR_VENCER / VENCIDO se calculan por fecha. */
  tramite: boolean
  otorgado: string | null
  vence: string | null
}

// ── Catálogo y precios ───────────────────────────────────────────────────────
export type Linea = 'CRANEAL' | 'ATM' | 'MANDIBULAR' | 'ORTOGNATICA' | 'ORBITA' | 'ORTOPEDIA' | 'BIOMODELO'

export interface Producto {
  id: string
  codigo: string
  paquete: string
  nombre: string
  linea: Linea
  material_id: string | null
  gramos_estimados: number
  /** Precio Innmetec en el año de la fuente (COP enteros) */
  precio_fuente: number
  /** Año del precio de la fuente */
  anio_fuente: number
  ruta: Etapa[]
  activo: boolean
}

// ── Cotizaciones ─────────────────────────────────────────────────────────────
export type EstadoCotizacion = 'COTIZADA' | 'APROBADA' | 'NO_APROBADA'

export interface ItemCotizacion {
  producto_id: string
  descripcion: string
  cantidad: number
  /** Equivalente en COP (para consolidar) */
  precio_unitario: number
  /** Precio en la moneda de la cotización */
  precio_moneda: number
}

/** Motivos de no aprobación (taxonomía tomada de la hoja de seguimiento "No aprobados") */
export type MotivoNoAprobada = 'PRECIO' | 'CX_CANCELADA' | 'AUTORIZACION' | 'SIN_RESPUESTA'

export interface Cotizacion {
  id: string
  numero: string
  fecha: string
  /** Distribuidor al que Innmetec cotiza y factura */
  cliente_id: string
  /** Cliente final del distribuidor (EPS, IPS, comercializadora o particular); null en exportación */
  cuenta_final_id: string | null
  institucion_id: string
  especialista_id: string
  paciente_id: string
  comercial_id: string
  items: ItemCotizacion[]
  descuento_pct: number
  /** Valores consolidados en COP (USD × TRM del día de la cotización) */
  subtotal: number
  total: number
  moneda: Moneda
  trm: number
  subtotal_moneda: number
  total_moneda: number
  lista_anio: number
  forma_pago: string
  fecha_cirugia: string | null
  estado: EstadoCotizacion
  motivo_no_aprobada: MotivoNoAprobada | null
  /** Proveedor al que se adjudicó el caso (si se conoce) */
  competidor: string | null
  /** Sell-out (COP): precio que el distribuidor le cotiza al cliente final y sus costos (honorarios, comisiones, logística…) */
  precio_cliente: number | null
  costos_distribuidor: number | null
  observaciones: string | null
  caso_id: string | null
  zoho_id: string
}

// ── Casos y producción ───────────────────────────────────────────────────────
export type Etapa =
  | 'DISENO'
  | 'PLANEACION'
  | 'FABRICACION'
  | 'ESTERILIZACION'
  | 'LIBERACION'
  | 'ENTREGADO'

export interface Consumo {
  lote_id: string
  gramos: number
}

export interface RegistroEtapa {
  etapa: Etapa
  inicio: string
  fin: string
  ejecuta_id: string
  verifica_id: string
  equipo_id: string | null
  condiciones: string
  consumos: Consumo[]
}

export type EstadoCalidad = 'NO_CONFORMIDAD' | 'QUEJA' | 'ANOTACION'

export interface Caso {
  id: string
  codigo: string
  cotizacion_id: string
  paciente_id: string
  cliente_id: string
  producto_id: string
  apertura: string
  fecha_cirugia: string | null
  etapa: Etapa
  responsable_id: string
  registros: RegistroEtapa[]
  estado_calidad: EstadoCalidad | null
  nota_calidad: string | null
  factura_id: string | null
}

// ── Inventario ───────────────────────────────────────────────────────────────
export interface Material {
  id: string
  codigo: string
  nombre: string
  tipo: string
  /** Costo por gramo en el año de referencia (COP) */
  costo_g_fuente: number
  anio_fuente: number
  stock_minimo_g: number
  proveedor: string
}

export interface Lote {
  id: string
  codigo: string
  material_id: string
  proveedor: string
  certificado: string
  orden_compra: string
  recepcion: string
  vencimiento: string
  gramos_iniciales: number
  gramos_disponibles: number
  costo_g: number
  inspeccion: 'APROBADA' | 'PENDIENTE'
}

export type TipoMovimiento = 'ENTRADA' | 'CONSUMO' | 'AJUSTE'

export interface Movimiento {
  id: string
  fecha: string
  tipo: TipoMovimiento
  lote_id: string
  material_id: string
  gramos: number
  caso_id: string | null
  usuario_id: string
  nota: string
}

// ── Equipos ──────────────────────────────────────────────────────────────────
export interface Equipo {
  id: string
  codigo: string
  nombre: string
  tipo: string
  marca: string
  serie: string
  ubicacion: string
  procesos: Etapa[]
  ultima_calibracion: string
  proxima_calibracion: string
  ultimo_mantenimiento: string
  proximo_mantenimiento: string
  /** Materiales que procesa (solo equipos de fabricación). Si falta, se usa la ruta estándar del catálogo. */
  materiales?: string[]
  /** Frecuencias de la hoja de vida (días). Si faltan: calibración anual (autoclave semestral) y mantenimiento semestral. */
  frecuencia_calibracion_dias?: number
  frecuencia_mantenimiento_dias?: number
  certificado_calibracion?: string
  creado_en?: string
}

// ── Facturación y cartera (lectura de Siigo) ────────────────────────────────
export interface Recaudo {
  id: string
  fecha: string
  /** COP a la TRM de la factura */
  valor: number
  valor_moneda: number
  recibo: string
}

export interface Factura {
  id: string
  numero: string
  caso_id: string
  cliente_id: string
  fecha: string
  vence: string
  /** COP a la TRM de la factura */
  valor: number
  moneda: Moneda
  trm: number
  valor_moneda: number
  recaudos: Recaudo[]
}

// ── Quejas y reclamos (ISO 13485 §8.2.2 · tecnovigilancia) ─────────────────
export type TipoQueja = 'PRODUCTO' | 'ENTREGA' | 'SERVICIO' | 'DOCUMENTAL' | 'FACTURACION'
export type SeveridadQueja = 'CRITICA' | 'MAYOR' | 'MENOR'
export type EstadoQueja = 'RECIBIDA' | 'EN_INVESTIGACION' | 'ACCION_CORRECTIVA' | 'CERRADA'
export type CanalQueja = 'DISTRIBUIDOR' | 'ESPECIALISTA' | 'INSTITUCION' | 'PACIENTE'

export interface SeguimientoQueja {
  fecha: string
  usuario_id: string
  estado: EstadoQueja
  nota: string
}

export interface Queja {
  id: string
  codigo: string
  /** Fecha de recepción */
  fecha: string
  cliente_id: string
  caso_id: string | null
  canal: CanalQueja
  reportado_por: string
  tipo: TipoQueja
  severidad: SeveridadQueja
  descripcion: string
  responsable_id: string
  estado: EstadoQueja
  acuse_fecha: string | null
  /** Posible evento adverso: exige reporte a la autoridad sanitaria del país antes de cerrar */
  evento_adverso: boolean
  reporte_autoridad: { autoridad: string; numero: string; fecha: string } | null
  investigacion: string | null
  causa_raiz: string | null
  accion_correctiva: string | null
  capa: string | null
  respuesta_cliente: string | null
  /** Satisfacción del cliente con la respuesta (1–5) */
  satisfaccion: number | null
  cierre_fecha: string | null
  seguimientos: SeguimientoQueja[]
}

// ── Auditoría ────────────────────────────────────────────────────────────────
export interface Auditoria {
  id: string
  fecha: string
  usuario_id: string
  modulo: string
  accion: string
  detalle: string
}

// ── Base de datos del demo ──────────────────────────────────────────────────
export interface DemoDB {
  version: number
  generado_en: string
  incremento_anual: number
  /** Recargo de la lista de exportación en USD (logística, seguros y registro) */
  recargo_exportacion: number
  /** TRM promedio mensual simulada: { 'yyyy-MM': COP por USD } */
  trm: Record<string, number>
  /** Tasa EUR/COP mensual simulada: { 'yyyy-MM': COP por EUR } */
  trm_eur: Record<string, number>
  usuarios: Usuario[]
  clientes: Cliente[]
  instituciones: Institucion[]
  especialistas: Especialista[]
  pacientes: Paciente[]
  productos: Producto[]
  cotizaciones: Cotizacion[]
  casos: Caso[]
  materiales: Material[]
  lotes: Lote[]
  movimientos: Movimiento[]
  equipos: Equipo[]
  facturas: Factura[]
  interacciones: Interaccion[]
  registros_sanitarios: RegistroSanitario[]
  quejas: Queja[]
  auditoria: Auditoria[]
}
