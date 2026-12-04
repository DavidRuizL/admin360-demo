# Admin 360 — demo funcional para Innmetec

Demo navegable de la Fase 1 del Admin 360. Usa el stack y las reglas de UX de C3 AulaPro (Next.js 14 App Router, TypeScript estricto, Tailwind, TanStack Query, Recharts, sonner, date-fns, jsPDF) con la paleta de Innmetec.

## Cómo correrlo

```bash
cd "Proyecto admin/admin360-demo"
npm install          # solo la primera vez
npm run build
npm start            # http://localhost:3100
```

En desarrollo: `npm run dev` (también en el puerto 3100).

En el login se elige un perfil (Gerencia, Comercial, Producción, Calidad o Cartera). Cada rol ve solo sus módulos. Cartera ve a los pacientes enmascarados.

## Datos

- **Precios de productos**: "PRECIO INNMETEC" de la hoja *Implantes a la medida* (seguimiento comercial y costeo 2022–2024). Para cada producto se usa el año de la fuente y se aplica **+5 % anual compuesto hasta el año actual**, redondeado a $10.000. Por ejemplo, el cráneo PEEK mediano pasa de $7.000.000 (2023) a $8.100.000 (2026).
- **Materiales**: el costo por gramo está calibrado para que el consumo por caso coincida con la columna "MATERIALES" del costeo de 2023. Recibe el mismo +5 % anual.
- **Clientes de Colombia (fuente real)**: los pagadores de la hoja con su nombre, tipo, ciudades, peso en las cotizaciones y tasa de aprobación. Medfix (distribuidor, ~27 %, aprobación ~38 %), Famisanar y EPS Sura (~15 % cada una, aprobación > 85 %), Hospital General del Norte, Salud Total, Savia Salud, Clínica Bonnadona, Hospital San Juan de Dios de Armenia, Audifarma, Neuroimplantes, Osteoequipos, Ortopédica Europea y Suplimax. Los pagadores que eran personas naturales se agrupan como *Particulares* sin nombres, y los pagadores con una o dos cotizaciones (13 %) se omiten; el resto conserva su proporción relativa. Las instituciones son las clínicas de la hoja por ciudad.
- **Exportación (simulada)**: un distribuidor por mercado (Ecuador, Perú, República Dominicana, Emiratos/Dubái y España); la hoja no incluye ventas al exterior.
- **Exportación**: se factura en USD (en EUR para España, con su propia tasa EUR/COP) con la *lista de exportación* = precio vigente × (1 + recargo de exportación, 8 % por defecto) ÷ TRM de referencia del año, redondeado a US$ 10. Cada cotización y factura guarda su TRM; los consolidados se muestran en COP.
- **Registros sanitarios** por país y línea (INVIMA, ARCSA, DIGEMID, DIGEMAPS, MOHAP). Una línea sin registro vigente no se puede cotizar en ese país.
- **Simulados**: pacientes, especialistas, personal, contactos (por cargo), NIT (sin dato), interacciones, quejas, registros sanitarios, distribuidores de exportación y TRM. No se copió ningún dato personal de la fuente.
- Se generan unos 18 meses de operación hasta hoy: ~450 cotizaciones (~28 % de exportación), ~250 casos, lotes, kárdex, facturas, recaudos, interacciones con cada cliente y bitácora.
- **Persistencia**: lo que se registra se guarda en el navegador (localStorage). Para volver al estado inicial: *Configuración → Restablecer datos*.

## Backend

El backend está simulado en el navegador ([src/lib/mock/server.ts](src/lib/mock/server.ts)). Usa el mismo contrato que la API de C3 (`{ ok, data, meta }`) y aplica las reglas de la Fase 1:

