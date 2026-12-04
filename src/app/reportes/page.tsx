import { Suspense } from 'react'
import { ReportesView } from './_components/ReportesView'

export default function ReportesPage() {
  return (
    <Suspense>
      <ReportesView />
    </Suspense>
  )
}
