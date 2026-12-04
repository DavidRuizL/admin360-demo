'use client'

import { Badge, Dato, Field, inputCls, Section, SidePanel } from '@/components/shared/ui'
import { api, apiData, getApiError } from '@/lib/api'
import { ESTADO_COTIZACION, ETAPA, LINEA, MOTIVO_NO_APROBADA, MOTIVOS_NO_APROBADA } from '@/lib/constants'
import { exportCotizacion } from '@/lib/exportPdf'
import type { CasoView, CotizacionView } from '@/lib/mock/server'
import { formatCOP, formatDate, formatMoney } from '@/lib/utils'
import { Bandera } from '@/components/shared/Bandera'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ExternalLink, FileDown, XCircle } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

export function CotizacionDetalle({ id, onClose }: { id: string | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const [observaciones, setObservaciones] = useState('')
  const [modoNoAprobada, setModoNoAprobada] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [competidor, setCompetidor] = useState('')
  const [errorMotivo, setErrorMotivo] = useState<string | undefined>()

  const { data: c, isLoading } = useQuery({
    queryKey: ['cotizacion', id],
    queryFn: () => apiData<CotizacionView>(`/cotizaciones/${id}`),
    enabled: !!id,
  })

  useEffect(() => {
    setObservaciones(c?.observaciones ?? '')
    setModoNoAprobada(false)
    setMotivo('')
    setErrorMotivo(undefined)
  }, [c?.id, c?.observaciones])

  function invalidar() {
    queryClient.invalidateQueries({ queryKey: ['cotizaciones'] })
    queryClient.invalidateQueries({ queryKey: ['cotizacion', id] })
    queryClient.invalidateQueries({ queryKey: ['casos'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['alertas'] })
  }

  const aprobar = useMutation({
    mutationFn: async () => {
      const res = await api<CasoView>(`/cotizaciones/${id}/aprobar`, { method: 'POST', body: JSON.stringify({}) })
      if (!res.ok) throw new Error(getApiError(res))
      return res.data
    },
    onSuccess: (caso) => {
      invalidar()
      toast.success(`Caso ${caso.codigo} abierto en etapa de diseño`, {
        action: { label: 'Ver caso', onClick: () => router.push(`/casos?caso=${caso.id}`) },
      })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const actualizar = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const res = await api<CotizacionView>(`/cotizaciones/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
      if (!res.ok) throw new Error(getApiError(res))
      return res.data
    },
    onSuccess: (_d, body) => {
      invalidar()
      toast.success(body.estado === 'NO_APROBADA' ? 'Cotización marcada como no aprobada' : 'Cotización actualizada')
      setModoNoAprobada(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function confirmarNoAprobada() {
    if (!motivo) {
      setErrorMotivo('Selecciona el motivo')
      toast.error('Selecciona el motivo')
      return
    }
    actualizar.mutate({ estado: 'NO_APROBADA', motivo_no_aprobada: motivo, competidor: competidor || undefined, observaciones })
  }

  const editable = c?.estado === 'COTIZADA'

  return (
    <SidePanel
      open={!!id}
      onClose={onClose}
      titulo={c ? `${c.numero} · ${c.paciente.nombre}` : 'Cargando...'}
      subtitulo={c ? <Badge cfg={ESTADO_COTIZACION[c.estado]} /> : null}
      footer={
        c && (
          <>
            <button onClick={() => exportCotizacion(c)} className="mr-auto flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50">
              <FileDown className="h-3.5 w-3.5" /> PDF
            </button>
            {editable && !modoNoAprobada && (
              <>
                <button onClick={() => setModoNoAprobada(true)} className="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-[#e74c3c] hover:bg-red-50">
                  <XCircle className="h-4 w-4" /> No aprobada
                </button>
                <button onClick={() => aprobar.mutate()} disabled={aprobar.isPending} className="flex items-center gap-1.5 rounded-md bg-[#27ae60] px-4 py-2 text-sm font-medium text-white hover:bg-[#219150] disabled:opacity-50">
                  <CheckCircle2 className="h-4 w-4" /> {aprobar.isPending ? 'Abriendo caso...' : 'Aprobar y abrir caso'}
                </button>
              </>
            )}
            {editable && modoNoAprobada && (
              <>
                <button onClick={() => setModoNoAprobada(false)} className="rounded-md px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancelar</button>
                <button onClick={confirmarNoAprobada} disabled={actualizar.isPending} className="rounded-md bg-[#e74c3c] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">
                  Confirmar no aprobación
                </button>
              </>
            )}
            {c.estado === 'NO_APROBADA' && (
              <button onClick={() => actualizar.mutate({ estado: 'COTIZADA' })} className="rounded-md border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
                Reabrir seguimiento
              </button>
            )}
          </>
        )
      }
    >
      {isLoading || !c ? (
        <div className="space-y-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-4 animate-pulse rounded bg-gray-100" />)}</div>
      ) : (
        <>
          {c.caso && (
            <Link href={`/casos?caso=${c.caso.id}`} className="flex items-center justify-between rounded-lg border border-[#0274be]/20 bg-[#e6f2fa] px-3 py-2.5 text-sm hover:bg-[#d9ecf8]">
              <span>
                <span className="font-semibold text-[#0274be]">Caso {c.caso.codigo}</span>
                <span className="ml-2 text-xs text-gray-500">{c.caso.entregado ? 'Entregado' : `En ${ETAPA[c.caso.etapa].label.toLowerCase()}`}</span>
              </span>
              <ExternalLink className="h-4 w-4 text-[#0274be]" />
            </Link>
          )}

          <Section label="Paciente">
            <div className="grid grid-cols-2 gap-3">
              <Dato label="Nombre" value={c.paciente.nombre} />
              <Dato label="Documento" value={c.paciente.documento} />
              <Dato label="Edad" value={`${c.paciente.edad} años · ${c.paciente.sexo === 'F' ? 'Femenino' : 'Masculino'}`} />
              <Dato label="Ciudad" value={c.paciente.ciudad} />
            </div>
            {c.paciente.protegido && <p className="text-[11px] text-gray-400">Datos del paciente enmascarados para tu rol.</p>}
          </Section>

          <Section label="Solicitud (Zoho CRM)">
            <div className="grid grid-cols-2 gap-3">
              <Dato label="Distribuidor" value={<Link href={`/clientes/${c.cliente.id}`} className="flex items-center gap-1.5 text-[#0274be] hover:underline"><Bandera pais={c.cliente.pais} /> <span className="truncate">{c.cliente.nombre}</span></Link>} />
              {c.cuenta_final && <Dato label="Cliente final" value={<Link href={`/clientes/${c.cuenta_final.id}`} className="truncate text-[#0274be] hover:underline">{c.cuenta_final.nombre}</Link>} />}
              <Dato label="Institución" value={`${c.institucion.nombre} (${c.institucion.ciudad})`} />
              <Dato label="Especialista" value={`${c.especialista.nombre}`} />
              <Dato label="Especialidad" value={c.especialista.especialidad} />
              <Dato label="Ejecutivo" value={c.comercial.nombre} />
              <Dato label="ID Zoho" value={<span className="font-mono text-xs">{c.zoho_id}</span>} />
            </div>
          </Section>

          <Section label={`Ítems · ${c.moneda !== 'COP' ? `lista de exportación (${c.moneda})` : 'lista de precios'} ${c.lista_anio}`}>
            <div className="overflow-hidden rounded-lg border border-gray-100">
              {c.items.map((i) => (
                <div key={i.producto_id} className="flex items-start justify-between gap-3 border-b border-gray-50 px-3 py-2.5 last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm text-[#1d3461]">{i.descripcion}</p>
                    <p className="text-[11px]" style={{ color: LINEA[c.producto.linea].color }}>{LINEA[c.producto.linea].label} · cant. {i.cantidad}</p>
                  </div>
                  <p className="whitespace-nowrap text-sm font-medium text-[#1d3461]">{formatMoney(i.precio_moneda * i.cantidad, c.moneda)}</p>
                </div>
              ))}
              {c.descuento_pct > 0 && (
                <div className="flex justify-between bg-gray-50/60 px-3 py-1.5 text-xs text-gray-500">
                  <span>Descuento {c.descuento_pct}%</span>
                  <span>- {formatMoney(c.subtotal_moneda - c.total_moneda, c.moneda)}</span>
                </div>
              )}
              <div className="flex justify-between bg-gray-50/60 px-3 py-2 text-sm font-semibold text-[#1d3461]">
                <span>Total</span>
                <span>{formatMoney(c.total_moneda, c.moneda)}</span>
              </div>
              {c.moneda !== 'COP' && (
                <div className="flex justify-between border-t border-gray-50 px-3 py-1.5 text-[11px] text-gray-500">
                  <span>Equivalente COP · {c.moneda === 'EUR' ? 'EUR' : 'TRM'} {c.trm.toLocaleString('es-CO')} del {formatDate(c.fecha, 'dd MMM')}</span>
                  <span>{formatCOP(c.total)}</span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Dato label="Fecha de cotización" value={formatDate(c.fecha)} />
              <Dato label="Cirugía tentativa" value={formatDate(c.fecha_cirugia)} />
              <Dato label="Forma de pago" value={c.forma_pago} className={c.cliente.incoterm ? '' : 'col-span-2'} />
              {c.cliente.incoterm && <Dato label="Incoterm" value={c.cliente.incoterm} />}
            </div>
          </Section>

          {c.estado === 'NO_APROBADA' && c.motivo_no_aprobada && (
            <div className="rounded-lg border border-red-100 bg-[#fdf0ef] px-3 py-2 text-sm text-[#c0392b]">
              Motivo: <b>{MOTIVO_NO_APROBADA[c.motivo_no_aprobada].label}</b>{c.competidor && <> · adjudicado a {c.competidor}</>}
              <p className="text-[11px] text-[#c0392b]/80">{MOTIVO_NO_APROBADA[c.motivo_no_aprobada].ayuda}</p>
            </div>
          )}

          {modoNoAprobada && (
            <Section label="Motivo de no aprobación">
              <Field label="Motivo *" error={errorMotivo}>
                <select value={motivo} onChange={(e) => { setMotivo(e.target.value); setErrorMotivo(undefined) }} className={inputCls(!!errorMotivo)}>
                  <option value="">Selecciona...</option>
                  {MOTIVOS_NO_APROBADA.map((m) => <option key={m} value={m}>{MOTIVO_NO_APROBADA[m].label}</option>)}
                </select>
              </Field>
              {motivo && <p className="-mt-2 text-[11px] text-gray-400">{MOTIVO_NO_APROBADA[motivo as keyof typeof MOTIVO_NO_APROBADA].ayuda}</p>}
              {motivo === 'PRECIO' && (
                <Field label="¿A quién se adjudicó? (opcional)">
                  <input value={competidor} onChange={(e) => setCompetidor(e.target.value)} list="competidores" placeholder="Ej. Industrias Médicas Sampedro" className={inputCls(false)} />
                  <datalist id="competidores">{['Industrias Médicas Sampedro', '3DM Medical', 'Otra casa comercial', 'Implante estándar en titanio'].map((x) => <option key={x} value={x} />)}</datalist>
                </Field>
              )}
            </Section>
          )}

          <Section label="Seguimiento">
            <textarea
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              disabled={!editable}
              rows={3}
              placeholder={editable ? 'Notas de seguimiento comercial...' : 'Sin observaciones'}
              className="w-full resize-none rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-[#0274be] focus:ring-1 focus:ring-[#0274be] disabled:bg-gray-50"
            />
            {editable && observaciones !== (c.observaciones ?? '') && (
              <button onClick={() => actualizar.mutate({ observaciones })} className="text-xs font-medium text-[#0274be] hover:underline">
                Guardar observaciones
              </button>
            )}
          </Section>
        </>
      )}
    </SidePanel>
  )
}
