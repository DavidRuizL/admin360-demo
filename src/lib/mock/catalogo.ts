import type { Cliente, Contacto, Equipo, Especialista, Etapa, Institucion, Linea, Material, Pais, Producto, Usuario } from '@/types'

/**
 * Catálogo base del demo.
 *
 * Precios de productos: "PRECIO INNMETEC" de la hoja "Implantes a la medida"
 * (seguimiento comercial + costeo, 2022–2024). Se toma el valor más representativo
 * por producto y el año en que se cotizó; el sistema lo lleva al año actual con +5 % anual.
 *
 * Costos de materiales: calibrados para que el consumo típico por caso coincida con la
 * columna "MATERIALES" del costeo de 2023 (≈ $1,0M – $2,3M por implante craneal).
 *
 * Clientes, instituciones, especialistas, personal y pacientes son SIMULADOS.
 */

const RUTA_IMPLANTE: Etapa[] = ['DISENO', 'PLANEACION', 'FABRICACION', 'ESTERILIZACION', 'LIBERACION', 'ENTREGADO']
const RUTA_BIOMODELO: Etapa[] = ['DISENO', 'FABRICACION', 'LIBERACION', 'ENTREGADO']

export const MATERIALES: Material[] = [
  { id: 'mat-peek',  codigo: 'MP-PEEK',  nombre: 'PEEK grado implantable (filamento)', tipo: 'Polímero',  costo_g_fuente: 18_000, anio_fuente: 2023, stock_minimo_g: 600,   proveedor: 'Polímeros Médicos S.A.S.' },
  { id: 'mat-pmma',  codigo: 'MP-PMMA',  nombre: 'PMMA grado médico',                  tipo: 'Polímero',  costo_g_fuente: 9_000,  anio_fuente: 2023, stock_minimo_g: 800,   proveedor: 'Biomateriales Andinos S.A.S.' },
  { id: 'mat-ti',    codigo: 'MP-TI64',  nombre: 'Titanio Ti-6Al-4V ELI (barra)',      tipo: 'Metal',     costo_g_fuente: 2_800,  anio_fuente: 2023, stock_minimo_g: 3_000, proveedor: 'Metales Quirúrgicos de Colombia' },
  { id: 'mat-resgq', codigo: 'MP-RSGQ',  nombre: 'Resina biocompatible (guías quirúrgicas)', tipo: 'Resina', costo_g_fuente: 1_500, anio_fuente: 2023, stock_minimo_g: 1_500, proveedor: 'Impresión 3D Médica S.A.S.' },
  { id: 'mat-resbm', codigo: 'MP-RSBM',  nombre: 'Resina para biomodelos',             tipo: 'Resina',    costo_g_fuente: 600,    anio_fuente: 2023, stock_minimo_g: 2_000, proveedor: 'Impresión 3D Médica S.A.S.' },
]

/** Vida útil por material (meses) y tamaño típico de una compra (g) */
export const MATERIAL_LOGISTICA: Record<string, { vida_meses: number; compra_g: number; prefijo: string }> = {
  'mat-peek':  { vida_meses: 36, compra_g: 1_000, prefijo: 'PK' },
  'mat-pmma':  { vida_meses: 24, compra_g: 1_500, prefijo: 'PM' },
  'mat-ti':    { vida_meses: 60, compra_g: 5_000, prefijo: 'TI' },
  'mat-resgq': { vida_meses: 12, compra_g: 2_000, prefijo: 'RG' },
  'mat-resbm': { vida_meses: 12, compra_g: 4_000, prefijo: 'RB' },
}

