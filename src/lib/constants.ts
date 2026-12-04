import type { CanalQueja, EstadoCalidad, EstadoCotizacion, EstadoQueja, Etapa, Linea, Moneda, Pais, Rol, SeveridadQueja, TipoCliente, TipoInteraccion, TipoQueja, MotivoNoAprobada } from '@/types'

export interface BadgeCfg {
  label: string
  bg: string
  color: string
}

export const ESTADO_COTIZACION: Record<EstadoCotizacion, BadgeCfg> = {
  COTIZADA:    { label: 'Cotizada',    bg: '#e6f2fa', color: '#0274be' },
  APROBADA:    { label: 'Aprobada',    bg: '#eafaf1', color: '#27ae60' },
  NO_APROBADA: { label: 'No aprobada', bg: '#fdf0ef', color: '#e74c3c' },
}

export const ETAPAS: Etapa[] = ['DISENO', 'PLANEACION', 'FABRICACION', 'ESTERILIZACION', 'LIBERACION', 'ENTREGADO']

export const ETAPA: Record<Etapa, BadgeCfg & { corto: string; verbo: string }> = {
  DISENO:         { label: 'Diseño',          corto: 'Diseño',       verbo: 'Completar diseño',          bg: '#eef1fb', color: '#2c4e9e' },
  PLANEACION:     { label: 'Planeación',      corto: 'Planeación',   verbo: 'Aprobar planeación',        bg: '#e6f2fa', color: '#0274be' },
  FABRICACION:    { label: 'Fabricación',     corto: 'Fabricación',  verbo: 'Registrar fabricación',     bg: '#fef9ee', color: '#d68910' },
  ESTERILIZACION: { label: 'Esterilización',  corto: 'Esteriliz.',   verbo: 'Registrar esterilización',  bg: '#f4effb', color: '#8e44ad' },
  LIBERACION:     { label: 'Liberación',      corto: 'Liberación',   verbo: 'Liberar producto',          bg: '#e8f8f5', color: '#16a085' },
  ENTREGADO:      { label: 'Listo p/ entrega', corto: 'Entrega',     verbo: 'Registrar entrega',         bg: '#eafaf1', color: '#27ae60' },
}

export const LINEA: Record<Linea, { label: string; color: string }> = {
  CRANEAL:     { label: 'Craneal',           color: '#0274be' },
  ATM:         { label: 'ATM',               color: '#2c4e9e' },
  MANDIBULAR:  { label: 'Mandibular',        color: '#7db3e1' },
  ORTOGNATICA: { label: 'Ortognática',       color: '#16a085' },
  ORBITA:      { label: 'Órbita',            color: '#f39c12' },
  ORTOPEDIA:   { label: 'Ortopedia',         color: '#8e44ad' },
  BIOMODELO:   { label: 'Biomodelo',         color: '#95a5a6' },
}

export const TIPO_CLIENTE: Record<TipoCliente, BadgeCfg> = {
  DISTRIBUIDOR: { label: 'Distribuidor', bg: '#e6f2fa', color: '#0274be' },
  IPS:          { label: 'IPS',          bg: '#e8f8f5', color: '#16a085' },
  EPS:          { label: 'EPS',          bg: '#eef1fb', color: '#2c4e9e' },
  COMERCIALIZADORA: { label: 'Comercializadora', bg: '#f4effa', color: '#8e44ad' },
  PARTICULAR:   { label: 'Particular',   bg: '#fef9ee', color: '#d68910' },
}

export const ESTADO_CALIDAD: Record<EstadoCalidad, BadgeCfg> = {
  NO_CONFORMIDAD: { label: 'No conformidad', bg: '#fdf0ef', color: '#e74c3c' },
  QUEJA:          { label: 'Queja',          bg: '#fef9ee', color: '#d68910' },
  ANOTACION:      { label: 'Anotación',      bg: '#f1f2f6', color: '#636e72' },
}

export const ROL_LABEL: Record<Rol, string> = {
  GERENCIA: 'Gerencia',
  COMERCIAL: 'Comercial',
  PRODUCCION: 'Producción',
  CALIDAD: 'Calidad',
  CARTERA: 'Cartera',
}

/** Roles con acceso a datos identificables de pacientes (principio "Pacientes protegidos") */
export const ROLES_VEN_PACIENTES: Rol[] = ['GERENCIA', 'COMERCIAL', 'PRODUCCION', 'CALIDAD']

export const FORMAS_PAGO = [
  '50% anticipado, 50% a 60 días',
  '50% anticipado, 50% contraentrega',
  'Crédito a 30 días',
  'Crédito a 60 días',
  'Crédito a 90 días',
  'Pago al finalizar la cirugía',
  'Anticipado 100 % (exportación)',
]

