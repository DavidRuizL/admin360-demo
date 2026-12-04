import type { CotizacionView } from '@/lib/mock/server'
import { PAISES } from '@/lib/constants'
import { formatCOP, formatDate, formatMoney } from '@/lib/utils'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

const AZUL: [number, number, number] = [2, 116, 190]
const OSCURO: [number, number, number] = [29, 52, 97]

async function logoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch('/logo-innmetec.jpg')
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result as string)
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

function encabezado(doc: jsPDF, logo: string | null, titulo: string, subtitulo: string) {
  if (logo) doc.addImage(logo, 'JPEG', 14, 10, 32, 16)
  doc.setTextColor(...OSCURO)
  doc.setFontSize(15)
  doc.setFont('helvetica', 'bold')
  doc.text(titulo, 196, 17, { align: 'right' })
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(110)
  doc.text(subtitulo, 196, 23, { align: 'right' })
  doc.setDrawColor(...AZUL)
  doc.setLineWidth(0.6)
  doc.line(14, 30, 196, 30)
}

function pie(doc: jsPDF) {
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setFontSize(7.5)
    doc.setTextColor(150)
    doc.text('Innmetec · Admin 360 — Documento generado a demanda desde datos registrados (demo con datos simulados)', 14, 288)
    doc.text(`Página ${i} de ${n}`, 196, 288, { align: 'right' })
  }
}

export async function exportCotizacion(c: CotizacionView) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const logo = await logoDataUrl()
  const usd = c.moneda !== 'COP'
  const nombreMoneda = c.moneda === 'EUR' ? 'Euros (EUR)' : 'Dólares estadounidenses (USD)'
  const m = (v: number) => formatMoney(v, c.moneda)
  encabezado(doc, logo, usd ? `Cotización de exportación ${c.numero}` : `Cotización ${c.numero}`, `Fecha ${formatDate(c.fecha)} · ${usd ? `Lista de exportación ${c.moneda}` : 'Lista de precios'} ${c.lista_anio}`)

  autoTable(doc, {
    startY: 36,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.2 },
    columnStyles: { 0: { fontStyle: 'bold', textColor: OSCURO, cellWidth: 34 }, 2: { fontStyle: 'bold', textColor: OSCURO, cellWidth: 30 } },
    body: [
      ['Cliente', c.cliente.nombre, 'Institución', c.institucion.nombre],
      ['Paciente', `${c.paciente.nombre} (${c.paciente.documento})`, 'Especialista', `${c.especialista.nombre} · ${c.especialista.especialidad}`],
      ['Ciudad', `${c.ciudad} (${PAISES[c.cliente.pais].nombre})`, 'Cirugía tentativa', formatDate(c.fecha_cirugia)],
      ['Forma de pago', c.forma_pago, 'Ejecutivo', c.comercial.nombre],
      ...(usd ? [['Incoterm', c.cliente.incoterm ?? 'CIP', 'Moneda', nombreMoneda]] : []),
    ],
  })

  const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6
  autoTable(doc, {
    startY: y,
    head: [['#', 'Descripción', 'Cant.', 'Valor unitario', 'Valor total']],
    body: c.items.map((i, k) => [String(k + 1), i.descripcion, String(i.cantidad), m(i.precio_moneda), m(i.precio_moneda * i.cantidad)]),
    headStyles: { fillColor: AZUL, fontSize: 9 },
    styles: { fontSize: 9 },
    columnStyles: { 0: { cellWidth: 8 }, 2: { halign: 'center', cellWidth: 14 }, 3: { halign: 'right', cellWidth: 32 }, 4: { halign: 'right', cellWidth: 32 } },
    foot: [
      ['', '', '', 'Subtotal', m(c.subtotal_moneda)],
      ...(c.descuento_pct ? [['', '', '', `Descuento ${c.descuento_pct}%`, `- ${m(c.subtotal_moneda - c.total_moneda)}`]] : []),
      ['', '', '', usd ? `TOTAL ${c.moneda}` : 'TOTAL', m(c.total_moneda)],
    ],
    footStyles: { fillColor: [242, 245, 247], textColor: OSCURO, fontStyle: 'bold', halign: 'right', fontSize: 9 },
  })

  const y2 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
  doc.setFontSize(8.5)
  doc.setTextColor(90)
  const condiciones = usd
    ? [
        'Condiciones: dispositivo médico a la medida fabricado bajo ISO 13485. Incluye diseño, planeación virtual con el especialista,',
        `fabricación, esterilización, liberación y despacho internacional ${c.cliente.incoterm ?? 'CIP'}. Validez de la oferta: 30 días.`,
        `Documentos: factura comercial, certificado de origen, CoA y registro sanitario ${PAISES[c.cliente.pais].autoridad}. Valores en ${c.moneda}.`,
        `Lista de exportación ${c.lista_anio}. Referencia Zoho CRM: ${c.zoho_id}.`,
      ]
    : [
        'Condiciones: dispositivo médico a la medida fabricado bajo ISO 13485. Incluye diseño, planeación virtual con el especialista,',
        'fabricación, esterilización, liberación y entrega en la institución. Validez de la oferta: 30 días.',
        `Precios de la lista vigente ${c.lista_anio} (actualización anual compuesta). Referencia Zoho CRM: ${c.zoho_id}.`,
      ]
  condiciones.forEach((t, i) => doc.text(t, 14, y2 + i * 4.5))
  pie(doc)
  doc.save(`${c.numero}.pdf`)
}

export async function exportListado(titulo: string, filtros: string | undefined, head: string[], body: (string | number)[][], archivo: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
  const logo = await logoDataUrl()
  if (logo) doc.addImage(logo, 'JPEG', 14, 8, 28, 14)
  doc.setTextColor(...OSCURO)
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(titulo, 283, 14, { align: 'right' })
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(110)
  doc.text(`${filtros ? `Filtros: ${filtros} · ` : ''}Generado ${formatDate(new Date().toISOString().slice(0, 10))} · ${body.length} registros`, 283, 20, { align: 'right' })
  autoTable(doc, { startY: 26, head: [head], body: body.map((r) => r.map(String)), headStyles: { fillColor: AZUL, fontSize: 8 }, styles: { fontSize: 7.5 } })
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setFontSize(7)
    doc.setTextColor(150)
    doc.text(`Innmetec · Admin 360 · página ${i} de ${n}`, 283, 203, { align: 'right' })
  }
  doc.save(archivo)
}
