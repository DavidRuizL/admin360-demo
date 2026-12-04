import { Suspense } from 'react'
import { InventarioView } from './_components/InventarioView'

export default function InventarioPage() {
  return (
    <Suspense>
      <InventarioView />
    </Suspense>
  )
}
