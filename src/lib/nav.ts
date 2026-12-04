import type { Rol } from '@/types'
import {
  BarChart3, Boxes, ClipboardList, Cpu, FileText, GitBranch, LayoutDashboard, MessageSquareWarning, Settings, Tags, Users, Wallet,
} from 'lucide-react'

export interface NavItem { label: string; href: string; icon: React.ElementType; roles: Rol[] }
export interface NavGroup { label: string; items: NavItem[] }

const TODOS: Rol[] = ['GERENCIA', 'COMERCIAL', 'PRODUCCION', 'CALIDAD', 'CARTERA']

export const NAV: NavGroup[] = [
  { label: 'Principal', items: [
    { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, roles: ['GERENCIA', 'COMERCIAL', 'CARTERA'] },
  ] },
  { label: 'Comercial', items: [
    { label: 'Clientes 360', href: '/clientes', icon: Users, roles: ['GERENCIA', 'COMERCIAL', 'CARTERA'] },
    { label: 'Cotizaciones', href: '/cotizaciones', icon: FileText, roles: ['GERENCIA', 'COMERCIAL'] },
    { label: 'Listas de precios', href: '/precios', icon: Tags, roles: ['GERENCIA', 'COMERCIAL'] },
  ] },
  { label: 'Operación', items: [
    { label: 'Casos', href: '/casos', icon: ClipboardList, roles: ['GERENCIA', 'COMERCIAL', 'PRODUCCION', 'CALIDAD'] },
    { label: 'Quejas y reclamos', href: '/quejas', icon: MessageSquareWarning, roles: ['GERENCIA', 'COMERCIAL', 'PRODUCCION', 'CALIDAD', 'CARTERA'] },
    { label: 'Trazabilidad', href: '/trazabilidad', icon: GitBranch, roles: ['GERENCIA', 'PRODUCCION', 'CALIDAD'] },
    { label: 'Inventario', href: '/inventario', icon: Boxes, roles: ['GERENCIA', 'PRODUCCION', 'CALIDAD'] },
    { label: 'Equipos', href: '/equipos', icon: Cpu, roles: ['GERENCIA', 'PRODUCCION', 'CALIDAD'] },
  ] },
  { label: 'Finanzas', items: [
    { label: 'Cartera', href: '/cartera', icon: Wallet, roles: ['GERENCIA', 'CARTERA', 'COMERCIAL'] },
  ] },
  { label: 'Análisis', items: [
    { label: 'Reportes', href: '/reportes', icon: BarChart3, roles: ['GERENCIA', 'COMERCIAL', 'CARTERA'] },
  ] },
  { label: 'Sistema', items: [
    { label: 'Configuración', href: '/configuracion', icon: Settings, roles: ['GERENCIA', 'CALIDAD'] },
  ] },
]

/** Títulos de la barra superior (regla C3: el título va solo en el Topbar, nunca h1 en la página) */
export const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard comercial',
  '/cotizaciones': 'Cotizaciones',
  '/clientes': 'Clientes 360',
  '/precios': 'Listas de precios',
  '/casos': 'Casos y producción',
  '/quejas': 'Quejas y reclamos',
  '/trazabilidad': 'Trazabilidad',
  '/inventario': 'Inventario y compras',
  '/equipos': 'Gestión de equipos',
  '/cartera': 'Facturación y cartera',
  '/reportes': 'Reportes',
  '/configuracion': 'Configuración',
}

/** Acceso por ruta; las subrutas (/clientes/c-01) heredan el permiso de su módulo */
export function puedeVer(rol: Rol, href: string): boolean {
  const base = '/' + (href.split('?')[0]!.split('/')[1] ?? '')
  for (const g of NAV) for (const i of g.items) if (i.href === base) return i.roles.includes(rol)
  return TODOS.includes(rol)
}

export function inicioPorRol(rol: Rol): string {
  return rol === 'PRODUCCION' || rol === 'CALIDAD' ? '/casos' : '/dashboard'
}
