import { Suspense } from 'react'
import { PreciosView } from './_components/PreciosView'

export default function PreciosPage() {
  return (
    <Suspense>
      <PreciosView />
    </Suspense>
  )
}
