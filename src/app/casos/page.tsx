import { Suspense } from 'react'
import { CasosView } from './_components/CasosView'

export default function CasosPage() {
  return (
    <Suspense>
      <CasosView />
    </Suspense>
  )
}
