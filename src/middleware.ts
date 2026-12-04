import { NextResponse, type NextRequest } from 'next/server'

const COOKIE = 'admin360_session'

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  const tieneSesion = !!req.cookies.get(COOKIE)?.value
  if (pathname === '/login') {
    return tieneSesion ? NextResponse.redirect(new URL('/', req.url)) : NextResponse.next()
  }
  if (!tieneSesion) return NextResponse.redirect(new URL('/login', req.url))
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next|favicon|logo|.*\.(?:png|jpg|svg|ico)$).*)'],
}
