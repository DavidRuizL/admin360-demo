'use client'

import { cn } from '@/lib/utils'
import { useEffect, useRef, useState } from 'react'

export interface Opcion {
  id: string
  label: string
  sub?: string
}

/** Selector con búsqueda (equivalente a SearchSelectColegio / SearchSelectMunicipio de C3) */
export function SearchSelect({ opciones, value, onChange, placeholder, error, vacio = 'Sin resultados', footer }: {
  opciones: Opcion[]
  value: string
  onChange: (id: string, opcion: Opcion | null) => void
  placeholder: string
  error?: boolean
  vacio?: string
  footer?: React.ReactNode
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const seleccionada = opciones.find((o) => o.id === value) ?? null

  useEffect(() => {
    function h(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const filtradas = query ? opciones.filter((o) => n(`${o.label} ${o.sub ?? ''}`).includes(n(query))) : opciones

  return (
    <div ref={ref} className="relative">
      {seleccionada ? (
        <div className={cn('flex min-h-[34px] items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-sm', error ? 'border-red-400' : 'border-[#0274be] bg-[#e6f2fa]')}>
          <span className="min-w-0">
            <span className="block truncate font-medium text-[#0274be]">{seleccionada.label}</span>
            {seleccionada.sub && <span className="block truncate text-[11px] text-gray-500">{seleccionada.sub}</span>}
          </span>
          <button type="button" onClick={() => { onChange('', null); setQuery('') }} className="text-xs text-gray-400 hover:text-gray-600" aria-label="Quitar selección">✕</button>
        </div>
      ) : (
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className={cn('w-full rounded-md border px-3 py-1.5 text-sm outline-none focus:ring-1', error ? 'border-red-400 focus:border-red-500 focus:ring-red-200' : 'border-gray-200 focus:border-[#0274be] focus:ring-[#0274be]')}
        />
      )}
      {open && !seleccionada && (
        <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {filtradas.length === 0 && <p className="px-3 py-2 text-xs text-gray-400">{vacio}</p>}
          {filtradas.slice(0, 30).map((o) => (
            <button key={o.id} type="button" onClick={() => { onChange(o.id, o); setOpen(false); setQuery('') }} className="block w-full px-3 py-2 text-left hover:bg-gray-50">
              <span className="block truncate text-xs font-medium text-[#1d3461]">{o.label}</span>
              {o.sub && <span className="block truncate text-[11px] text-gray-400">{o.sub}</span>}
            </button>
          ))}
          {footer}
        </div>
      )}
    </div>
  )
}