- personal autorizado por proceso, y quien verifica es distinto de quien ejecuta;
- equipos con calibración o mantenimiento vencido bloqueados; los equipos nuevos se registran con su hoja de vida (procesos, materiales que procesa, frecuencias y última calibración) y solo aparecen en las etapas y materiales que les corresponden;
- lotes vencidos o sin inspección bloqueados, con consumo FEFO;
- no se libera un caso con una no conformidad abierta;
- solo se cotizan líneas con registro sanitario vigente en el país del cliente;
- salud del cliente (0–100) calculada con tendencia de ventas, mora mayor a 30 días, días sin contacto, cupo y avance de la meta;
- quejas y reclamos con plazos (acuse en 2 días, cierre en 30 o 15 si es crítica), investigación, causa raíz, CAPA y respuesta al cliente; un posible evento adverso no avanza sin el reporte a la autoridad del país (tecnovigilancia);
- alertas operativas, financieras, de integración, comerciales (cliente sin contacto en 30 días, contrato o convenio por vencer) y regulatorias (registro por vencer).

Las vistas solo usan `api()` ([src/lib/api.ts](src/lib/api.ts)). Para conectar un backend NestJS real basta con cambiar ese archivo.

## Guion sugerido (≈15 min)

1. **Gerencia → Dashboard**: valor aprobado, conversión, facturado vs. recaudado y cartera vencida, con el selector *Todos / Colombia / Exportación*. Mezcla por línea y por país, próximas cirugías y alertas (campana).
2. **Clientes 360**: tarjetas con ventas, tendencia, meta y salud, con el mismo selector *Todos / Colombia / Internacional*. En *Todos* se ven 9 tarjetas con scroll; en *Colombia* e *Internacional*, 6 tarjetas y un mapa de calor en azules por participación de cada ciudad (clic en una ciudad para filtrar los clientes). El mapa de exportación incluye recuadros de Emiratos y España. Dentro de un distribuidor (p. ej. Gulf MedTech, Dubái) se ven los KPIs, el comportamiento de 18 meses, la mezcla, dónde opera, la salud explicada, la próxima acción, el registro sanitario del país, la actividad unificada y las pestañas de cotizaciones, casos, cartera, relación y contactos. Ecuamedical muestra el registro ARCSA craneal por vencer. Medfix concentra la mayor cantidad de cotizaciones con la menor aprobación; Famisanar y EPS Sura aprueban casi todo. En Salud Total (sin contacto hace más de 30 días) registrar una visita sube su puntaje en vivo.
3. **Listas de precios**: el precio de la fuente y su evolución 2023 → 2026 con +5 % anual. El costo de materiales se actualiza igual.
4. **Comercial → Clientes 360 → Gulf MedTech → Nueva cotización**: queda en USD con Incoterm. Ortognática aparece bloqueada porque el registro MOHAP está en trámite. Se puede descargar el PDF de exportación y luego **Aprobar y abrir caso**.
5. **Calidad → Quejas y reclamos**: indicadores (abiertas, fuera de plazo, cumplimiento, tiempo de cierre y satisfacción), recibidas vs. cerradas y quejas por tipo y por cliente. Abrir la queja crítica de Famisanar: no deja registrar la causa raíz sin el reporte a INVIMA. Al registrarlo avanza a acción correctiva (CAPA) y se cierra con la respuesta y la satisfacción del cliente. Desde la queja se ven los lotes del caso y cuántos casos más los usaron. En el 360 de Caribe Ortho (pestaña Quejas) registrar una queja baja su puntaje de salud.
6. **Producción → Casos**: se abre el caso nuevo y se registra cada etapa. En Fabricación se sugieren los lotes por FEFO. En un caso de ortognática la impresora SLA aparece bloqueada por calibración vencida; al registrar la calibración en *Equipos* queda habilitada. En *Equipos → Nuevo equipo* se registra, por ejemplo, una tercera impresora PEEK, que aparece de inmediato como opción al fabricar un caso de PEEK. Al final se descarga el batch record y el acta.
7. **Trazabilidad**: se busca el lote usado (PK-…) y se ven todos los casos y pacientes en que se usó. Hacia atrás: caso → lotes, equipos y personas.
8. **Inventario**: stock por gramos frente al mínimo, recepción de un lote sin inspección (queda bloqueado) y su aprobación.
9. **Cartera → Sincronizar ahora**: la factura de Siigo se vincula por código de caso. Con el filtro *Exportación USD* el recaudo se registra en dólares a la TRM de la factura.
10. **Configuración**: cambiar el incremento anual o el recargo de exportación recalcula las listas. También están la bitácora inmutable y el personal autorizado.