export const MOTIVO_NO_APROBADA: Record<MotivoNoAprobada, { label: string; corto: string; color: string; ayuda: string }> = {
  PRECIO:        { label: 'Precio / otro proveedor',   corto: 'Precio',        color: '#e74c3c', ayuda: 'Se consideró alto el valor o se adjudicó a otra casa comercial (incluye casos que otro proveedor resolvía antes o con un diseño que no hacemos)' },
  CX_CANCELADA:  { label: 'Cirugía cancelada',         corto: 'Cx cancelada',  color: '#8e44ad', ayuda: 'El paciente no se operó, desistió, perdió la EPS o cambió su condición' },
  AUTORIZACION:  { label: 'EPS no autoriza',           corto: 'EPS',           color: '#2c4e9e', ayuda: 'La EPS o el hospital no autorizó o no adjudicó el procedimiento' },
  SIN_RESPUESTA: { label: 'Sin respuesta del cliente', corto: 'Sin respuesta', color: '#95a5a6', ayuda: 'La cotización venció sin respuesta' },
}
export const MOTIVOS_NO_APROBADA = Object.keys(MOTIVO_NO_APROBADA) as MotivoNoAprobada[]

/**
 * Proporción real de motivos: hoja "Implantes a la medida", pestaña "No aprobados" (2025–2026),
 * 90 casos con motivo registrado, clasificados a partir de la columna "Observaciones y seguimiento".
 * Precio / otro proveedor = precio (5) + adjudicado a otra casa comercial (29) + técnica y tiempo de entrega (3).
 */
export const PESO_MOTIVO: Record<MotivoNoAprobada, number> = { PRECIO: 37, SIN_RESPUESTA: 29, AUTORIZACION: 14, CX_CANCELADA: 8 }

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

export const CHART = {
  azul: '#0274be',
  marino: '#2c4e9e',
  celeste: '#7db3e1',
  verde: '#27ae60',
  amarillo: '#f39c12',
  rojo: '#e74c3c',
  gris: '#cbd2de',
}

// ── Internacionalización ────────────────────────────────────────────────────
export interface PaisCfg {
  nombre: string
  corto: string
  moneda: Moneda
  /** Autoridad sanitaria que otorga el registro del dispositivo médico */
  autoridad: string
  idFiscal: string
  docPaciente: string
  color: string
}

export const PAISES: Record<Pais, PaisCfg> = {
  CO: { nombre: 'Colombia',               corto: 'Colombia',  moneda: 'COP', autoridad: 'INVIMA',   idFiscal: 'NIT', docPaciente: 'C.C.',        color: '#0274be' },
  EC: { nombre: 'Ecuador',                corto: 'Ecuador',   moneda: 'USD', autoridad: 'ARCSA',    idFiscal: 'RUC', docPaciente: 'Cédula',      color: '#f39c12' },
  PE: { nombre: 'Perú',                   corto: 'Perú',      moneda: 'USD', autoridad: 'DIGEMID',  idFiscal: 'RUC', docPaciente: 'DNI',         color: '#c0392b' },
  DO: { nombre: 'República Dominicana',   corto: 'Rep. Dom.', moneda: 'USD', autoridad: 'DIGEMAPS', idFiscal: 'RNC', docPaciente: 'Cédula',      color: '#8e44ad' },
  AE: { nombre: 'Emiratos Árabes Unidos', corto: 'Dubái',     moneda: 'USD', autoridad: 'MOHAP',    idFiscal: 'TRN', docPaciente: 'Emirates ID', color: '#16a085' },
  ES: { nombre: 'España',                 corto: 'España',    moneda: 'EUR', autoridad: 'AEMPS',    idFiscal: 'NIF', docPaciente: 'DNI',         color: '#b7950b' },
}

export const PAISES_EXPORTACION: Pais[] = ['EC', 'PE', 'DO', 'AE', 'ES']

export const MONEDAS: Record<Moneda, { nombre: string; simbolo: string }> = {
  COP: { nombre: 'pesos colombianos (COP)', simbolo: '$' },
  USD: { nombre: 'dólares estadounidenses (USD)', simbolo: 'US$' },
  EUR: { nombre: 'euros (EUR)', simbolo: '€' },
}

export const MERCADOS = [
  { value: 'CO', label: 'Colombia' },
  { value: 'INT', label: 'Internacional' },
] as const

