import { Suspense } from 'react'
import { ClientesView } from './_components/ClientesView'

export default function ClientesPage() {
  return (
    <Suspense>
      <ClientesView />
    </Suspense>
  )
}
