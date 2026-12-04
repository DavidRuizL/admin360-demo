import { AppShell } from '@/components/layout/AppShell'
import { QueryProvider } from '@/providers/query-provider'
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Toaster } from 'sonner'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Admin 360 — Innmetec',
  description: 'Sistema de gestión administrativa y comercial de Innmetec (demo)',
}

export const viewport: Viewport = {
  colorScheme: 'light',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={inter.className}>
        <QueryProvider>
          <AppShell>{children}</AppShell>
        </QueryProvider>
        <Toaster richColors position="top-right" />
      </body>
    </html>
  )
}