export const PRODUCTOS: Producto[] = [
  // Craneal (KITPEEK)
  { id: 'p-cr-peek-s',   codigo: 'CR-PEEK-S',   paquete: 'KITPEEK', nombre: 'Implante de cráneo a la medida en PEEK — pequeño',          linea: 'CRANEAL', material_id: 'mat-peek', gramos_estimados: 45,  precio_fuente: 6_800_000,  anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-cr-peek-m',   codigo: 'CR-PEEK-M',   paquete: 'KITPEEK', nombre: 'Implante de cráneo a la medida en PEEK — mediano',          linea: 'CRANEAL', material_id: 'mat-peek', gramos_estimados: 60,  precio_fuente: 7_000_000,  anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-cr-peek-xl',  codigo: 'CR-PEEK-XL',  paquete: 'KITPEEK', nombre: 'Implante de cráneo a la medida en PEEK — extra grande',     linea: 'CRANEAL', material_id: 'mat-peek', gramos_estimados: 90,  precio_fuente: 8_700_000,  anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-cr-peek-xxl', codigo: 'CR-PEEK-XXL', paquete: 'KITPEEK', nombre: 'Implante de cráneo a la medida en PEEK — extra extra grande', linea: 'CRANEAL', material_id: 'mat-peek', gramos_estimados: 115, precio_fuente: 9_700_000,  anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-cr-pmma-m',   codigo: 'CR-PMMA-M',   paquete: 'KITPEEK', nombre: 'Implante de cráneo a la medida en PMMA — mediano',          linea: 'CRANEAL', material_id: 'mat-pmma', gramos_estimados: 110, precio_fuente: 6_000_000,  anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-cr-pmma-g',   codigo: 'CR-PMMA-G',   paquete: 'KITPEEK', nombre: 'Implante de cráneo a la medida en PMMA — grande',           linea: 'CRANEAL', material_id: 'mat-pmma', gramos_estimados: 140, precio_fuente: 6_300_000,  anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-cr-pmma-xxl', codigo: 'CR-PMMA-XXL', paquete: 'KITPEEK', nombre: 'Implante de cráneo a la medida en PMMA — extra extra grande', linea: 'CRANEAL', material_id: 'mat-pmma', gramos_estimados: 170, precio_fuente: 7_000_000,  anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  // ATM y mandíbula (KITATM / KIRM)
  { id: 'p-atm-s',       codigo: 'ATM-S',       paquete: 'KITATM',  nombre: 'Prótesis de ATM a la medida — talla S',                      linea: 'ATM',        material_id: 'mat-ti', gramos_estimados: 280, precio_fuente: 16_500_000, anio_fuente: 2024, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-atm-l',       codigo: 'ATM-L',       paquete: 'KITATM',  nombre: 'Prótesis de ATM a la medida — talla L',                      linea: 'ATM',        material_id: 'mat-ti', gramos_estimados: 340, precio_fuente: 19_500_000, anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-atm-l-per',   codigo: 'ATM-L-PER',   paquete: 'KITATM',  nombre: 'Prótesis de ATM talla L + planeación de injerto de peroné',  linea: 'ATM',        material_id: 'mat-ti', gramos_estimados: 360, precio_fuente: 24_500_000, anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-man-reco',    codigo: 'MAN-RECO',    paquete: 'KIRM',    nombre: 'Placa de reconstrucción mandibular a la medida + peroné',    linea: 'MANDIBULAR', material_id: 'mat-ti', gramos_estimados: 260, precio_fuente: 21_500_000, anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  // Ortognática (KITPLAORTG)
  { id: 'p-ort-pla',     codigo: 'ORT-PLA',     paquete: 'KITPLAORTG', nombre: 'Planeación quirúrgica ortognática con guías',              linea: 'ORTOGNATICA', material_id: 'mat-resgq', gramos_estimados: 45, precio_fuente: 1_350_000, anio_fuente: 2024, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-ort-men',     codigo: 'ORT-PLA-MEN', paquete: 'KITPLAORTG', nombre: 'Planeación ortognática + mentoplastia',                    linea: 'ORTOGNATICA', material_id: 'mat-resgq', gramos_estimados: 60, precio_fuente: 1_900_000, anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-ort-bimax',   codigo: 'ORT-BIMAX',   paquete: 'KITPLAORTG', nombre: 'Ortognática bimaxilar + mentoplastia + guía Le Fort + biomodelo', linea: 'ORTOGNATICA', material_id: 'mat-resgq', gramos_estimados: 95, precio_fuente: 2_500_000, anio_fuente: 2024, ruta: RUTA_IMPLANTE, activo: true },
  // Órbita
  { id: 'p-orb-malar',   codigo: 'ORB-MALAR',   paquete: 'KITPEEK', nombre: 'Implante de órbita y malar unilateral en PEEK',              linea: 'ORBITA', material_id: 'mat-peek', gramos_estimados: 35, precio_fuente: 9_700_000, anio_fuente: 2023, ruta: RUTA_IMPLANTE, activo: true },
  { id: 'p-orb-piso',    codigo: 'ORB-PISO',    paquete: 'KITPEEK', nombre: 'Piso de órbita a la medida en PEEK',                         linea: 'ORBITA', material_id: 'mat-peek', gramos_estimados: 15, precio_fuente: 2_600_000, anio_fuente: 2024, ruta: RUTA_IMPLANTE, activo: true },
  // Ortopedia
  { id: 'p-ortp-ms',     codigo: 'ORTP-MS',     paquete: 'KIRM',    nombre: 'Reconstrucción a la medida de miembro superior (radio y cúbito)', linea: 'ORTOPEDIA', material_id: 'mat-ti', gramos_estimados: 420, precio_fuente: 25_000_000, anio_fuente: 2024, ruta: RUTA_IMPLANTE, activo: true },
  // Biomodelos
  { id: 'p-bio',         codigo: 'BIO-EST',     paquete: 'PLOM',    nombre: 'Biomodelo estereolitográfico',                               linea: 'BIOMODELO', material_id: 'mat-resbm', gramos_estimados: 320, precio_fuente: 700_000, anio_fuente: 2024, ruta: RUTA_BIOMODELO, activo: true },
]

/** Peso de cada producto en la mezcla comercial (proporciones de la fuente) */
export const MEZCLA_PRODUCTOS: [string, number][] = [
  ['p-cr-peek-s', 5], ['p-cr-peek-m', 9], ['p-cr-peek-xl', 8], ['p-cr-peek-xxl', 9],
  ['p-cr-pmma-m', 4], ['p-cr-pmma-g', 4], ['p-cr-pmma-xxl', 4],
  ['p-atm-s', 4], ['p-atm-l', 7], ['p-atm-l-per', 5], ['p-man-reco', 4],
  ['p-ort-pla', 14], ['p-ort-men', 9], ['p-ort-bimax', 5],
  ['p-orb-malar', 2], ['p-orb-piso', 2], ['p-ortp-ms', 1], ['p-bio', 2],
]

export const USUARIOS: Usuario[] = [
  { id: 'u-ger',  nombre: 'Laura Méndez Arango',    email: 'gerencia@demo.innmetec',   rol: 'GERENCIA',   cargo: 'Gerente general' },
  { id: 'u-com1', nombre: 'Andrés Felipe Rojas',    email: 'comercial1@demo.innmetec', rol: 'COMERCIAL',  cargo: 'Ejecutivo comercial — Caribe' },
  { id: 'u-com2', nombre: 'Natalia Ospina Vélez',   email: 'comercial2@demo.innmetec', rol: 'COMERCIAL',  cargo: 'Ejecutiva comercial — Andina' },
  { id: 'u-int',  nombre: 'Mariana Lozano Pérez',   email: 'export@demo.innmetec',     rol: 'COMERCIAL',  cargo: 'Ejecutiva de negocios internacionales' },
  { id: 'u-dis1', nombre: 'Sebastián Cárdenas',     email: 'diseno1@demo.innmetec',    rol: 'PRODUCCION', cargo: 'Ingeniero de diseño' },
  { id: 'u-dis2', nombre: 'Valentina Arboleda',     email: 'diseno2@demo.innmetec',    rol: 'PRODUCCION', cargo: 'Ingeniera biomédica de diseño' },
  { id: 'u-pro1', nombre: 'Julián Restrepo Gil',    email: 'produccion@demo.innmetec', rol: 'PRODUCCION', cargo: 'Jefe de producción' },
  { id: 'u-pro2', nombre: 'Camila Zuluaga',         email: 'operaria@demo.innmetec',   rol: 'PRODUCCION', cargo: 'Técnica de manufactura' },
  { id: 'u-cal',  nombre: 'Diana Marcela Torres',   email: 'calidad@demo.innmetec',    rol: 'CALIDAD',    cargo: 'Directora técnica y de calidad' },
  { id: 'u-car',  nombre: 'Jorge Iván Salazar',     email: 'cartera@demo.innmetec',    rol: 'CARTERA',    cargo: 'Analista de cartera' },
]

/** Quién ejecuta y quién verifica cada etapa (personal autorizado por proceso) */
export const AUTORIZADOS: Record<Etapa, { ejecuta: string[]; verifica: string[] }> = {
  DISENO:         { ejecuta: ['u-dis1', 'u-dis2'], verifica: ['u-pro1', 'u-cal'] },
  PLANEACION:     { ejecuta: ['u-dis1', 'u-dis2'], verifica: ['u-cal'] },
  FABRICACION:    { ejecuta: ['u-pro1', 'u-pro2'], verifica: ['u-cal', 'u-pro1'] },
  ESTERILIZACION: { ejecuta: ['u-pro2', 'u-pro1'], verifica: ['u-cal'] },
  LIBERACION:     { ejecuta: ['u-cal'],            verifica: ['u-ger'] },
  ENTREGADO:      { ejecuta: ['u-com1', 'u-com2', 'u-int', 'u-pro1'], verifica: ['u-cal'] },
}

/**
 * Ciudades de Colombia con su peso en las cotizaciones de la fuente (seguimiento comercial 2023–2024).
 * Se usan para ubicar a los especialistas simulados y los casos de venta directa.
 */
export const CIUDADES: { ciudad: string; departamento: string; peso: number }[] = [
  { ciudad: 'Barranquilla', departamento: 'Atlántico',       peso: 75 },
  { ciudad: 'Pereira',      departamento: 'Risaralda',       peso: 51 },
  { ciudad: 'Bogotá',       departamento: 'Cundinamarca',    peso: 44 },
  { ciudad: 'Cartagena',    departamento: 'Bolívar',         peso: 41 },
  { ciudad: 'Medellín',     departamento: 'Antioquia',       peso: 41 },
  { ciudad: 'Montería',     departamento: 'Córdoba',         peso: 14 },
  { ciudad: 'Santa Marta',  departamento: 'Magdalena',       peso: 5 },
  { ciudad: 'Tunja',        departamento: 'Boyacá',          peso: 3 },
  // Plazas de los demás distribuidores (volumen simulado)
  { ciudad: 'Cali',         departamento: 'Valle del Cauca', peso: 14 },
  { ciudad: 'Tuluá',        departamento: 'Valle del Cauca', peso: 4 },
  { ciudad: 'Palmira',      departamento: 'Valle del Cauca', peso: 3 },
  { ciudad: 'Ibagué',       departamento: 'Tolima',          peso: 4 },
  { ciudad: 'Sincelejo',    departamento: 'Sucre',           peso: 3 },
  { ciudad: 'Manizales',    departamento: 'Caldas',          peso: 3 },
  { ciudad: 'Riohacha',     departamento: 'La Guajira',      peso: 2 },
  { ciudad: 'Armenia',      departamento: 'Quindío',         peso: 2 },
  { ciudad: 'Bello',        departamento: 'Antioquia',       peso: 2 },
  { ciudad: 'Rionegro',     departamento: 'Antioquia',       peso: 1 },
  { ciudad: 'Valledupar',   departamento: 'Cesar',           peso: 1 },
]

/** Ciudades de los mercados de exportación (peso = participación dentro del país) */
export const CIUDADES_INT: Record<Exclude<Pais, 'CO'>, { ciudad: string; departamento: string; peso: number }[]> = {
  PE: [{ ciudad: 'Lima', departamento: 'Lima', peso: 80 }, { ciudad: 'Arequipa', departamento: 'Arequipa', peso: 20 }],
  EC: [{ ciudad: 'Guayaquil', departamento: 'Guayas', peso: 55 }, { ciudad: 'Quito', departamento: 'Pichincha', peso: 45 }],
  DO: [{ ciudad: 'Santo Domingo', departamento: 'Distrito Nacional', peso: 75 }, { ciudad: 'Santiago de los Caballeros', departamento: 'Santiago', peso: 25 }],
  AE: [{ ciudad: 'Dubái', departamento: 'Emirato de Dubái', peso: 80 }, { ciudad: 'Abu Dabi', departamento: 'Emirato de Abu Dabi', peso: 20 }],
  ES: [{ ciudad: 'Madrid', departamento: 'Comunidad de Madrid', peso: 55 }, { ciudad: 'Barcelona', departamento: 'Cataluña', peso: 30 }, { ciudad: 'Valencia', departamento: 'Comunidad Valenciana', peso: 15 }],
}


/**
 * Perfil comercial de cada cliente de Colombia, tomado de la hoja "Implantes a la medida" (2023–2024):
 *  - peso: número de cotizaciones del pagador en la fuente (se conserva la proporción entre clientes)
 *  - aprobacion: aprobadas / (aprobadas + no aprobadas), suavizada hacia el promedio (63 %) por muestras pequeñas
 *  - pendiente: parte de las cotizaciones que quedó "Cotizada" sin respuesta
 *  - ciudades: ciudades donde se cotizó para ese pagador
 * Los pagadores que son personas naturales se agrupan como "Particulares" (sin nombres).
 */
export const PERFIL_CO: Record<string, { peso: number; aprobacion: number; pendiente: number; ciudades: [string, number][] }> = {
  'c-01': { peso: 78, aprobacion: 0.38, pendiente: 0.29, ciudades: [['Cartagena', 35], ['Barranquilla', 18], ['Montería', 14], ['Sincelejo', 2], ['Santa Marta', 2]] },
  'c-02': { peso: 38, aprobacion: 0.84, pendiente: 0.18, ciudades: [['Bogotá', 34], ['Tunja', 3]] },
  'c-03': { peso: 36, aprobacion: 0.96, pendiente: 0.14, ciudades: [['Pereira', 23], ['Medellín', 12], ['Bogotá', 1]] },
  'c-04': { peso: 26, aprobacion: 0.89, pendiente: 0.27, ciudades: [['Barranquilla', 24], ['Santa Marta', 1]] },
  'c-05': { peso: 12, aprobacion: 0.5, pendiente: 0.6, ciudades: [['Barranquilla', 5], ['Manizales', 3], ['Bogotá', 2], ['Riohacha', 1], ['Pereira', 1]] },
  'c-06': { peso: 21, aprobacion: 0.79, pendiente: 0.2, ciudades: [['Pereira', 11], ['Medellín', 5], ['Bogotá', 4]] },
  'c-11': { peso: 11, aprobacion: 0.32, pendiente: 0.36, ciudades: [['Medellín', 9], ['Bello', 1], ['Rionegro', 1]] },
  'c-12': { peso: 8, aprobacion: 0.5, pendiente: 0.38, ciudades: [['Barranquilla', 7], ['Riohacha', 1]] },
  'c-13': { peso: 7, aprobacion: 0.63, pendiente: 0.6, ciudades: [['Armenia', 4], ['Pereira', 3]] },
  'c-14': { peso: 7, aprobacion: 0.5, pendiente: 0.6, ciudades: [['Pereira', 4], ['Medellín', 3]] },
  'c-15': { peso: 6, aprobacion: 0.56, pendiente: 0.33, ciudades: [['Barranquilla', 5], ['Riohacha', 1]] },
  'c-16': { peso: 6, aprobacion: 0.5, pendiente: 0.6, ciudades: [['Barranquilla', 3], ['Santa Marta', 1], ['Valledupar', 1]] },
  'c-17': { peso: 6, aprobacion: 0.36, pendiente: 0.5, ciudades: [['Barranquilla', 5]] },
  'c-18': { peso: 3, aprobacion: 0.36, pendiente: 0.15, ciudades: [['Barranquilla', 2]] },
}

/**
 * JP Trading (supuesto del demo, la fuente es el libro de RP Dental): volumen adicional en Antioquia y el Eje Cafetero,
 * con algunos de los mismos clientes finales. Peso relativo de cada cliente final dentro de JP Trading.
 */
export const DISTRIBUIDORES_CO = { rp: 'c-20', jp: 'c-21', lh: 'c-24', sumineuro: 'c-25', conalmedicas: 'c-26' } as const

/**
 * Distribuidores de Colombia distintos de RP Dental (la fuente es el libro de RP Dental, así que su volumen es simulado):
 * plazas, clientes finales que atienden, mezcla de líneas y probabilidad diaria de cotizar (inicio → hoy).
 * Ubicación según directorios públicos: Sumineuro en Medellín (columna y trauma óseo), Conalmédicas en Cali (craneofacial
 * y ortopedia). LH: plaza supuesta (Bogotá / Centro) hasta confirmarla.
 */
export const DISTRIBUIDORES_SIM: { id: string; ciudades: [string, number][]; cuentas: [string, number][]; lineas?: Partial<Record<Linea, number>>; prob: [number, number] }[] = [
  { id: 'c-21', ciudades: [['Medellín', 45], ['Pereira', 25], ['Armenia', 15], ['Rionegro', 8], ['Manizales', 7]], cuentas: [['c-03', 14], ['c-11', 10], ['c-06', 8], ['c-13', 5], ['c-14', 5], ['c-02', 3]], prob: [0.04, 0.3] },
  { id: 'c-25', ciudades: [['Medellín', 60], ['Bello', 12], ['Rionegro', 10], ['Manizales', 18]], cuentas: [['c-11', 10], ['c-03', 9], ['c-06', 5], ['c-14', 3], ['c-22', 3]], lineas: { ORTOPEDIA: 3.5, CRANEAL: 1.4 }, prob: [0.12, 0.13] },
  { id: 'c-26', ciudades: [['Cali', 65], ['Tuluá', 20], ['Palmira', 15]], cuentas: [['c-22', 9], ['c-03', 8], ['c-06', 5], ['c-05', 4], ['c-23', 3]], lineas: { CRANEAL: 1.5, ORTOPEDIA: 1.5, MANDIBULAR: 1.3 }, prob: [0.05, 0.2] },
  { id: 'c-24', ciudades: [['Bogotá', 70], ['Ibagué', 20], ['Tunja', 10]], cuentas: [['c-22', 7], ['c-02', 6], ['c-23', 5], ['c-06', 4]], prob: [0.06, 0.14] },
]

/**
 * Margen del distribuidor (hoja "Implantes a la medida", pestaña costeo, 110 casos facturados):
 *  - markup = precio de venta al cliente final ÷ precio Innmetec, por pagador (promedio 2,24)
 *  - costos del distribuidor ≈ 36,6 % del precio de venta: honorarios cirujano 10 %, logística 10 %, comisiones 7 %,
 *    materiales 4,6 %, retenciones 3,5 %, instrumentador 0,8 %, TAC 0,6 %
 */
export const MARKUP_CUENTA: Record<string, number> = {
  'c-04': 2.28, 'c-02': 2.27, 'c-01': 1.82, 'c-03': 3.96, 'c-15': 1.73, 'c-12': 1.78, 'c-05': 1.93,
  'c-16': 1.8, 'c-17': 1.8, 'c-18': 1.8, 'c-14': 1.9, 'c-06': 3.2,
}
export const MARKUP_DEFAULT = 2.24
export const COSTOS_DISTRIBUIDOR_PCT = 0.366

/**
 * Costo estándar de Innmetec por caso (supuesto del demo, COP de 2026): diseño, fabricación, inspección, esterilización
 * y empaque por línea. Se suma el material realmente consumido (lotes) y, en exportación, la logística internacional.
 */
export const COSTO_CONVERSION: Record<Linea, number> = {
  CRANEAL: 1_900_000, ATM: 2_800_000, MANDIBULAR: 1_600_000, ORTOGNATICA: 450_000, ORBITA: 1_100_000, ORTOPEDIA: 2_200_000, BIOMODELO: 300_000,
}
export const LOGISTICA_EXPORTACION_COP = 750_000

/** Proveedores a los que se adjudican los casos perdidos (nombres de empresa de la hoja "No aprobados") */
export const COMPETIDORES_CO: [string, number][] = [['Industrias Médicas Sampedro', 14], ['Otra casa comercial', 8], ['3DM Medical', 4], ['Implante estándar en titanio', 4]]
export const COMPETIDORES_INT: [string, number][] = [['Proveedor local', 6], ['Fabricante europeo', 4], ['Implante estándar en titanio', 3]]

const CARIBE_CO = new Set(['Barranquilla', 'Cartagena', 'Montería', 'Santa Marta', 'Sincelejo', 'Riohacha', 'Valledupar'])
const ejecutivoDe = (ciudad: string) => (CARIBE_CO.has(ciudad) ? 'u-com1' : 'u-com2')

export type ClienteSeed = Omit<Cliente, 'creado_en' | 'meta_anual' | 'contactos' | 'distribuidor_id'> & {
  /** Días antes de hoy en que inició la relación comercial */
  antiguedad_dias: number
  contactos: Omit<Contacto, 'id'>[]
}

/** Contactos por cargo (sin nombres de personas: la fuente no los incluye) */
const contactosPorTipo = (tipo: Cliente['tipo']): Omit<Contacto, 'id'>[] =>
  tipo === 'EPS'
    ? [
        { nombre: 'Coordinación de alto costo', cargo: 'Autorizaciones de cirugía', email: '', telefono: '', principal: true },
        { nombre: 'Gestión de prestadores', cargo: 'Contratación y tarifas', email: '', telefono: '', principal: false },
        { nombre: 'Cuentas médicas', cargo: 'Radicación y pagos', email: '', telefono: '', principal: false },
      ]
    : tipo === 'IPS'
      ? [
          { nombre: 'Compras de material quirúrgico', cargo: 'Compras', email: '', telefono: '', principal: true },
          { nombre: 'Programación de cirugías', cargo: 'Salas de cirugía', email: '', telefono: '', principal: false },
          { nombre: 'Cartera y facturación', cargo: 'Pagos a proveedores', email: '', telefono: '', principal: false },
        ]
      : [
          { nombre: 'Gerencia comercial', cargo: 'Negociación y cotizaciones', email: '', telefono: '', principal: true },
          { nombre: 'Coordinación de cirugías', cargo: 'Logística y acompañamiento en sala', email: '', telefono: '', principal: false },
          { nombre: 'Tesorería', cargo: 'Pagos', email: '', telefono: '', principal: false },
        ]

const co = (
  id: string, nombre: string, tipo: Cliente['tipo'], ciudad: string, departamento: string, territorio: string,
  plazo: number, cupo: number, antiguedad: number,
): ClienteSeed => ({
  id, nombre, tipo, nit: '—', pais: 'CO', ciudad, departamento, moneda: 'COP', plazo_dias: plazo, cupo, territorio,
  exclusivo: false, incoterm: null, contrato_vence: null, ejecutivo_id: ejecutivoDe(ciudad),
  contacto: contactosPorTipo(tipo)[0]!.nombre, telefono: '—', email: '', antiguedad_dias: antiguedad, contactos: contactosPorTipo(tipo),
})

/**
 * Clientes de Colombia con los nombres de la fuente (pagadores de las cotizaciones 2023–2024).
 * NIT, contactos y condiciones de crédito no vienen en la fuente: quedan sin dato o como supuestos del demo.
 */
export const CLIENTES: ClienteSeed[] = [
  // ── Distribuidores de Colombia: los clientes directos de Innmetec (cotización, factura, cartera y meta) ──
  { ...co('c-20', 'RP Dental', 'DISTRIBUIDOR', 'Bogotá', 'Cundinamarca', 'Nacional: Caribe, Bogotá, Eje Cafetero y Antioquia', 60, 450_000_000, 1_900), ejecutivo_id: 'u-com1' },
  { ...co('c-21', 'JP Trading', 'DISTRIBUIDOR', 'Medellín', 'Antioquia', 'Antioquia y Eje Cafetero', 60, 150_000_000, 430), ejecutivo_id: 'u-com2' },
  { ...co('c-24', 'LH', 'DISTRIBUIDOR', 'Bogotá', 'Cundinamarca', 'Centro: Bogotá, Tolima y Boyacá', 60, 80_000_000, 290), ejecutivo_id: 'u-com2' },
  { ...co('c-25', 'Sumineuro', 'DISTRIBUIDOR', 'Medellín', 'Antioquia', 'Antioquia y Caldas · columna y trauma óseo', 60, 120_000_000, 1_450), ejecutivo_id: 'u-com2' },
  { ...co('c-26', 'Conalmédicas', 'DISTRIBUIDOR', 'Cali', 'Valle del Cauca', 'Valle del Cauca · craneofacial y ortopedia', 45, 100_000_000, 720), ejecutivo_id: 'u-com2' },
  // ── Clientes finales en Colombia (pagadores de la fuente): compran a través de los distribuidores ──
  co('c-01', 'Medfix', 'COMERCIALIZADORA', 'Cartagena', 'Bolívar', 'Caribe: Cartagena, Barranquilla, Montería y Sincelejo', 60, 250_000_000, 1_250),
  co('c-02', 'Famisanar EPS', 'EPS', 'Bogotá', 'Cundinamarca', 'Bogotá y Boyacá', 60, 200_000_000, 1_100),
  co('c-03', 'EPS Sura (EPS y Medicina Prepagada Suramericana)', 'EPS', 'Pereira', 'Risaralda', 'Eje Cafetero y Antioquia', 60, 220_000_000, 1_150),
  co('c-04', 'Hospital General del Norte', 'IPS', 'Barranquilla', 'Atlántico', 'Barranquilla y Santa Marta', 60, 160_000_000, 1_300),
  co('c-05', 'Salud Total EPS', 'EPS', 'Barranquilla', 'Atlántico', 'Barranquilla, Manizales y Bogotá', 60, 100_000_000, 900),
  {
    id: 'c-06', nombre: 'Particulares (pago directo)', tipo: 'PARTICULAR', nit: '—', pais: 'CO', ciudad: 'Varias', departamento: '—',
    moneda: 'COP', plazo_dias: 0, cupo: 0, territorio: 'Pereira, Medellín y Bogotá', exclusivo: false, incoterm: null, contrato_vence: null, ejecutivo_id: 'u-com2',
    contacto: 'Pago directo del paciente o del cirujano', telefono: '—', email: '', antiguedad_dias: 1_800, contactos: [],
  },
  co('c-11', 'Savia Salud EPS (Alianza Medellín Antioquia)', 'EPS', 'Medellín', 'Antioquia', 'Medellín y Valle de Aburrá', 60, 90_000_000, 800),
  co('c-12', 'Clínica Bonnadona', 'IPS', 'Barranquilla', 'Atlántico', 'Barranquilla y La Guajira', 60, 70_000_000, 700),
  co('c-13', 'Hospital San Juan de Dios de Armenia', 'IPS', 'Armenia', 'Quindío', 'Quindío y Risaralda', 60, 60_000_000, 600),
  co('c-14', 'Audifarma', 'COMERCIALIZADORA', 'Pereira', 'Risaralda', 'Eje Cafetero y Antioquia', 60, 80_000_000, 650),
  co('c-15', 'Neuroimplantes', 'COMERCIALIZADORA', 'Barranquilla', 'Atlántico', 'Atlántico y La Guajira', 60, 70_000_000, 750),
  co('c-16', 'Osteoequipos', 'COMERCIALIZADORA', 'Barranquilla', 'Atlántico', 'Atlántico, Magdalena y Cesar', 60, 60_000_000, 680),
  co('c-17', 'Ortopédica Europea', 'COMERCIALIZADORA', 'Barranquilla', 'Atlántico', 'Atlántico', 60, 60_000_000, 720),
  co('c-22', 'Nueva EPS', 'EPS', 'Bogotá', 'Cundinamarca', 'Nacional · Valle, Tolima y Bogotá', 60, 0, 600),
  co('c-23', 'EPS Sanitas', 'EPS', 'Bogotá', 'Cundinamarca', 'Bogotá y Valle del Cauca', 60, 0, 500),
  co('c-18', 'Suplimax del Caribe', 'COMERCIALIZADORA', 'Barranquilla', 'Atlántico', 'Atlántico', 30, 40_000_000, 520),
  // ── Exportación ──
  {
    id: 'c-07', nombre: 'Ecuamedical Implants S.A.', tipo: 'DISTRIBUIDOR', nit: '0992847561001', pais: 'EC', ciudad: 'Guayaquil', departamento: 'Guayas',
    moneda: 'USD', plazo_dias: 45, cupo: 45_000, territorio: 'Ecuador (exclusivo)', exclusivo: true, incoterm: 'DAP Guayaquil', contrato_vence: null, ejecutivo_id: 'u-int',
    contacto: 'Gabriela Andrade', telefono: '+593 4 268 1190', email: 'gerencia@ecuamedical.demo', antiguedad_dias: 610,
    contactos: [
      { nombre: 'Gabriela Andrade', cargo: 'Gerente general', email: 'gandrade@ecuamedical.demo', telefono: '+593 4 268 1190', principal: true },
      { nombre: 'Patricio Villacís', cargo: 'Jefe de importaciones', email: 'importaciones@ecuamedical.demo', telefono: '+593 99 412 7765', principal: false },
      { nombre: 'Verónica Salazar', cargo: 'Responsable técnica (ARCSA)', email: 'regulatorio@ecuamedical.demo', telefono: '+593 98 330 1204', principal: false },
    ],
  },
  {
    id: 'c-08', nombre: 'Andes Biomedical Perú S.A.C.', tipo: 'DISTRIBUIDOR', nit: '20604518872', pais: 'PE', ciudad: 'Lima', departamento: 'Lima',
    moneda: 'USD', plazo_dias: 60, cupo: 60_000, territorio: 'Perú (exclusivo)', exclusivo: true, incoterm: 'CIP Lima (LIM)', contrato_vence: null, ejecutivo_id: 'u-int',
    contacto: 'Renzo Quispe', telefono: '+51 1 640 2287', email: 'contacto@andesbiomedical.demo', antiguedad_dias: 455,
    contactos: [
      { nombre: 'Renzo Quispe', cargo: 'Gerente comercial', email: 'rquispe@andesbiomedical.demo', telefono: '+51 1 640 2287', principal: true },
      { nombre: 'Milagros Huamán', cargo: 'Directora técnica (DIGEMID)', email: 'dt@andesbiomedical.demo', telefono: '+51 987 220 415', principal: false },
      { nombre: 'Jorge Chávez Rivas', cargo: 'Comercio exterior', email: 'comex@andesbiomedical.demo', telefono: '+51 955 108 330', principal: false },
    ],
  },
  {
    id: 'c-09', nombre: 'Caribe Ortho Dominicana S.R.L.', tipo: 'DISTRIBUIDOR', nit: '1-32-45871-6', pais: 'DO', ciudad: 'Santo Domingo', departamento: 'Distrito Nacional',
    moneda: 'USD', plazo_dias: 60, cupo: 35_000, territorio: 'República Dominicana (exclusivo)', exclusivo: true, incoterm: 'CIP Santo Domingo (SDQ)', contrato_vence: null, ejecutivo_id: 'u-int',
    contacto: 'Manuel Rosario', telefono: '+1 809 542 7710', email: 'ventas@caribeortho.demo', antiguedad_dias: 335,
    contactos: [
      { nombre: 'Manuel Rosario', cargo: 'Presidente', email: 'mrosario@caribeortho.demo', telefono: '+1 809 542 7710', principal: true },
      { nombre: 'Yokasta Peralta', cargo: 'Finanzas', email: 'finanzas@caribeortho.demo', telefono: '+1 829 330 1468', principal: false },
    ],
  },
  {
    id: 'c-10', nombre: 'Gulf MedTech Trading L.L.C.', tipo: 'DISTRIBUIDOR', nit: '100384729100003', pais: 'AE', ciudad: 'Dubái', departamento: 'Emirato de Dubái',
    moneda: 'USD', plazo_dias: 30, cupo: 80_000, territorio: 'Emiratos Árabes Unidos y GCC', exclusivo: true, incoterm: 'CIP Dubái (DXB)', contrato_vence: null, ejecutivo_id: 'u-int',
    contacto: 'Omar Haddad', telefono: '+971 4 388 1520', email: 'info@gulfmedtech.demo', antiguedad_dias: 195,
    contactos: [
      { nombre: 'Omar Haddad', cargo: 'Managing Director', email: 'ohaddad@gulfmedtech.demo', telefono: '+971 4 388 1520', principal: true },
      { nombre: 'Priya Raman', cargo: 'Regulatory Affairs (MOHAP)', email: 'regulatory@gulfmedtech.demo', telefono: '+971 50 774 2381', principal: false },
      { nombre: 'Khalid Al Suwaidi', cargo: 'Hospital Sales', email: 'ksuwaidi@gulfmedtech.demo', telefono: '+971 55 210 9934', principal: false },
    ],
  },
  {
    id: 'c-19', nombre: 'Iberia Maxilofacial S.L.', tipo: 'DISTRIBUIDOR', nit: 'B87654321', pais: 'ES', ciudad: 'Madrid', departamento: 'Comunidad de Madrid',
    moneda: 'EUR', plazo_dias: 60, cupo: 60_000, territorio: 'España y Portugal', exclusivo: true, incoterm: 'DAP Madrid (MAD)', contrato_vence: null, ejecutivo_id: 'u-int',
    contacto: 'Álvaro Ibáñez', telefono: '+34 91 555 2038', email: 'info@iberiamaxilofacial.demo', antiguedad_dias: 240,
    contactos: [
      { nombre: 'Álvaro Ibáñez', cargo: 'Director comercial', email: 'aibanez@iberiamaxilofacial.demo', telefono: '+34 91 555 2038', principal: true },
      { nombre: 'Lucía Ferrer Soler', cargo: 'Responsable técnica (AEMPS)', email: 'regulatorio@iberiamaxilofacial.demo', telefono: '+34 600 214 876', principal: false },
      { nombre: 'Marc Puig', cargo: 'Logística y aduanas', email: 'logistica@iberiamaxilofacial.demo', telefono: '+34 93 410 7765', principal: false },
    ],
  },
]

/** Días en que vence el contrato o convenio, relativos a hoy (alerta comercial si ≤ 60) */
/** Contratos de distribución (los clientes finales contratan con el distribuidor, no con Innmetec) */
export const CONTRATO_VENCE_DIAS: Record<string, number> = {
  'c-20': 280, 'c-21': 52, 'c-24': 340, 'c-25': 610, 'c-26': 150,
  'c-07': 520, 'c-08': 700, 'c-09': 250, 'c-10': 900, 'c-19': 1_000,
}

/** Mezcla de exportación por país (líneas de alto valor en Dubái) */
export const MEZCLA_PAIS: Partial<Record<Pais, [string, number][]>> = {
  AE: [['p-cr-peek-m', 6], ['p-cr-peek-xl', 6], ['p-cr-peek-xxl', 5], ['p-atm-s', 4], ['p-atm-l', 6], ['p-atm-l-per', 4], ['p-man-reco', 4], ['p-orb-malar', 3]],
}

/** Peso de cada país dentro de las exportaciones */
export const PESO_EXPORTACION: [Exclude<Pais, 'CO'>, number][] = [['EC', 3], ['PE', 4], ['DO', 2.2], ['AE', 3.2], ['ES', 2.6]]

/** Instituciones de Colombia: las clínicas que aparecen en la fuente, por ciudad */
export const INSTITUCIONES: Institucion[] = [
  { id: 'ic-01', nombre: 'Hospital General del Norte',               ciudad: 'Barranquilla', pais: 'CO' },
  { id: 'ic-40', nombre: 'Fundación Valle del Lili',                 ciudad: 'Cali', pais: 'CO' },
  { id: 'ic-41', nombre: 'Clínica Imbanaco',                         ciudad: 'Cali', pais: 'CO' },
  { id: 'ic-42', nombre: 'Hospital Universitario del Valle',         ciudad: 'Cali', pais: 'CO' },
  { id: 'ic-43', nombre: 'Clínica San Francisco',                    ciudad: 'Tuluá', pais: 'CO' },
  { id: 'ic-44', nombre: 'Clínica Palma Real',                       ciudad: 'Palmira', pais: 'CO' },
  { id: 'ic-45', nombre: 'Hospital Federico Lleras Acosta',          ciudad: 'Ibagué', pais: 'CO' },
  { id: 'ic-46', nombre: 'Clínica Tolima',                           ciudad: 'Ibagué', pais: 'CO' },
  { id: 'ic-02', nombre: 'Clínica Bonnadona',                        ciudad: 'Barranquilla', pais: 'CO' },
  { id: 'ic-03', nombre: 'Clínica Portoazul Auna',                   ciudad: 'Barranquilla', pais: 'CO' },
  { id: 'ic-04', nombre: 'Clínica La Misericordia Internacional',    ciudad: 'Barranquilla', pais: 'CO' },
  { id: 'ic-05', nombre: 'Clínica Centro',                           ciudad: 'Barranquilla', pais: 'CO' },
  { id: 'ic-06', nombre: 'Clínica Crecer',                           ciudad: 'Cartagena', pais: 'CO' },
  { id: 'ic-07', nombre: 'Clínica Medihelp',                         ciudad: 'Cartagena', pais: 'CO' },
  { id: 'ic-08', nombre: 'Hospital Infantil Napoleón Franco Pareja', ciudad: 'Cartagena', pais: 'CO' },
  { id: 'ic-09', nombre: 'Clínica San José de Torices',              ciudad: 'Cartagena', pais: 'CO' },
  { id: 'ic-10', nombre: 'Clínica Universitaria Medicina Integral',  ciudad: 'Cartagena', pais: 'CO' },
  { id: 'ic-11', nombre: 'Clínica de Trauma y Fracturas',            ciudad: 'Montería', pais: 'CO' },
  { id: 'ic-12', nombre: 'Clínica Auna Montería',                    ciudad: 'Montería', pais: 'CO' },
  { id: 'ic-13', nombre: 'Clínica del Río',                          ciudad: 'Montería', pais: 'CO' },
  { id: 'ic-14', nombre: 'Clínica Salud Social',                     ciudad: 'Sincelejo', pais: 'CO' },
  { id: 'ic-15', nombre: 'Clínica Especializada La Concepción',      ciudad: 'Sincelejo', pais: 'CO' },
  { id: 'ic-16', nombre: 'Clínica Avidanti',                         ciudad: 'Santa Marta', pais: 'CO' },
  { id: 'ic-17', nombre: 'Clínica Mar Caribe',                       ciudad: 'Santa Marta', pais: 'CO' },
  { id: 'ic-18', nombre: 'Hospital Rosario Pumarejo de López',       ciudad: 'Valledupar', pais: 'CO' },
  { id: 'ic-19', nombre: 'Clínica Cedes',                            ciudad: 'Riohacha', pais: 'CO' },
  { id: 'ic-20', nombre: 'Clínica Mediport',                         ciudad: 'Bogotá', pais: 'CO' },
  { id: 'ic-21', nombre: 'Clínica Colsubsidio Calle 100',            ciudad: 'Bogotá', pais: 'CO' },
  { id: 'ic-22', nombre: 'Hospital San Rafael',                      ciudad: 'Bogotá', pais: 'CO' },
  { id: 'ic-23', nombre: 'Hospital Infantil San José',               ciudad: 'Bogotá', pais: 'CO' },
  { id: 'ic-24', nombre: 'Clínica Nueva',                            ciudad: 'Bogotá', pais: 'CO' },
  { id: 'ic-25', nombre: 'Hospital San Rafael de Tunja',             ciudad: 'Tunja', pais: 'CO' },
  { id: 'ic-26', nombre: 'Clínica San Rafael Sede Megacentro',       ciudad: 'Pereira', pais: 'CO' },
  { id: 'ic-27', nombre: 'Clínica de la Presentación',               ciudad: 'Pereira', pais: 'CO' },
  { id: 'ic-28', nombre: 'Clínica Central del Quindío',              ciudad: 'Armenia', pais: 'CO' },
  { id: 'ic-29', nombre: 'Hospital San Juan de Dios de Armenia',     ciudad: 'Armenia', pais: 'CO' },
  { id: 'ic-30', nombre: 'Clínica Ospedale',                         ciudad: 'Manizales', pais: 'CO' },
  { id: 'ic-31', nombre: 'Clínica Las Vegas',                        ciudad: 'Medellín', pais: 'CO' },
  { id: 'ic-32', nombre: 'INDEC',                                    ciudad: 'Medellín', pais: 'CO' },
  { id: 'ic-33', nombre: 'Hospital General de Medellín',             ciudad: 'Medellín', pais: 'CO' },
  { id: 'ic-34', nombre: 'Incodol',                                  ciudad: 'Medellín', pais: 'CO' },
  { id: 'ic-35', nombre: 'IQ Interquirófanos',                       ciudad: 'Medellín', pais: 'CO' },
  { id: 'ic-36', nombre: 'Clínica Medellín',                         ciudad: 'Medellín', pais: 'CO' },
  { id: 'ic-37', nombre: 'Clínica del Norte',                        ciudad: 'Bello', pais: 'CO' },
  { id: 'ic-38', nombre: 'Clínica Somer',                            ciudad: 'Rionegro', pais: 'CO' },
  { id: 'ic-39', nombre: 'Hospital San Juan de Dios de Rionegro',    ciudad: 'Rionegro', pais: 'CO' },
  // Exportación (nombres simulados)
  { id: 'i-21', nombre: 'Clínica Pacífico Sur',               ciudad: 'Lima', pais: 'PE' },
  { id: 'i-22', nombre: 'Hospital Rímac Central',             ciudad: 'Lima', pais: 'PE' },
  { id: 'i-23', nombre: 'Clínica Chachani',                   ciudad: 'Arequipa', pais: 'PE' },
  { id: 'i-31', nombre: 'Hospital Clínica Estero Salado',     ciudad: 'Guayaquil', pais: 'EC' },
  { id: 'i-32', nombre: 'Centro Médico Malecón Sur',          ciudad: 'Guayaquil', pais: 'EC' },
  { id: 'i-33', nombre: 'Clínica Pichincha Norte',            ciudad: 'Quito', pais: 'EC' },
  { id: 'i-41', nombre: 'Centro Médico Costa Caribe',         ciudad: 'Santo Domingo', pais: 'DO' },
  { id: 'i-42', nombre: 'Hospital Ozama Especializado',       ciudad: 'Santo Domingo', pais: 'DO' },
  { id: 'i-43', nombre: 'Clínica Cibao Central',              ciudad: 'Santiago de los Caballeros', pais: 'DO' },
  { id: 'i-51', nombre: 'Creek Specialty Hospital',           ciudad: 'Dubái', pais: 'AE' },
  { id: 'i-52', nombre: 'Marina Craniofacial Center',         ciudad: 'Dubái', pais: 'AE' },
  { id: 'i-53', nombre: 'Corniche Surgical Hospital',         ciudad: 'Abu Dabi', pais: 'AE' },
  { id: 'i-61', nombre: 'Hospital Universitario Castellana',  ciudad: 'Madrid', pais: 'ES' },
  { id: 'i-62', nombre: 'Clínica Retiro Maxilofacial',        ciudad: 'Madrid', pais: 'ES' },
  { id: 'i-63', nombre: 'Hospital Litoral Mediterráneo',      ciudad: 'Barcelona', pais: 'ES' },
  { id: 'i-64', nombre: 'Clínica Turia',                      ciudad: 'Valencia', pais: 'ES' },
]

/** Especialistas de los mercados de exportación (simulados) */
export const ESPECIALISTAS_INT: Omit<Especialista, 'id'>[] = [
  { nombre: 'Dr. Luis Alberto Paredes', especialidad: 'Neurocirugía', registro_medico: 'CMP 041872', ciudad: 'Lima', pais: 'PE' },
  { nombre: 'Dra. Rocío Mendoza', especialidad: 'Cirugía maxilofacial', registro_medico: 'COP 18823', ciudad: 'Lima', pais: 'PE' },
  { nombre: 'Dr. César Ugarte', especialidad: 'Cirugía maxilofacial', registro_medico: 'COP 20117', ciudad: 'Arequipa', pais: 'PE' },
  { nombre: 'Dr. Andrés Villavicencio', especialidad: 'Neurocirugía', registro_medico: 'MSP 0917-2208', ciudad: 'Guayaquil', pais: 'EC' },
  { nombre: 'Dra. María José Cevallos', especialidad: 'Cirugía maxilofacial', registro_medico: 'MSP 1715-4471', ciudad: 'Quito', pais: 'EC' },
  { nombre: 'Dr. Xavier Moncayo', especialidad: 'Cirugía maxilofacial', registro_medico: 'MSP 0920-1183', ciudad: 'Guayaquil', pais: 'EC' },
  { nombre: 'Dr. Rafael Almonte', especialidad: 'Neurocirugía', registro_medico: 'Exequátur 214-09', ciudad: 'Santo Domingo', pais: 'DO' },
  { nombre: 'Dra. Carolina Tavárez', especialidad: 'Cirugía maxilofacial', registro_medico: 'Exequátur 388-15', ciudad: 'Santiago de los Caballeros', pais: 'DO' },
  { nombre: 'Dr. Hassan Mahmoud', especialidad: 'Neurocirugía', registro_medico: 'DHA-P-0041873', ciudad: 'Dubái', pais: 'AE' },
  { nombre: 'Dr. Arjun Menon', especialidad: 'Cirugía maxilofacial', registro_medico: 'DHA-P-0063390', ciudad: 'Dubái', pais: 'AE' },
  { nombre: 'Dra. Leila Nasser', especialidad: 'Cirugía plástica', registro_medico: 'DOH-P-0028815', ciudad: 'Abu Dabi', pais: 'AE' },
  { nombre: 'Dr. Faisal Al Marzouqi', especialidad: 'Cirugía de cabeza y cuello', registro_medico: 'DHA-P-0052244', ciudad: 'Dubái', pais: 'AE' },
  { nombre: 'Dr. Javier Montes Arriaga', especialidad: 'Neurocirugía', registro_medico: 'Colegiado 28/45127', ciudad: 'Madrid', pais: 'ES' },
  { nombre: 'Dr. Pablo Iturbe', especialidad: 'Cirugía maxilofacial', registro_medico: 'Colegiado 28/51903', ciudad: 'Madrid', pais: 'ES' },
  { nombre: 'Dra. Elena Ruiz-Castellano', especialidad: 'Cirugía maxilofacial', registro_medico: 'Colegiado 08/39214', ciudad: 'Barcelona', pais: 'ES' },
  { nombre: 'Dra. Nuria Ferrer', especialidad: 'Neurocirugía', registro_medico: 'Colegiado 46/22871', ciudad: 'Valencia', pais: 'ES' },
]

/**
 * Registros sanitarios por país y línea (simulados). Días relativos a hoy:
 * otorgado = hoy + otorgado_dias (null = en trámite); vence = otorgado + 5 años, o hoy + vence_dias.
 */
export const REGISTROS_BASE: { pais: Pais; linea: Linea; otorgado_dias: number | null; vence_dias?: number }[] = [
  ...(['CRANEAL', 'ATM', 'MANDIBULAR', 'ORTOGNATICA', 'ORBITA', 'ORTOPEDIA', 'BIOMODELO'] as Linea[]).map((linea, i) => ({ pais: 'CO' as Pais, linea, otorgado_dias: -1_400 + i * 60 })),
  { pais: 'EC', linea: 'CRANEAL', otorgado_dias: -1_780, vence_dias: 52 },
  { pais: 'EC', linea: 'ORTOGNATICA', otorgado_dias: -900 },
  { pais: 'EC', linea: 'MANDIBULAR', otorgado_dias: -420 },
  { pais: 'EC', linea: 'ATM', otorgado_dias: -230 },
  { pais: 'EC', linea: 'BIOMODELO', otorgado_dias: -900 },
  { pais: 'EC', linea: 'ORTOPEDIA', otorgado_dias: null },
  { pais: 'PE', linea: 'CRANEAL', otorgado_dias: -500 },
  { pais: 'PE', linea: 'ORTOGNATICA', otorgado_dias: -480 },
  { pais: 'PE', linea: 'ATM', otorgado_dias: -320 },
  { pais: 'PE', linea: 'MANDIBULAR', otorgado_dias: -320 },
  { pais: 'PE', linea: 'BIOMODELO', otorgado_dias: -480 },
  { pais: 'PE', linea: 'ORBITA', otorgado_dias: null },
  { pais: 'DO', linea: 'CRANEAL', otorgado_dias: -360 },
  { pais: 'DO', linea: 'ORTOGNATICA', otorgado_dias: -360 },
  { pais: 'DO', linea: 'BIOMODELO', otorgado_dias: -360 },
  { pais: 'DO', linea: 'ATM', otorgado_dias: null },
  { pais: 'AE', linea: 'CRANEAL', otorgado_dias: -210 },
  { pais: 'AE', linea: 'ATM', otorgado_dias: -210 },
  { pais: 'AE', linea: 'MANDIBULAR', otorgado_dias: -210 },
  { pais: 'AE', linea: 'ORBITA', otorgado_dias: -150 },
  { pais: 'AE', linea: 'ORTOGNATICA', otorgado_dias: null },
  { pais: 'ES', linea: 'CRANEAL', otorgado_dias: -300 },
  { pais: 'ES', linea: 'ORBITA', otorgado_dias: -300 },
  { pais: 'ES', linea: 'MANDIBULAR', otorgado_dias: -260 },
  { pais: 'ES', linea: 'ORTOGNATICA', otorgado_dias: -260 },
  { pais: 'ES', linea: 'BIOMODELO', otorgado_dias: -260 },
  { pais: 'ES', linea: 'ATM', otorgado_dias: null },
]

/** Nombres para pacientes simulados de los mercados de exportación */
export const NOMBRES_AE_F = ['Fatima', 'Mariam', 'Aisha', 'Noura', 'Layla', 'Priya', 'Sara', 'Hind', 'Ananya', 'Reem']
export const NOMBRES_AE_M = ['Ahmed', 'Mohammed', 'Khalid', 'Omar', 'Yousef', 'Rashid', 'Arjun', 'Rahul', 'Saeed', 'Tariq']
export const APELLIDOS_POR_PAIS: Record<Exclude<Pais, 'CO'>, string[]> = {
  AE: ['Al Mansoori', 'Al Hashimi', 'Al Shamsi', 'Haddad', 'Khan', 'Nair', 'Al Mazrouei', 'Saleh', 'Farouk', 'Rahman', 'Al Ketbi', 'Pillai'],
  PE: ['Quispe', 'Huamán', 'Mamani', 'Flores', 'Chávez', 'Rojas', 'Vargas', 'Ramos', 'Paredes', 'Salazar', 'Torres', 'Castillo'],
  EC: ['Andrade', 'Cevallos', 'Moncayo', 'Villacís', 'Zambrano', 'Mora', 'Paredes', 'Jaramillo', 'Benítez', 'Ortiz', 'Vera', 'Macías'],
  DO: ['Rosario', 'Peralta', 'Almonte', 'Tavárez', 'De los Santos', 'Batista', 'Féliz', 'Guzmán', 'Mejía', 'Reyes', 'Polanco', 'Núñez'],
  ES: ['García', 'Fernández', 'López', 'Martín', 'Sánchez', 'Pérez', 'Gómez', 'Ruiz', 'Díaz', 'Moreno', 'Álvarez', 'Romero', 'Navarro', 'Torres'],
}

export const ESPECIALIDADES_POR_LINEA: Record<string, string[]> = {
  CRANEAL: ['Neurocirugía'],
  ATM: ['Cirugía maxilofacial'],
  MANDIBULAR: ['Cirugía maxilofacial', 'Cirugía de cabeza y cuello'],
  ORTOGNATICA: ['Cirugía maxilofacial'],
  ORBITA: ['Cirugía maxilofacial', 'Cirugía plástica'],
  ORTOPEDIA: ['Ortopedia y traumatología'],
  BIOMODELO: ['Cirugía maxilofacial', 'Neurocirugía'],
}

export type EspecialistaBase = Especialista

export const EQUIPOS_BASE: Omit<Equipo, 'ultima_calibracion' | 'proxima_calibracion' | 'ultimo_mantenimiento' | 'proximo_mantenimiento'>[] = [
  { id: 'eq-01', codigo: 'EQ-DIS-01', nombre: 'Estación de diseño y planeación 3D', tipo: 'Software / estación', marca: 'Workstation Dell Precision', serie: 'DP7865-0021', ubicacion: 'Laboratorio de diseño', procesos: ['DISENO', 'PLANEACION'] },
  { id: 'eq-02', codigo: 'EQ-IMP-01', nombre: 'Impresora 3D alta temperatura (PEEK) #1', tipo: 'Impresora FFF', marca: 'Apium P220', serie: 'AP220-1187', ubicacion: 'Sala limpia', procesos: ['FABRICACION'] },
  { id: 'eq-03', codigo: 'EQ-IMP-02', nombre: 'Impresora 3D alta temperatura (PEEK) #2', tipo: 'Impresora FFF', marca: 'Apium P220', serie: 'AP220-1342', ubicacion: 'Sala limpia', procesos: ['FABRICACION'] },
  { id: 'eq-04', codigo: 'EQ-SLA-01', nombre: 'Impresora de resina (guías y biomodelos)', tipo: 'Impresora SLA', marca: 'Formlabs Form 3B+', serie: 'F3B-55120', ubicacion: 'Laboratorio de prototipos', procesos: ['FABRICACION'] },
  { id: 'eq-05', codigo: 'EQ-CNC-01', nombre: 'Centro de mecanizado CNC 5 ejes', tipo: 'CNC', marca: 'Haas UMC-500', serie: 'HUMC-30871', ubicacion: 'Taller de mecanizado', procesos: ['FABRICACION'] },
  { id: 'eq-06', codigo: 'EQ-MOL-01', nombre: 'Estación de moldeo de PMMA', tipo: 'Moldeo', marca: 'Fabricación propia', serie: 'INN-MOL-002', ubicacion: 'Sala limpia', procesos: ['FABRICACION'] },
  { id: 'eq-07', codigo: 'EQ-EST-01', nombre: 'Autoclave de vapor', tipo: 'Esterilización', marca: 'Tuttnauer 3870', serie: 'TT3870-99812', ubicacion: 'Central de esterilización', procesos: ['ESTERILIZACION'] },
  { id: 'eq-08', codigo: 'EQ-MET-01', nombre: 'Brazo de medición por coordenadas', tipo: 'Metrología', marca: 'Faro Quantum', serie: 'FQ-77410', ubicacion: 'Laboratorio de calidad', procesos: ['LIBERACION'] },
  { id: 'eq-09', codigo: 'EQ-BAL-01', nombre: 'Balanza analítica', tipo: 'Metrología', marca: 'Ohaus Explorer', serie: 'OH-EX224-5521', ubicacion: 'Almacén de materias primas', procesos: ['LIBERACION'] },
]

export const NOMBRES_F = ['María', 'Luz', 'Ana', 'Diana', 'Claudia', 'Sandra', 'Paola', 'Carolina', 'Andrea', 'Daniela', 'Valentina', 'Laura', 'Juliana', 'Natalia', 'Sofía', 'Gloria', 'Martha', 'Yolanda', 'Adriana', 'Lina', 'Marcela', 'Isabel', 'Camila', 'Mónica', 'Patricia', 'Rosa', 'Esperanza', 'Viviana', 'Tatiana', 'Ximena']
export const NOMBRES_M = ['Juan', 'Carlos', 'Luis', 'Jorge', 'Andrés', 'Diego', 'Felipe', 'Santiago', 'Sebastián', 'Alejandro', 'Daniel', 'David', 'Camilo', 'Óscar', 'Mauricio', 'Ricardo', 'Hernán', 'Fabio', 'Jairo', 'Wilson', 'Édgar', 'Gustavo', 'Nicolás', 'Mateo', 'Esteban', 'Álvaro', 'Rubén', 'Iván', 'Hugo', 'Fernando']
export const SEGUNDOS = ['José', 'Alberto', 'Andrés', 'Fernando', 'Antonio', 'Esteban', 'Eduardo', 'Mauricio', 'Alejandra', 'Fernanda', 'Lucía', 'Cristina', 'Patricia', 'Carolina', 'Elena', 'Marcela']
export const APELLIDOS = ['Gómez', 'Rodríguez', 'Martínez', 'García', 'López', 'Hernández', 'González', 'Pérez', 'Sánchez', 'Ramírez', 'Torres', 'Díaz', 'Moreno', 'Vargas', 'Rojas', 'Castro', 'Jiménez', 'Ortiz', 'Ruiz', 'Álvarez', 'Muñoz', 'Mejía', 'Restrepo', 'Ospina', 'Cardona', 'Giraldo', 'Zapata', 'Arango', 'Pineda', 'Montoya', 'Cárdenas', 'Salazar', 'Quintero', 'Valencia', 'Cabrera', 'Barrios', 'Polo', 'De la Hoz', 'Navarro', 'Ariza', 'Charris', 'Mendoza', 'Herrera', 'Peña', 'Acosta', 'Suárez', 'Reyes', 'Correa']
