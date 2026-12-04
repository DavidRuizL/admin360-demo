import { Suspense } from 'react'
import { QuejasView } from './_components/QuejasView'

export default function QuejasPage() {
  return (
    <Suspense>
      <QuejasView />
    </Suspense>
  )
}
