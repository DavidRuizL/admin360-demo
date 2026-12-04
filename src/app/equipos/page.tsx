import { Suspense } from 'react'
import { EquiposView } from './_components/EquiposView'

export default function EquiposPage() {
  return (
    <Suspense>
      <EquiposView />
    </Suspense>
  )
}
