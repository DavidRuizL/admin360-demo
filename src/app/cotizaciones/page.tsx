import { Suspense } from 'react'
import { CotizacionesView } from './_components/CotizacionesView'

export default function CotizacionesPage() {
  return (
    <Suspense>
      <CotizacionesView />
    </Suspense>
  )
}
