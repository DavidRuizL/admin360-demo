import { Suspense } from 'react'
import { TrazabilidadView } from './_components/TrazabilidadView'

export default function TrazabilidadPage() {
  return (
    <Suspense>
      <TrazabilidadView />
    </Suspense>
  )
}
