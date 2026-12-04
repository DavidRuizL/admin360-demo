import { PAISES } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { Pais } from '@/types'

/**
 * Bandera simplificada en SVG (los emoji de bandera no se ven en Windows).
 * Proporción 3:2, borde sutil para que el blanco se distinga sobre fondo blanco.
 */
export function Bandera({ pais, className, title }: { pais: Pais; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 30 20" className={cn('inline-block h-3 w-[18px] shrink-0 overflow-hidden rounded-[2px] align-[-1px] ring-1 ring-black/10', className)} role="img" aria-label={title ?? PAISES[pais].nombre}>
      <title>{title ?? PAISES[pais].nombre}</title>
      {pais === 'CO' && (<><rect width="30" height="10" fill="#FCD116" /><rect y="10" width="30" height="5" fill="#003893" /><rect y="15" width="30" height="5" fill="#CE1126" /></>)}
      {pais === 'EC' && (<><rect width="30" height="10" fill="#FFD100" /><rect y="10" width="30" height="5" fill="#034EA2" /><rect y="15" width="30" height="5" fill="#ED1C24" /><circle cx="15" cy="10" r="3" fill="#7a5a1d" opacity="0.85" /></>)}
      {pais === 'PE' && (<><rect width="30" height="20" fill="#fff" /><rect width="10" height="20" fill="#D91023" /><rect x="20" width="10" height="20" fill="#D91023" /></>)}
      {pais === 'DO' && (<><rect width="30" height="20" fill="#fff" /><rect width="13" height="8" fill="#002D62" /><rect x="17" width="13" height="8" fill="#CE1126" /><rect y="12" width="13" height="8" fill="#CE1126" /><rect x="17" y="12" width="13" height="8" fill="#002D62" /></>)}
      {pais === 'ES' && (<><rect width="30" height="20" fill="#AA151B" /><rect y="5" width="30" height="10" fill="#F1BF00" /></>)}
      {pais === 'AE' && (<><rect width="30" height="20" fill="#fff" /><rect width="30" height="6.67" fill="#00732F" /><rect y="13.33" width="30" height="6.67" fill="#000" /><rect width="8" height="20" fill="#FF0000" /></>)}
    </svg>
  )
}

/** Bandera + nombre del país */
export function PaisTag({ pais, corto, className }: { pais: Pais; corto?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      <Bandera pais={pais} />
      <span>{corto ? PAISES[pais].corto : PAISES[pais].nombre}</span>
    </span>
  )
}
