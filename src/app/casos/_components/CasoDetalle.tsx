'use client'

import { Badge, Dato, Field, inputCls, Section, SidePanel } from '@/components/shared/ui'
import { useSession } from '@/hooks/use-session'
import { api, apiData, getApiError } from '@/lib/api'
import { ESTADO_CALIDAD, ESTADO_QUEJA, ETAPA, PAISES, SEVERIDAD_QUEJA, TIPO_QUEJA } from '@/lib/constants'
import { Bandera } from '@/components/shared/Bandera'
import { exportBatchRecord } from '@/lib/exportBatch'
import type { CasoDetalle as Detalle } from '@/lib/mock/server'
import { cn, formatCOP, formatDate, formatMoney, formatNum } from '@/lib/utils'
import type { EstadoCalidad, Etapa } from '@/types'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { Check, FileDown, Lock, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { EtapaBadge } from './CasosView'

const PLANTILLA: Record<Etapa, (material: string | null) => string> = {
  DISENO: () => 'Segmentación de TAC (corte 0,6 mm) · modelo validado con el especialista',
  PLANEACION: () => 'Planeación virtual aprobada por el especialista (sesión remota)',
  FABRICACION: (m) =>
    m === 'mat-peek' ? 'Boquilla 410 °C · cama 130 °C · cámara 90 °C · HR 40 %'
      : m === 'mat-pmma' ? 'Polimerización a 22 °C · HR 48 % · fraguado 14 min'
        : m === 'mat-ti' ? 'Mecanizado 5 ejes · 8.000 rpm · tolerancia ±0,05 mm'
          : 'Capa 50 µm · poscurado UV a 60 °C por 30 min',
  ESTERILIZACION: () => 'Ciclo 134 °C · 2,1 bar · 18 min · indicador biológico negativo',
  LIBERACION: () => 'Inspección dimensional conforme (desv. máx. 0,15 mm) · empaque íntegro',
  ENTREGADO: () => 'Acta de entrega firmada por la institución',
}

const fh = (iso: string) => format(parseISO(iso), 'dd MMM yyyy HH:mm')

export function CasoDetalle({ id, onClose }: { id: string | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { usuario } = useSession()
  const { data: c, isLoading } = useQuery({ queryKey: ['caso', id], queryFn: () => apiData<Detalle>(`/casos/${id}`), enabled: !!id })

  // ── Formulario de avance ──
  const [ejecuta, setEjecuta] = useState('')
  const [verifica, setVerifica] = useState('')
  const [equipo, setEquipo] = useState('')
  const [condiciones, setCondiciones] = useState('')
  const [consumos, setConsumos] = useState<{ lote_id: string; gramos: string }[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [calidad, setCalidad] = useState<EstadoCalidad | ''>('')
  const [notaCalidad, setNotaCalidad] = useState('')

  const sig = c?.siguiente ?? null
  useEffect(() => {
    if (!c) return
    setErrors({})
    setCalidad(c.estado_calidad ?? '')
    setNotaCalidad(c.nota_calidad ?? '')
    if (!c.siguiente) return
    const s = c.siguiente
    const yo = usuario && s.ejecuta.some((u) => u.id === usuario.id) ? usuario.id : s.ejecuta[0]?.id ?? ''
    setEjecuta(yo)
    setVerifica(s.verifica.find((u) => u.id !== yo)?.id ?? '')
    setEquipo(s.equipos.find((e) => e.apto)?.id ?? '')
    setCondiciones(PLANTILLA[s.etapa](c.producto.material_id))
    // Sugerencia FEFO: primer lote apto (vence primero) por los gramos estimados
    if (s.requiere_consumo) {
      let pendiente = c.producto.gramos_estimados
      const sug: { lote_id: string; gramos: string }[] = []
      for (const l of s.lotes.filter((x) => !x.bloqueado)) {
        if (pendiente <= 0) break
        const g = Math.min(pendiente, l.gramos_disponibles)
        sug.push({ lote_id: l.id, gramos: String(g) })
        pendiente -= g
      }
      setConsumos(sug.length ? sug : [{ lote_id: '', gramos: String(c.producto.gramos_estimados) }])
    } else setConsumos([])
  }, [c, usuario])

  function invalidar() {
    for (const k of ['casos', 'caso', 'cotizaciones', 'cotizacion', 'dashboard', 'alertas', 'inventario', 'equipos', 'cartera', 'trazabilidad']) queryClient.invalidateQueries({ queryKey: [k] })
  }

  const avanzar = useMutation({
    mutationFn: async () => {
      const res = await api<Detalle>(`/casos/${id}/avanzar`, {
        method: 'POST',
        body: JSON.stringify({ ejecuta_id: ejecuta, verifica_id: verifica, equipo_id: equipo || null, condiciones, consumos: consumos.map((k) => ({ lote_id: k.lote_id, gramos: Number(k.gramos) })) }),
      })
      if (!res.ok) throw new Error(getApiError(res))
      return res.data
    },
    onSuccess: (d) => {
      invalidar()
      toast.success(d.entregado ? `Caso ${d.codigo} entregado. Queda listo para facturar en Siigo.` : `Etapa de ${ETAPA[sig!.etapa].label.toLowerCase()} registrada · siguiente: ${ETAPA[d.etapa].label.toLowerCase()}`)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const guardarCalidad = useMutation({
    mutationFn: async () => {
      const res = await api<Detalle>(`/casos/${id}/calidad`, { method: 'PATCH', body: JSON.stringify({ estado_calidad: calidad || null, nota_calidad: notaCalidad }) })
      if (!res.ok) throw new Error(getApiError(res))
    },
    onSuccess: () => { invalidar(); toast.success('Estado de calidad actualizado') },
    onError: (e: Error) => toast.error(e.message),
  })

  function validarYAvanzar() {
    if (!sig) return
    const e: Record<string, string> = {}
    if (!ejecuta) e.ejecuta = 'Selecciona quién ejecuta'
    if (!verifica) e.verifica = 'Selecciona quién verifica'
    else if (verifica === ejecuta) e.verifica = 'Debe ser distinto de quien ejecuta'
    if (sig.etapa !== 'ENTREGADO' && !equipo) e.equipo = 'Selecciona un equipo apto'
    if (!condiciones.trim()) e.condiciones = 'Registra las condiciones'
    if (sig.requiere_consumo) {
      if (!consumos.some((k) => k.lote_id && Number(k.gramos) > 0)) e.consumos = 'Registra al menos un lote con gramos'
      consumos.forEach((k, i) => {
        const l = sig.lotes.find((x) => x.id === k.lote_id)
        if (l && Number(k.gramos) > l.gramos_disponibles) e[`g${i}`] = `Máx. ${formatNum(l.gramos_disponibles)} g`
      })
    }
    if (Object.keys(e).length) {
      setErrors(e)
      toast.error(Object.values(e)[0])
      return
    }
    avanzar.mutate()
  }

  const puedeCalidad = usuario && ['CALIDAD', 'GERENCIA'].includes(usuario.rol)
  const puedeProducir = usuario && ['PRODUCCION', 'CALIDAD', 'GERENCIA'].includes(usuario.rol)
  const idxActual = c ? (c.entregado ? c.ruta.length : c.ruta.indexOf(c.etapa)) : 0

  return (
    <SidePanel
      open={!!id}
      onClose={onClose}
      ancho="max-w-2xl"
      titulo={c ? `${c.codigo} · ${c.paciente.nombre}` : 'Cargando...'}
      subtitulo={c ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <EtapaBadge caso={c} />
          {c.estado_calidad && <Badge cfg={ESTADO_CALIDAD[c.estado_calidad]} />}
          {c.atrasado && <Badge cfg={{ label: 'Atrasado', bg: '#fdf0ef', color: '#e74c3c' }} />}
        </div>
      ) : null}
      footer={c && (
        <>
          <button onClick={() => exportBatchRecord(c)} className="mr-auto flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50">
            <FileDown className="h-3.5 w-3.5" /> {c.entregado ? 'Batch record y acta' : 'Batch record'}
          </button>
          {sig && puedeProducir && (
            <button onClick={validarYAvanzar} disabled={avanzar.isPending} className="flex items-center gap-1.5 rounded-md bg-[#0274be] px-4 py-2 text-sm font-medium text-white hover:bg-[#025e9a] disabled:opacity-50">
              <Check className="h-4 w-4" /> {avanzar.isPending ? 'Registrando...' : ETAPA[sig.etapa].verbo}
            </button>
          )}
        </>
      )}
    >
      {isLoading || !c ? (
        <div className="space-y-3">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-4 animate-pulse rounded bg-gray-100" />)}</div>
      ) : (
        <>
          {/* Ruta de fabricación */}
          <div className="flex items-start">
            {c.ruta.map((e, i) => (
              <div key={e} className="flex flex-1 flex-col items-center">
                <div className="flex w-full items-center">
                  <div className={cn('h-0.5 flex-1', i === 0 ? 'bg-transparent' : i <= idxActual ? 'bg-[#27ae60]' : 'bg-gray-200')} />
                  <div className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', i < idxActual ? 'bg-[#27ae60] text-white' : i === idxActual ? 'bg-[#0274be] text-white ring-4 ring-[#0274be]/15' : 'bg-gray-100 text-gray-400')}>
                    {i < idxActual ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </div>
                  <div className={cn('h-0.5 flex-1', i === c.ruta.length - 1 ? 'bg-transparent' : i < idxActual ? 'bg-[#27ae60]' : 'bg-gray-200')} />
                </div>
                <p className={cn('mt-1 text-center text-[10px]', i === idxActual ? 'font-semibold text-[#0274be]' : 'text-gray-400')}>{e === 'ENTREGADO' ? 'Entrega' : ETAPA[e].corto}</p>
              </div>
            ))}
          </div>

          <Section label="Caso">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Dato label="Paciente" value={`${c.paciente.nombre}`} />
              <Dato label="Documento" value={c.paciente.documento} />
              <Dato label="Edad" value={`${c.paciente.edad} años`} />
              <Dato label="Producto" value={c.producto.nombre} className="col-span-2" />
              <Dato label="Distribuidor" value={<Link href={`/clientes/${c.cliente.id}`} className="flex items-center gap-1.5 text-[#0274be] hover:underline"><Bandera pais={c.cliente.pais} /><span className="truncate">{c.cliente.nombre}</span></Link>} />
              {c.cuenta_final && <Dato label="Cliente final" value={<Link href={`/clientes/${c.cuenta_final.id}`} className="truncate text-[#0274be] hover:underline">{c.cuenta_final.nombre}</Link>} />}
              <Dato label="Institución" value={`${c.institucion.nombre} (${c.institucion.ciudad})`} className="col-span-2" />
              <Dato label="Especialista" value={c.especialista.nombre} />
              <Dato label="Apertura" value={formatDate(c.apertura)} />
              <Dato label="Fecha de cirugía" value={<span className={c.atrasado ? 'font-semibold text-[#e74c3c]' : ''}>{formatDate(c.fecha_cirugia)}</span>} />
              <Dato label="Responsable" value={c.responsable.nombre} />
              <Dato label="Cotización" value={<Link href={`/cotizaciones?cotizacion=${c.cotizacion.id}`} className="text-[#0274be] hover:underline">{c.cotizacion.numero}</Link>} />
              <Dato label="Factura Siigo" value={c.factura ? <Link href={`/cartera?factura=${c.factura.id}`} className="text-[#0274be] hover:underline">{c.factura.numero}</Link> : c.entregado ? <span className="text-[#d68910]">Pendiente</span> : '—'} />
            </div>
          </Section>

          {/* Registro de la etapa actual */}
          {sig && (
            <div className="rounded-xl border border-[#0274be]/25 bg-[#e6f2fa]/40 p-4">
              <p className="mb-3 text-sm font-semibold text-[#0274be]">{ETAPA[sig.etapa].verbo}</p>
              {!puedeProducir ? (
                <p className="flex items-center gap-1.5 text-xs text-gray-500"><Lock className="h-3.5 w-3.5" /> Tu rol puede consultar el caso pero no registrar procesos.</p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Ejecuta (personal autorizado) *" error={errors.ejecuta}>
                      <select value={ejecuta} onChange={(e) => setEjecuta(e.target.value)} className={inputCls(!!errors.ejecuta)}>
                        <option value="">Selecciona...</option>
                        {sig.ejecuta.map((u) => <option key={u.id} value={u.id}>{u.nombre} · {u.cargo}</option>)}
                      </select>
                    </Field>
                    <Field label="Verifica *" error={errors.verifica}>
                      <select value={verifica} onChange={(e) => setVerifica(e.target.value)} className={inputCls(!!errors.verifica)}>
                        <option value="">Selecciona...</option>
                        {sig.verifica.map((u) => <option key={u.id} value={u.id}>{u.nombre} · {u.cargo}</option>)}
                      </select>
                    </Field>
                  </div>
                  {sig.etapa !== 'ENTREGADO' && (
                    <Field label="Equipo *" error={errors.equipo}>
                      <div className="space-y-1.5">
                        {sig.equipos.map((e) => (
                          <label key={e.id} className={cn('flex items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm', !e.apto ? 'cursor-not-allowed border-red-100 opacity-70' : equipo === e.id ? 'cursor-pointer border-[#0274be]' : 'cursor-pointer border-gray-200')}>
                            <input type="radio" name="equipo" checked={equipo === e.id} disabled={!e.apto} onChange={() => setEquipo(e.id)} className="accent-[#0274be]" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[#1d3461]">{e.codigo} · {e.nombre}</span>
                              {!e.apto && <span className="flex items-center gap-1 text-[11px] text-[#e74c3c]"><Lock className="h-3 w-3" /> Bloqueado: {e.motivo}</span>}
                            </span>
                          </label>
                        ))}
                      </div>
                    </Field>
                  )}
                  {sig.requiere_consumo && (
                    <Field label="Lotes consumidos (FEFO) *" error={errors.consumos}>
                      <div className="space-y-1.5">
                        {consumos.map((k, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <select
                              value={k.lote_id}
                              onChange={(e) => setConsumos(consumos.map((x, j) => (j === i ? { ...x, lote_id: e.target.value } : x)))}
                              className={cn(inputCls(false), 'flex-1')}
                            >
                              <option value="">Selecciona lote...</option>
                              {sig.lotes.map((l) => (
                                <option key={l.id} value={l.id} disabled={l.bloqueado}>
                                  {l.codigo} · {formatNum(l.gramos_disponibles)} g · vence {l.vencimiento}{l.bloqueado ? ` — ${l.motivo}` : ''}
                                </option>
                              ))}
                            </select>
                            <div className="w-24">
                              <input value={k.gramos} onChange={(e) => setConsumos(consumos.map((x, j) => (j === i ? { ...x, gramos: e.target.value.replace(/\D/g, '') } : x)))} inputMode="numeric" className={inputCls(!!errors[`g${i}`])} />
                              {errors[`g${i}`] && <p className="mt-0.5 text-[10px] text-red-500">{errors[`g${i}`]}</p>}
                            </div>
                            <span className="pt-2 text-xs text-gray-400">g</span>
                            {consumos.length > 1 && (
                              <button onClick={() => setConsumos(consumos.filter((_, j) => j !== i))} className="rounded p-1.5 text-gray-300 hover:bg-red-50 hover:text-red-400" aria-label="Quitar lote"><Trash2 className="h-3.5 w-3.5" /></button>
                            )}
                          </div>
                        ))}
                        <button onClick={() => setConsumos([...consumos, { lote_id: '', gramos: '' }])} className="flex items-center gap-1 text-xs font-medium text-[#0274be] hover:underline">
                          <Plus className="h-3 w-3" /> Agregar lote
                        </button>
                        <p className="text-[11px] text-gray-400">Estimado para este producto: {formatNum(c.producto.gramos_estimados)} g. Los lotes vencidos o sin inspección no se pueden usar.</p>
                      </div>
                    </Field>
                  )}
                  <Field label="Condiciones del proceso *" error={errors.condiciones} hint={c.cliente.pais !== 'CO' && sig.etapa === 'ENTREGADO' ? `Exportación a ${PAISES[c.cliente.pais].nombre}: registra transportador, guía aérea (AWB) e Incoterm ${c.cliente.incoterm ?? ''}` : c.cliente.pais === 'AE' && sig.etapa === 'LIBERACION' ? 'Dubái: verifica etiquetado bilingüe inglés/árabe' : undefined}>
                    <textarea value={condiciones} onChange={(e) => setCondiciones(e.target.value)} rows={2} placeholder={c.cliente.pais !== 'CO' && sig.etapa === 'ENTREGADO' ? `Despacho DHL Express · AWB 1234567890 · ${c.cliente.incoterm ?? 'CIP'} · factura comercial, certificado de origen, CoA y registro ${PAISES[c.cliente.pais].autoridad}` : undefined} className={cn(inputCls(!!errors.condiciones), 'resize-none')} />
                  </Field>
                  {sig.etapa === 'LIBERACION' && c.estado_calidad === 'NO_CONFORMIDAD' && (
                    <p className="flex items-center gap-1.5 rounded-md bg-[#fdf0ef] px-3 py-2 text-xs text-[#c0392b]"><ShieldAlert className="h-4 w-4" /> Tiene una no conformidad abierta: ciérrala abajo antes de liberar.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Batch record */}
          <Section label={`Batch record · ${c.registros.length} de ${c.ruta.length} etapas`}>
            {c.registros.length === 0 && <p className="text-xs text-gray-400">Aún no hay etapas registradas.</p>}
            <ol className="relative space-y-3 border-l-2 border-gray-100 pl-4">
              {c.registros.map((r) => (
                <li key={r.etapa} className="relative">
                  <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white" style={{ background: ETAPA[r.etapa].color }} />
                  <div className="rounded-lg border border-gray-100 bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold" style={{ color: ETAPA[r.etapa].color }}>{r.etapa === 'ENTREGADO' ? 'Entrega' : ETAPA[r.etapa].label}</p>
                      <p className="text-[11px] text-gray-400">{fh(r.inicio)} → {fh(r.fin)}</p>
                    </div>
                    <p className="mt-1 text-xs text-gray-600">{r.condiciones}</p>
                    <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-[11px] text-gray-500 sm:grid-cols-3">
                      <span>Ejecuta: <b className="font-medium text-[#1d3461]">{r.ejecuta}</b></span>
                      <span>Verifica: <b className="font-medium text-[#1d3461]">{r.verifica}</b></span>
                      {r.equipo && <span>Equipo: <Link href={`/equipos?equipo=${r.equipo.id}`} className="font-medium text-[#0274be] hover:underline">{r.equipo.codigo}</Link></span>}
                    </div>
                    {r.consumos.length > 0 && (
                      <div className="mt-2 space-y-1 rounded-md bg-gray-50 px-2.5 py-2">
                        {r.consumos.map((k) => (
                          <div key={k.lote_id} className="flex items-center justify-between text-[11px]">
                            <Link href={`/trazabilidad?lote=${k.lote_id}`} className="font-medium text-[#0274be] hover:underline">Lote {k.lote} <span className="font-normal text-gray-400">· {k.certificado}</span></Link>
                            <span className="text-gray-600">{formatNum(k.gramos)} g · {formatCOP(k.costo)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          {usuario?.rol === 'GERENCIA' && (
            <Section label="Costeo del caso">
              <div className="grid grid-cols-3 gap-3 rounded-lg border border-gray-100 p-3">
                <Dato label="Valor cotizado" value={c.cotizacion.moneda !== 'COP' ? <>{formatMoney(c.cotizacion.total_moneda, c.cotizacion.moneda)}<span className="block text-[11px] text-gray-400">≈ {formatCOP(c.cotizacion.total)}</span></> : formatCOP(c.cotizacion.total)} />
                <Dato label="Materiales consumidos" value={formatCOP(c.costo_materiales)} />
                <Dato label="Margen sobre materiales" value={<span className="font-semibold text-[#27ae60]">{c.cotizacion.total ? Math.round((c.margen_bruto / c.cotizacion.total) * 100) : 0}%</span>} />
              </div>
            </Section>
          )}

          <Section label="Estado de calidad">
            {c.nota_calidad && <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">{c.nota_calidad}</p>}
            {puedeCalidad ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {(['', 'NO_CONFORMIDAD', 'ANOTACION'] as const).map((v) => (
                    <button key={v || 'ninguno'} onClick={() => setCalidad(v)} className="rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors" style={{ background: calidad === v ? '#1d3461' : '#fff', color: calidad === v ? '#fff' : '#636e72', borderColor: calidad === v ? '#1d3461' : '#e5e7eb' }}>
                      {v ? ESTADO_CALIDAD[v].label : 'Sin novedad'}
                    </button>
                  ))}
                </div>
                {calidad && <textarea value={notaCalidad} onChange={(e) => setNotaCalidad(e.target.value)} rows={2} placeholder="Descripción..." className={cn(inputCls(false), 'resize-none')} />}
                {(calidad !== (c.estado_calidad ?? '') || notaCalidad !== (c.nota_calidad ?? '')) && (
                  <button onClick={() => guardarCalidad.mutate()} className="text-xs font-medium text-[#0274be] hover:underline">Guardar estado de calidad</button>
                )}
              </div>
            ) : (
              !c.estado_calidad && <p className="text-xs text-gray-400">Sin novedades de calidad.</p>
            )}
          </Section>

          <Section label={`Quejas y reclamos (${c.quejas.length})`} action={<Link href={`/quejas?nuevo=1&caso=${c.id}`} className="text-xs font-medium text-[#0274be] hover:underline">Registrar queja</Link>}>
            {c.quejas.length === 0 ? (
              <p className="text-xs text-gray-400">Sin quejas sobre este caso.</p>
            ) : (
              <div className="divide-y divide-gray-50 rounded-lg border border-gray-100">
                {c.quejas.map((x) => (
                  <Link key={x.id} href={`/quejas?queja=${x.id}`} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-gray-50">
                    <span><span className="text-xs font-medium text-[#0274be]">{x.codigo}</span><span className="ml-2 text-[11px] text-gray-400">{TIPO_QUEJA[x.tipo].label} · {formatDate(x.fecha)}</span></span>
                    <span className="flex items-center gap-1"><Badge cfg={SEVERIDAD_QUEJA[x.severidad]} /><Badge cfg={ESTADO_QUEJA[x.estado]} /></span>
                  </Link>
                ))}
              </div>
            )}
          </Section>
        </>
      )}
    </SidePanel>
  )
}
