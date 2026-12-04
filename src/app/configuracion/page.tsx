import { Suspense } from 'react'
import { ConfiguracionView } from './_components/ConfiguracionView'

export default function ConfiguracionPage() {
  return (
    <Suspense>
      <ConfiguracionView />
    </Suspense>
  )
}
