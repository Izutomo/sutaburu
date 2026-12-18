import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { Router, type Location, type NavigationType, type Navigator, type To } from 'react-router'

/**
 * claude.ai の共有ページ用の画面移動。
 * 共有ページの URL には「#reserve-size」のような単純な名前しか残せないので、画面のパスと名前を対応させる。
 * 通常の起動（npm run dev / build）では使わない。
 */
const ROUTES: Record<string, string> = {
  about: '/about',
  reserve: '/reserve',
  'reserve-size': '/reserve/size',
  'reserve-confirm': '/reserve/confirm',
  reservations: '/reservations',
}
const HOME_SECTIONS = ['scenes', 'pricing', 'how', 'faq']

interface Entry {
  key: string
  usr: unknown
  /** 画面の中の移動先（#date など）。URL の名前には出さない */
  at: string
}
interface Target {
  pathname: string
  hash: string
}

function toTarget(name: string): Target {
  if (HOME_SECTIONS.includes(name)) return { pathname: '/', hash: `#${name}` }
  if (name.startsWith('ticket-')) return { pathname: `/reservations/${name.slice(7)}`, hash: '' }
  return { pathname: ROUTES[name] ?? '/', hash: '' }
}

function toName({ pathname, hash }: Target): string {
  if (pathname === '/') return HOME_SECTIONS.includes(hash.slice(1)) ? hash.slice(1) : ''
  if (pathname.startsWith('/reservations/')) return `ticket-${pathname.slice(14)}`
  return Object.keys(ROUTES).find((n) => ROUTES[n] === pathname) ?? ''
}

const parse = (to: To): Target => {
  if (typeof to !== 'string') return { pathname: to.pathname || '/', hash: to.hash ?? '' }
  const [pathname = '/', at] = to.split('#')
  return { pathname: pathname || '/', hash: at ? `#${at}` : '' }
}

const href = (t: Target) => `#${toName(t)}`

function read(): Location {
  const target = toTarget(window.location.hash.slice(1))
  const e = (window.history.state ?? null) as Partial<Entry> | null
  return { ...target, hash: target.hash || e?.at || '', search: '', state: e?.usr ?? null, key: e?.key ?? 'default' } as Location
}

export function ShareRouter({ children }: { children: ReactNode }) {
  const [at, setAt] = useState<{ location: Location; type: NavigationType }>(() => ({ location: read(), type: 'POP' as NavigationType }))
  useLayoutEffect(() => {
    const onPop = () => setAt({ location: read(), type: 'POP' as NavigationType })
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const navigator = useMemo<Navigator>(() => {
    const move = (to: To, usr: unknown, type: 'PUSH' | 'REPLACE') => {
      const target = parse(to)
      const entry: Entry = { key: Math.random().toString(36).slice(2, 10), usr: usr ?? null, at: target.hash }
      const url = href(target)
      if (type === 'PUSH') window.history.pushState(entry, '', url)
      else window.history.replaceState(entry, '', url)
      setAt({ location: { ...target, search: '', state: entry.usr, key: entry.key } as Location, type: type as NavigationType })
    }
    return {
      createHref: (to) => href(parse(to)),
      push: (to, state) => move(to, state, 'PUSH'),
      replace: (to, state) => move(to, state, 'REPLACE'),
      go: (n) => window.history.go(n),
    }
  }, [])
  return (
    <Router location={at.location} navigationType={at.type} navigator={navigator}>
      {children}
    </Router>
  )
}
