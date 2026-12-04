import { Suspense } from 'react'
import { Cliente360View } from '../_components/Cliente360View'

export default function Cliente360Page({ params }: { params: { id: string } }) {
  return (
    <Suspense>
      <Cliente360View id={params.id} />
    </Suspense>
  )
}
