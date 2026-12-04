'use client'

import { apiData, qs } from '@/lib/api'
import { useQuery } from '@tanstack/react-query'
import { FilterSelect } from './ui'

/** Filtro por ciudad (de la institución donde se opera el caso); la lista respeta el mercado seleccionado */
export function FiltroCiudad({ value, onChange, mercado = '' }: { value: string; onChange: (v: string) => void; mercado?: string }) {
  const { data: ciudades = [] } = useQuery({ queryKey: ['ciudades', mercado], queryFn: () => apiData<string[]>(`/ciudades${qs({ mercado })}`), staleTime: Infinity })
  return <FilterSelect value={value} onChange={onChange} placeholder="Todas las ciudades" options={ciudades.map((c) => ({ value: c, label: c }))} />
}
