'use client'

import { CardShell, FilaVacia, FilasSkeleton, FilterSelect, SearchInput, Td, Th } from '@/components/shared/ui'
import { apiData, qs } from '@/lib/api'
import { LINEA } from '@/lib/constants'
import type { MaterialView } from '@/lib/mock/server'
import { costoGramo } from '@/lib/pricing'
import { cn, formatCOP, formatEUR, formatUSD } from '@/lib/utils'
import type { Pais, Producto } from '@/types'
import { Bandera } from '@/components/shared/Bandera'
import { useQuery } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { useState } from 'react'

type ProductoVista = Producto & { material: string; precio_vigente: number; costo_materiales: number; margen_materiales: number; historico: { anio: number; precio: number }[]; cotizaciones_12m: number; aprobadas_12m: number; precio_usd: number; precio_eur: number; exportacion_12m: number; paises_habilitados: Pais[] }

export function PreciosView() {
  const actual = new Date().getFullYear()
  const anios = [2023, 2024, 2025, actual].filter((y, i, a) => a.indexOf(y) === i && y <= actual)
  const [search, setSearch] = useState('')
  const [linea, setLinea] = useState('')
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => apiData<{ incremento_anual: number; recargo_exportacion: number; trm_referencia: number }>('/config') })
  const { data: productos = [], isLoading } = useQuery({ queryKey: ['productos', { search, linea }], queryFn: () => apiData<ProductoVista[]>(`/productos${qs({ search, linea })}`) })
  const { data: materiales = [] } = useQuery({ queryKey: ['inventario', 'materiales'], queryFn: () => apiData<MaterialView[]>('/inventario/materiales') })
  const inc = config?.incremento_anual ?? 0.05
  const pct = (inc * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3 rounded-xl border border-[#0274be]/20 bg-[#e6f2fa]/50 px-4 py-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0274be]" />
        <div className="text-xs text-gray-600">
          <p className="font-semibold text-[#1d3461]">Lista vigente {actual} · incremento anual compuesto de {pct} %</p>
          <p className="mt-0.5">
            Precio de lista = precio Innmetec de la fuente × (1 + {pct} %)<sup>años transcurridos</sup>, redondeado a $10.000. Fuente: seguimiento comercial y costeo de implantes a la medida (2022–2024).
            Las cotizaciones guardan el precio de la lista del año en que se emitieron.
          </p>
          {config && (
            <p className="mt-1">
              <b className="text-[#1d3461]">Listas de exportación (USD y EUR)</b> = precio vigente × (1 + {(config.recargo_exportacion * 100).toLocaleString('es-CO')} % de recargo por flete, seguro y registros) ÷ TRM de referencia {actual} ({formatCOP(config.trm_referencia)}), redondeado a US$ 10. Se usa para Perú, Ecuador, República Dominicana y Emiratos.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar código o producto..." />
        <FilterSelect value={linea} onChange={setLinea} placeholder="Todas las líneas" options={Object.entries(LINEA).map(([value, l]) => ({ value, label: l.label }))} />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-50 bg-gray-50/60">
                <Th>Producto</Th>
                <Th className="hidden md:table-cell">Fuente</Th>
                {anios.map((y) => <Th key={y} className={cn('text-right', y === actual && 'text-[#0274be]')}>{y === actual ? `Vigente ${y}` : y}</Th>)}
                <Th className="text-right text-[#16a085]">Exportación USD</Th>
                <Th className="hidden text-right text-[#b7950b] md:table-cell">EUR · España</Th>
                <Th className="hidden lg:table-cell text-right">Var. total</Th>
                <Th className="hidden xl:table-cell text-right">Costo mat. est.</Th>
                <Th className="hidden xl:table-cell text-right">Cotiz. 12 m</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {isLoading ? <FilasSkeleton columnas={6 + anios.length} /> : productos.length === 0 ? <FilaVacia columnas={6 + anios.length} texto="Sin productos" /> : productos.map((p) => {
                const variacion = Math.round(((p.precio_vigente - p.precio_fuente) / p.precio_fuente) * 1000) / 10
                return (
                  <tr key={p.id} className="hover:bg-gray-50/80">
                    <Td className="max-w-[300px]">
                      <p className="truncate font-medium text-[#1d3461]">{p.nombre}</p>
                      <p className="text-xs text-gray-400"><span style={{ color: LINEA[p.linea].color }}>{LINEA[p.linea].label}</span> · {p.codigo} · {p.paquete} · {p.material}</p>
                    </Td>
                    <Td className="hidden whitespace-nowrap md:table-cell"><p className="text-gray-600">{formatCOP(p.precio_fuente)}</p><p className="text-[11px] text-gray-400">precio {p.anio_fuente}</p></Td>
                    {anios.map((y) => {
                      const h = p.historico.find((x) => x.anio === y)
                      return (
                        <Td key={y} className={cn('whitespace-nowrap text-right', y === actual ? 'bg-[#e6f2fa]/40 font-semibold text-[#0274be]' : 'text-gray-500')}>
                          {h ? formatCOP(h.precio) : <span className="text-gray-300">—</span>}
                        </Td>
                      )
                    })}
                    <Td className="whitespace-nowrap text-right"><p className="font-semibold text-[#16a085]">{formatUSD(p.precio_usd)}</p><p className="flex justify-end gap-0.5">{p.paises_habilitados.filter((x) => x !== 'CO').map((x) => <Bandera key={x} pais={x} className="h-2.5 w-[15px]" />)}</p></Td>
                    <Td className="hidden whitespace-nowrap text-right font-semibold text-[#b7950b] md:table-cell">{formatEUR(p.precio_eur)}</Td>
                    <Td className="hidden whitespace-nowrap text-right text-[#27ae60] lg:table-cell">+{variacion.toLocaleString('es-CO')}%</Td>
                    <Td className="hidden whitespace-nowrap text-right xl:table-cell"><p className="text-gray-600">{formatCOP(p.costo_materiales)}</p><p className="text-[11px] text-gray-400">margen {p.margen_materiales}%</p></Td>
                    <Td className="hidden text-right text-gray-600 xl:table-cell">{p.cotizaciones_12m} <span className="text-xs text-gray-400">({p.aprobadas_12m} aprob.{p.exportacion_12m ? ` · ${p.exportacion_12m} export.` : ''})</span></Td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <CardShell title="Costo de materiales por gramo" subtitle={`Mismo incremento anual de ${pct} % sobre el costo de referencia 2023`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-gray-50 bg-gray-50/60"><Th>Material</Th>{anios.map((y) => <Th key={y} className={cn('text-right', y === actual && 'text-[#0274be]')}>{y === actual ? `Vigente ${y}` : y}</Th>)}<Th className="hidden md:table-cell">Proveedor</Th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {materiales.map((m) => (
                <tr key={m.id}>
                  <Td><p className="font-medium text-[#1d3461]">{m.nombre}</p><p className="text-xs text-gray-400">{m.codigo}</p></Td>
                  {anios.map((y) => <Td key={y} className={cn('whitespace-nowrap text-right', y === actual ? 'bg-[#e6f2fa]/40 font-semibold text-[#0274be]' : 'text-gray-500')}>{formatCOP(costoGramo(m, y, inc))}/g</Td>)}
                  <Td className="hidden text-gray-500 md:table-cell">{m.proveedor}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardShell>
    </div>
  )
}
