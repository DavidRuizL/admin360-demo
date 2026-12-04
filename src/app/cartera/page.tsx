import { Suspense } from 'react'
import { CarteraView } from './_components/CarteraView'

export default function CarteraPage() {
  return (
    <Suspense>
      <CarteraView />
    </Suspense>
  )
}