export const TIPO_INTERACCION: Record<TipoInteraccion, BadgeCfg> = {
  VISITA:          { label: 'Visita',           bg: '#e6f2fa', color: '#0274be' },
  REUNION_VIRTUAL: { label: 'Reunión virtual',  bg: '#eef1fb', color: '#2c4e9e' },
  LLAMADA:         { label: 'Llamada',          bg: '#e8f8f5', color: '#16a085' },
  CORREO:          { label: 'Correo',           bg: '#f1f2f6', color: '#636e72' },
  CAPACITACION:    { label: 'Capacitación',     bg: '#f4effb', color: '#8e44ad' },
  FERIA:           { label: 'Feria / evento',   bg: '#fef9ee', color: '#d68910' },
}

export type EstadoRegistro = 'VIGENTE' | 'POR_VENCER' | 'VENCIDO' | 'EN_TRAMITE' | 'SIN_REGISTRO'

export const ESTADO_REGISTRO: Record<EstadoRegistro, BadgeCfg> = {
  VIGENTE:      { label: 'Vigente',      bg: '#eafaf1', color: '#27ae60' },
  POR_VENCER:   { label: 'Por vencer',   bg: '#fef9ee', color: '#d68910' },
  VENCIDO:      { label: 'Vencido',      bg: '#fdf0ef', color: '#e74c3c' },
  EN_TRAMITE:   { label: 'En trámite',   bg: '#e6f2fa', color: '#0274be' },
  SIN_REGISTRO: { label: 'Sin registro', bg: '#f1f2f6', color: '#95a5a6' },
}

export type EstadoSalud = 'SALUDABLE' | 'ATENCION' | 'EN_RIESGO'

export const SALUD_CLIENTE: Record<EstadoSalud, BadgeCfg> = {
  SALUDABLE: { label: 'Saludable',  bg: '#eafaf1', color: '#27ae60' },
  ATENCION:  { label: 'Atención',   bg: '#fef9ee', color: '#d68910' },
  EN_RIESGO: { label: 'En riesgo',  bg: '#fdf0ef', color: '#e74c3c' },
}

// ── Quejas y reclamos ───────────────────────────────────────────────────────
export const TIPO_QUEJA: Record<TipoQueja, BadgeCfg> = {
  PRODUCTO:    { label: 'Producto',     bg: '#fdf0ef', color: '#c0392b' },
  ENTREGA:     { label: 'Entrega',      bg: '#fef9ee', color: '#d68910' },
  SERVICIO:    { label: 'Servicio',     bg: '#eef1fb', color: '#2c4e9e' },
  DOCUMENTAL:  { label: 'Documental',   bg: '#f4effb', color: '#8e44ad' },
  FACTURACION: { label: 'Facturación',  bg: '#e8f8f5', color: '#16a085' },
}

export const SEVERIDAD_QUEJA: Record<SeveridadQueja, BadgeCfg & { plazo: number }> = {
  CRITICA: { label: 'Crítica', bg: '#e74c3c', color: '#ffffff', plazo: 15 },
  MAYOR:   { label: 'Mayor',   bg: '#fef9ee', color: '#d68910', plazo: 30 },
  MENOR:   { label: 'Menor',   bg: '#f1f2f6', color: '#636e72', plazo: 30 },
}

export const ESTADOS_QUEJA: EstadoQueja[] = ['RECIBIDA', 'EN_INVESTIGACION', 'ACCION_CORRECTIVA', 'CERRADA']

export const ESTADO_QUEJA: Record<EstadoQueja, BadgeCfg & { corto: string; verbo: string }> = {
  RECIBIDA:          { label: 'Recibida',          corto: 'Recibida',       verbo: 'Acusar recibo e investigar',  bg: '#fdf0ef', color: '#e74c3c' },
  EN_INVESTIGACION:  { label: 'En investigación',  corto: 'Investigación',  verbo: 'Registrar causa raíz',        bg: '#fef9ee', color: '#d68910' },
  ACCION_CORRECTIVA: { label: 'Acción correctiva', corto: 'Acción (CAPA)',  verbo: 'Cerrar y responder al cliente', bg: '#e6f2fa', color: '#0274be' },
  CERRADA:           { label: 'Cerrada',           corto: 'Cerrada',        verbo: '',                            bg: '#eafaf1', color: '#27ae60' },
}

export const CANAL_QUEJA: Record<CanalQueja, string> = {
  DISTRIBUIDOR: 'Distribuidor',
  ESPECIALISTA: 'Especialista',
  INSTITUCION: 'Institución',
  PACIENTE: 'Paciente',
}

/** Plazo para acusar recibo (días) */
export const PLAZO_ACUSE_QUEJA = 2
