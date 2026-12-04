'use client'

import { Bandera } from '@/components/shared/Bandera'
import { SearchSelect } from '@/components/shared/SearchSelect'
import { BotonCancelar, BotonGuardar, Chips, Field, inputCls, Modal, Section } from '@/components/shared/ui'
import { api, apiData, getApiError, qs } from '@/lib/api'
import { ESTADO_REGISTRO, FORMAS_PAGO, LINEA, PAISES } from '@/lib/constants'
import { ESPECIALIDADES_POR_LINEA } from '@/lib/mock/catalogo'
import type { ClienteView, CotizacionView, PacienteView, RegistroSanitarioView } from '@/lib/mock/server'
import { formatCOP, formatMoney } from '@/lib/utils'
import type { Especialista, Institucion, Linea, Producto } from '@/types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Globe2, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

type ProductoVista = Producto & { precio_vigente: number; precio_usd: number; precio_eur: number; material: string; registro: RegistroSanitarioView | null }

const FORM = {
  cliente_id: '',
  cuenta_final_id: '',
  paciente_id: '',
  institucion_id: '',
  especialista_id: '',
  producto_id: '',
  adicional_id: '',
  descuento_pct: '0',
  forma_pago: '',
  fecha_cirugia: '',
  observaciones: '',
}
type Errors = Partial<Record<keyof typeof FORM, string>>

const PAC = { nombre: '', documento: '', sexo: 'F', edad: '' }
type ErrPac = Partial<Record<keyof typeof PAC, string>>

const habilitado = (p: ProductoVista | undefined) => !p?.registro || p.registro.estado === 'VIGENTE' || p.registro.estado === 'POR_VENCER'

function validar(f: typeof FORM, producto: ProductoVista | undefined, requiereCuenta: boolean): Errors {
  const e: Errors = {}
  if (!f.cliente_id) e.cliente_id = 'Selecciona el distribuidor'
  if (requiereCuenta && !f.cuenta_final_id) e.cuenta_final_id = 'Selecciona el cliente final del distribuidor'
  if (!f.paciente_id) e.paciente_id = 'Selecciona o registra el paciente'
  if (!f.producto_id) e.producto_id = 'Selecciona el producto'
  else if (!habilitado(producto)) e.producto_id = 'La línea no tiene registro sanitario vigente en el país del cliente'
  if (!f.institucion_id) e.institucion_id = 'Selecciona la institución'
  if (!f.especialista_id) e.especialista_id = 'Selecciona el especialista'
  if (!f.forma_pago) e.forma_pago = 'Selecciona la forma de pago'
  if (f.fecha_cirugia && f.fecha_cirugia < new Date().toISOString().slice(0, 10)) e.fecha_cirugia = 'La fecha de cirugía no puede ser pasada'
  return e
}

function validarPaciente(p: typeof PAC, colombia: boolean): ErrPac {
  const e: ErrPac = {}
  if (!p.nombre.trim() || p.nombre.trim().split(' ').length < 2) e.nombre = 'Nombre y apellido'
  // Exterior: dígitos, letras (DNI español 12345678Z) y guiones (Emirates ID, cédula dominicana)
  if (colombia ? !/^\d{6,11}$/.test(p.documento) : !/^[\dA-Z-]{6,20}$/.test(p.documento)) e.documento = colombia ? 'Entre 6 y 11 dígitos' : 'Solo dígitos, letras y guiones'
  const edad = parseInt(p.edad, 10)
  if (!(edad >= 0 && edad <= 110)) e.edad = 'Edad inválida'
  return e
}

