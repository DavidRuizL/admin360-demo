import type { CasoDetalle } from '@/lib/mock/server'
import { ETAPA } from '@/lib/constants'
import { formatDate, formatNum } from '@/lib/utils'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

const AZUL: [number, number, number] = [2, 116, 190]
const OSCURO: [number, number, number] = [29, 52, 97]

/** Batch record del caso (y acta de entrega si ya fue entregado), generado a demanda desde los registros */
export async function exportBatchRecord(c: CasoDetalle) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  try {
    const blob = await (await fetch('/logo-innmetec.jpg')).blob()
    const data = await new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(blob) })
    doc.addImage(data, 'JPEG', 14, 10, 32, 16)
  } catch { /* sin logo */ }
  doc.setTextColor(...OSCURO)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text(`Batch record ${c.codigo}`, 196, 17, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(110)
  doc.text(`${c.producto.nombre}`, 196, 23, { align: 'right' })
  doc.setDrawColor(...AZUL)
  doc.setLineWidth(0.6)
  doc.line(14, 30, 196, 30)

  autoTable(doc, {
    startY: 35,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.2 },
    columnStyles: { 0: { fontStyle: 'bold', textColor: OSCURO, cellWidth: 30 }, 2: { fontStyle: 'bold', textColor: OSCURO, cellWidth: 30 } },
    body: [
      ['Paciente', `${c.paciente.nombre} · ${c.paciente.documento}`, 'Cotización', c.cotizacion.numero],
      ['Cliente', c.cliente.nombre, 'Institución', c.institucion.nombre],
      ['Especialista', c.especialista.nombre, 'Cirugía', formatDate(c.fecha_cirugia)],
      ['Apertura', formatDate(c.apertura), 'Estado', c.entregado ? 'Entregado' : ETAPA[c.etapa].label],
    ],
  })

  const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5
  autoTable(doc, {
    startY: y,
    head: [['Etapa', 'Inicio / fin', 'Equipo', 'Condiciones', 'Ejecuta / verifica', 'Lotes (g)']],
    body: c.registros.map((r) => [
      r.etapa === 'ENTREGADO' ? 'Entrega' : ETAPA[r.etapa].label,
      `${r.inicio.slice(0, 16).replace('T', ' ')}\n${r.fin.slice(0, 16).replace('T', ' ')}`,
      r.equipo ? `${r.equipo.codigo}` : '—',
      r.condiciones,
      `${r.ejecuta}\n${r.verifica}`,
      r.consumos.map((k) => `${k.lote} (${formatNum(k.gramos)} g) ${k.certificado}`).join('\n') || '—',
    ]),
    headStyles: { fillColor: AZUL, fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 1.5 },
    columnStyles: { 0: { cellWidth: 22 }, 1: { cellWidth: 27 }, 2: { cellWidth: 18 }, 4: { cellWidth: 32 }, 5: { cellWidth: 34 } },
  })

  if (c.entregado) {
    const y2 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
    const ent = c.registros.find((r) => r.etapa === 'ENTREGADO')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...OSCURO)
    doc.text('Acta de entrega', 14, y2)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(70)
    doc.text(`Se entrega a ${c.institucion.nombre} el dispositivo "${c.producto.nombre}" del caso ${c.codigo},`, 14, y2 + 6)
    doc.text(`liberado por Calidad y esterilizado, el ${ent ? ent.fin.slice(0, 10) : ''}.`, 14, y2 + 11)
    doc.line(14, y2 + 30, 84, y2 + 30)
    doc.line(120, y2 + 30, 190, y2 + 30)
    doc.text('Entrega — Innmetec', 14, y2 + 35)
    doc.text('Recibe — Institución', 120, y2 + 35)
  }
  doc.setFontSize(7.5)
  doc.setTextColor(150)
  doc.text('Generado a demanda desde registros inmutables · Admin 360 (demo con datos simulados)', 14, 288)
  doc.save(`batch-record-${c.codigo}.pdf`)
}