export function NuevaCotizacionForm({ open, onClose, onCreada, clienteInicial, cuentaInicial }: { open: boolean; onClose: () => void; onCreada: (id: string) => void; clienteInicial?: string | undefined; cuentaInicial?: string | undefined }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(FORM)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [pacNuevo, setPacNuevo] = useState(false)
  const [pac, setPac] = useState(PAC)
  const [errPac, setErrPac] = useState<ErrPac>({})
  const [lineaSel, setLineaSel] = useState<Linea | ''>('')

  useEffect(() => {
    if (open && clienteInicial) setForm((p) => ({ ...p, cliente_id: clienteInicial, cuenta_final_id: cuentaInicial ?? '' }))
  }, [open, clienteInicial, cuentaInicial])

  const { data: clientes = [] } = useQuery({ queryKey: ['clientes', 'lista'], queryFn: () => apiData<ClienteView[]>('/clientes'), enabled: open, staleTime: 5 * 60_000 })
  const cliente = clientes.find((c) => c.id === form.cliente_id)
  // Clientes finales (Colombia): primero los que ya compran a través del distribuidor elegido
  const { data: cuentas = [] } = useQuery({ queryKey: ['clientes', 'finales'], queryFn: () => apiData<ClienteView[]>('/clientes?nivel=FINAL'), enabled: open, staleTime: 5 * 60_000 })
  const requiereCuenta = !!cliente && cliente.pais === 'CO'
  const cuentasOrden = [...cuentas].sort((a, b) => Number(!a.distribuidores.some((d) => d.id === form.cliente_id)) - Number(!b.distribuidores.some((d) => d.id === form.cliente_id)))
  const pais = cliente?.pais ?? 'CO'
  const moneda = cliente?.moneda ?? 'COP'
  const usd = moneda !== 'COP'

  const { data: pacientes = [] } = useQuery({ queryKey: ['pacientes'], queryFn: () => apiData<PacienteView[]>('/pacientes'), enabled: open })
  const { data: instituciones = [] } = useQuery({ queryKey: ['instituciones'], queryFn: () => apiData<Institucion[]>('/instituciones'), enabled: open, staleTime: Infinity })
  const { data: especialistas = [] } = useQuery({ queryKey: ['especialistas'], queryFn: () => apiData<Especialista[]>('/especialistas'), enabled: open, staleTime: Infinity })
  const { data: productos = [] } = useQuery({ queryKey: ['productos', 'vigentes', pais], queryFn: () => apiData<ProductoVista[]>(`/productos${qs({ pais })}`), enabled: open })
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => apiData<{ trm_actual: number; eur_actual: number }>('/config'), enabled: open })

  const precio = (p: ProductoVista | undefined) => (p ? (moneda === 'USD' ? p.precio_usd : moneda === 'EUR' ? p.precio_eur : p.precio_vigente) : 0)
  const producto = productos.find((p) => p.id === form.producto_id)
  const adicional = productos.find((p) => p.id === form.adicional_id)
  const subtotal = precio(producto) + precio(adicional)
  const desc = parseInt(form.descuento_pct, 10) || 0
  const total = usd ? Math.round((subtotal * (1 - desc / 100)) / 10) * 10 : Math.round((subtotal * (1 - desc / 100)) / 1000) * 1000
  const anio = new Date().getFullYear()

  const espValidas = producto ? ESPECIALIDADES_POR_LINEA[producto.linea] ?? [] : []
  const especialistasPais = especialistas.filter((e) => e.pais === pais)
  const especialistasOrden = [...especialistasPais].sort((a, b) => Number(espValidas.includes(b.especialidad)) - Number(espValidas.includes(a.especialidad)))
  const institucionesPais = instituciones.filter((i) => i.pais === pais)
  const pacientesPais = pacientes.filter((p) => p.pais === pais)
  const productosLinea = lineaSel ? productos.filter((p) => p.linea === lineaSel) : productos
  const lineasSinRegistro = Array.from(new Set(productos.filter((p) => !habilitado(p)).map((p) => p.linea)))

  function set(field: keyof typeof FORM, value: string) {
    setForm((prev) => {
      const n = { ...prev, [field]: value }
      // Al cambiar de cliente a otro país se limpian los datos que dependen del país
      if (field === 'cliente_id') {
        const nuevo = clientes.find((c) => c.id === value)
        if (nuevo?.pais !== cliente?.pais) Object.assign(n, { paciente_id: '', institucion_id: '', especialista_id: '', producto_id: '', adicional_id: '' })
        if (nuevo?.pais !== 'CO') n.cuenta_final_id = ''
      }
      return n
    })
    if (errors[field]) setErrors((prev) => { const n = { ...prev }; delete n[field]; return n })
  }

  function cerrar() {
    setForm(FORM); setErrors({}); setPacNuevo(false); setPac(PAC); setErrPac({}); setLineaSel('')
    onClose()
  }

  async function registrarPaciente() {
    const e = validarPaciente(pac, pais === 'CO')
    if (Object.keys(e).length) { setErrPac(e); toast.error(Object.values(e)[0]); return }
    const ciudad = institucionesPais.find((i) => i.id === form.institucion_id)?.ciudad ?? cliente?.ciudad ?? ''
    const res = await api<PacienteView>('/pacientes', { method: 'POST', body: JSON.stringify({ ...pac, edad: parseInt(pac.edad, 10), ciudad, pais }) })
    if (!res.ok) { toast.error(getApiError(res)); return }
    await queryClient.invalidateQueries({ queryKey: ['pacientes'] })
    set('paciente_id', res.data.id)
    setPacNuevo(false); setPac(PAC)
    toast.success('Paciente registrado')
  }

  async function handleGuardar() {
    const e = validar(form, producto, requiereCuenta)
    if (Object.keys(e).length > 0) {
      setErrors(e)
      toast.error(Object.values(e)[0])
      return
    }
    setSaving(true)
    const res = await api<CotizacionView>('/cotizaciones', {
      method: 'POST',
      body: JSON.stringify({ ...form, cuenta_final_id: requiereCuenta ? form.cuenta_final_id : undefined, descuento_pct: desc, adicional_id: form.adicional_id || undefined, fecha_cirugia: form.fecha_cirugia || undefined }),
    })
    setSaving(false)
    if (!res.ok) { toast.error(getApiError(res)); return }
    toast.success(`Cotización ${res.data.numero} registrada por ${formatMoney(res.data.total_moneda, res.data.moneda)}`)
    for (const k of ['cotizaciones', 'dashboard', 'cliente', 'clientes']) queryClient.invalidateQueries({ queryKey: [k] })
    onCreada(res.data.id)
    cerrar()
  }

  return (
    <Modal
      open={open}
      onClose={cerrar}
      titulo={usd ? `Nueva cotización de exportación · ${PAISES[pais].nombre}` : 'Nueva cotización'}
      ancho="max-w-2xl"
      footer={
        <>
          <div className="mr-auto text-left">
            <p className="text-[11px] text-gray-400">Total con {usd ? 'lista de exportación' : 'lista'} {anio}</p>
            <p className="text-lg font-bold text-[#1d3461]">{formatMoney(total, moneda)}</p>
            {usd && config && total > 0 && <p className="text-[10px] text-gray-400">≈ {formatCOP(total * (moneda === 'EUR' ? config.eur_actual : config.trm_actual), true)} a {moneda === 'EUR' ? 'EUR' : 'TRM'} {(moneda === 'EUR' ? config.eur_actual : config.trm_actual).toLocaleString('es-CO')}</p>}
          </div>
          <BotonCancelar onClick={cerrar} />
          <BotonGuardar onClick={handleGuardar} cargando={saving}>Registrar cotización</BotonGuardar>
        </>
      }
    >
      <Section label="Distribuidor, cliente final y paciente">
        <Field label="Distribuidor *" hint="Innmetec le cotiza y factura al distribuidor" error={errors.cliente_id}>
          <SearchSelect
            opciones={clientes.map((c) => ({ id: c.id, label: c.nombre, sub: `${PAISES[c.pais].nombre} · ${c.ciudad}${c.moneda !== 'COP' ? ` · ${c.moneda}` : ''}` }))}
            value={form.cliente_id}
            onChange={(id) => set('cliente_id', id)}
            placeholder="Buscar distribuidor..."
            error={!!errors.cliente_id}
          />
        </Field>
        {requiereCuenta && (
          <Field label="Cliente final del distribuidor *" hint="EPS, IPS, comercializadora o particular que paga la cirugía" error={errors.cuenta_final_id}>
            <SearchSelect
              opciones={cuentasOrden.map((c) => ({ id: c.id, label: c.nombre, sub: `${c.tipo === 'PARTICULAR' ? 'Particular' : c.tipo} · ${c.territorio}${c.distribuidores.some((d) => d.id === form.cliente_id) ? ' · ya compra vía este distribuidor' : ''}` }))}
              value={form.cuenta_final_id}
              onChange={(id) => set('cuenta_final_id', id)}
              placeholder="Buscar EPS, IPS o comercializadora..."
              error={!!errors.cuenta_final_id}
            />
          </Field>
        )}
        {cliente && pais !== 'CO' && (
          <div className="flex items-start gap-2 rounded-lg border border-[#16a085]/25 bg-[#e8f8f5]/60 px-3 py-2 text-xs text-gray-600">
            <Globe2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16a085]" />
            <span>
              <span className="flex items-center gap-1.5 font-semibold text-[#1d3461]"><Bandera pais={pais} /> Exportación a {PAISES[pais].nombre}</span>
              Precios en {moneda} (lista de exportación {anio}) · {cliente.incoterm} · solo líneas con registro {PAISES[pais].autoridad} vigente.
              {lineasSinRegistro.length > 0 && <> Sin registro: {lineasSinRegistro.map((l) => LINEA[l].label).join(', ')}.</>}
            </span>
          </div>
        )}
        {!pacNuevo ? (
          <Field label="Paciente *" error={errors.paciente_id}>
            <SearchSelect
              opciones={pacientesPais.map((p) => ({ id: p.id, label: p.nombre, sub: `${p.documento} · ${p.edad} años · ${p.ciudad}` }))}
              value={form.paciente_id}
              onChange={(id) => set('paciente_id', id)}
              placeholder={cliente ? `Pacientes de ${PAISES[pais].nombre}: nombre o documento...` : 'Selecciona primero el cliente'}
              error={!!errors.paciente_id}
              vacio="No existe — regístralo abajo"
            />
            {!form.paciente_id && cliente && (
              <button type="button" onClick={() => setPacNuevo(true)} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#0274be] hover:underline">
                <UserPlus className="h-3.5 w-3.5" /> Registrar paciente nuevo
              </button>
            )}
          </Field>
        ) : (
          <div className="rounded-lg border border-dashed border-[#0274be]/40 bg-[#e6f2fa]/40 p-3">
            <p className="mb-2 text-xs font-semibold text-[#0274be]">Paciente nuevo en {PAISES[pais].nombre} (datos protegidos)</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="col-span-2">
                <Field label="Nombre completo *" error={errPac.nombre}>
                  <input value={pac.nombre} onChange={(e) => setPac({ ...pac, nombre: e.target.value })} className={inputCls(!!errPac.nombre)} placeholder="Ej. Mariana Ortiz Peña" />
                </Field>
              </div>
              <Field label={`${PAISES[pais].docPaciente} *`} error={errPac.documento}>
                <input value={pac.documento} onChange={(e) => setPac({ ...pac, documento: pais === 'CO' ? e.target.value.replace(/\D/g, '') : e.target.value.toUpperCase().replace(/[^\dA-Z-]/g, '') })} inputMode={pais === 'CO' ? 'numeric' : 'text'} maxLength={20} className={inputCls(!!errPac.documento)} />
              </Field>
              <Field label="Edad *" error={errPac.edad}>
                <input value={pac.edad} onChange={(e) => setPac({ ...pac, edad: e.target.value.replace(/\D/g, '') })} inputMode="numeric" maxLength={3} className={inputCls(!!errPac.edad)} />
              </Field>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <Chips value={pac.sexo as 'F' | 'M'} onChange={(v) => setPac({ ...pac, sexo: v })} opciones={[{ value: 'F', label: 'Femenino' }, { value: 'M', label: 'Masculino' }]} />
              <div className="flex gap-2">
                <button type="button" onClick={() => { setPacNuevo(false); setErrPac({}) }} className="rounded-md px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100">Cancelar</button>
                <button type="button" onClick={registrarPaciente} className="rounded-md bg-[#0274be] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#025e9a]">Guardar paciente</button>
              </div>
            </div>
          </div>
        )}
      </Section>

      <Section label={`Producto · ${usd ? `lista de exportación (${moneda})` : 'lista de precios'} ${anio}`}>
        <Chips value={lineaSel} onChange={(v) => { setLineaSel(v === lineaSel ? '' : v); set('producto_id', '') }} opciones={Object.entries(LINEA).map(([value, l]) => ({ value: value as Linea, label: l.label }))} />
        <Field
          label="Producto *"
          error={errors.producto_id}
          hint={producto ? `Precio ${anio}: ${formatMoney(precio(producto), moneda)} · material ${producto.material}${producto.registro && pais !== 'CO' ? ` · registro ${producto.registro.numero ?? ''}` : ''}` : undefined}
        >
          <select value={form.producto_id} onChange={(e) => set('producto_id', e.target.value)} className={inputCls(!!errors.producto_id)}>
            <option value="">Selecciona...</option>
            {productosLinea.map((p) => (
              <option key={p.id} value={p.id} disabled={!habilitado(p)}>
                {p.codigo} — {p.nombre} · {formatMoney(precio(p), moneda)}{!habilitado(p) && p.registro ? ` (${ESTADO_REGISTRO[p.registro.estado].label.toLowerCase()} ${PAISES[pais].autoridad})` : ''}
              </option>
            ))}
          </select>
        </Field>
        {producto && producto.linea === 'ORTOGNATICA' && (
          <Field label="Ítem adicional">
            <select value={form.adicional_id} onChange={(e) => set('adicional_id', e.target.value)} className={inputCls(false)}>
              <option value="">Sin adicional</option>
              {productos.filter((p) => p.linea === 'BIOMODELO' && habilitado(p)).map((p) => <option key={p.id} value={p.id}>{p.nombre} · {formatMoney(precio(p), moneda)}</option>)}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Institución *" error={errors.institucion_id}>
            <SearchSelect opciones={institucionesPais.map((i) => ({ id: i.id, label: i.nombre, sub: i.ciudad }))} value={form.institucion_id} onChange={(id) => set('institucion_id', id)} placeholder="Buscar institución..." error={!!errors.institucion_id} />
          </Field>
          <Field label="Especialista *" error={errors.especialista_id}>
            <SearchSelect opciones={especialistasOrden.map((e) => ({ id: e.id, label: e.nombre, sub: `${e.especialidad} · ${e.ciudad}` }))} value={form.especialista_id} onChange={(id) => set('especialista_id', id)} placeholder="Buscar especialista..." error={!!errors.especialista_id} />
          </Field>
        </div>
      </Section>

      <Section label="Condiciones">
        <Field label="Forma de pago *" error={errors.forma_pago}>
          <Chips value={form.forma_pago} onChange={(v) => set('forma_pago', v)} opciones={FORMAS_PAGO.filter((f) => usd || !f.includes('exportación')).map((f) => ({ value: f, label: f }))} error={!!errors.forma_pago} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Descuento">
            <Chips value={form.descuento_pct} onChange={(v) => set('descuento_pct', v)} opciones={['0', '5', '10', '13'].map((d) => ({ value: d, label: `${d}%` }))} />
          </Field>
          <Field label="Fecha tentativa de cirugía" error={errors.fecha_cirugia}>
            <input type="date" value={form.fecha_cirugia} onChange={(e) => set('fecha_cirugia', e.target.value)} className={inputCls(!!errors.fecha_cirugia)} />
          </Field>
        </div>
        <textarea value={form.observaciones} onChange={(e) => set('observaciones', e.target.value)} rows={2} placeholder="Observaciones..." className="w-full resize-none rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-[#0274be] focus:ring-1 focus:ring-[#0274be]" />
      </Section>
    </Modal>
  )
}
