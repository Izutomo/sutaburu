import { useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router'
import { BRAND, COUNTER, PRICE_AS_OF } from '../config/brand'
import { useBegin } from '../home/useBegin'
import { useReservations } from '../state/reservations'
import { DemoSettings } from './DemoSettings'
import { Logo } from './Logo'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const targetOf = (hash: string) => {
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)))
  } catch {
    return null // 壊れた URL は無視する
  }
}

/** 画面が変わったら先頭か目的の見出しへ移動し、見出しにフォーカスを移す */
function useRouteFocus() {
  const { pathname, hash, key } = useLocation()
  const type = useNavigationType()
  const first = useRef(true)
  const prevPath = useRef(pathname)
  useEffect(() => {
    const initial = first.current
    first.current = false
    const samePage = prevPath.current === pathname
    prevPath.current = pathname
    if (hash) {
      const el = targetOf(hash)
      if (el) {
        el.scrollIntoView({ block: 'start', behavior: samePage && !initial && !calm() ? 'smooth' : 'auto' })
        const head = el.hasAttribute('tabindex') ? el : el.querySelector<HTMLElement>('h2[tabindex], h3[tabindex]')
        head?.focus({ preventScroll: true })
      }
      return
    }
    if (initial || (samePage && type !== 'PUSH')) return
    if (type === 'POP') {
      // 「戻る」ではブラウザが覚えている位置に従い、その位置の見出しにフォーカスを置く
      const t = requestAnimationFrame(() => {
        const heads = [...document.querySelectorAll<HTMLElement>('main :is(h1, h2, h3, section)[tabindex="-1"]')]
        const near = heads.filter((h) => h.getBoundingClientRect().top < window.innerHeight / 2).at(-1)
        ;(near ?? heads[0])?.focus({ preventScroll: true })
      })
      return () => cancelAnimationFrame(t)
    }
    window.scrollTo(0, 0)
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
  }, [pathname, hash, key, type])
}

const StorageNotice = () =>
  useReservations().persistent ? null : (
    <p className="storage-notice" role="status">
      この端末ではデータを保存できないため、予約は画面を開いている間だけ残ります。再読み込みすると消えます。
    </p>
  )

export function Shell() {
  useRouteFocus()
  const { pathname } = useLocation()
  const { list } = useReservations()
  const active = list.filter((r) => r.status === 'active').length
  const { renew } = useBegin()
  const inFlow = pathname === '/reserve' || pathname.startsWith('/reserve/')
  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        本文へ移動
      </a>
      <p className="demo-band">{BRAND.demoNotice}</p>
      <header className="header">
        <Link to="/" className="header-logo" aria-label={`${BRAND.name} ホーム`}>
          <Logo />
        </Link>
        <nav className="header-nav" aria-label="メイン">
          <NavLink to="/about"><span>事業紹介</span></NavLink>
          <Link to="/#pricing"><span>料金</span></Link>
          <Link to="/#how"><span>借り方</span></Link>
          <Link to="/#faq" aria-label="よくある質問"><span className="faq-long">よくある質問</span><span className="faq-short">FAQ</span></Link>
          <NavLink to="/reservations">
            <span>予約を確認</span>
            {active > 0 && <span className="header-count"><span className="num">{active}</span><span className="vh">件</span></span>}
          </NavLink>
        </nav>
        {!inFlow && (
          <Link to="/reserve" className="btn header-cta" onClick={renew}><span>空き状況を確認する</span></Link>
        )}
      </header>
      <StorageNotice />
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-about">
          <h2>この体験版について</h2>
          <ul>
            <li>「{BRAND.name}」は事業構想の段階です。実際の予約・決済は行われず、入力した内容は外部に送信されません。</li>
            <li>{COUNTER.campus}を例にしています。大学や生協との提携、窓口の場所、サービス開始日はいずれも決まっていません。</li>
            <li>料金は{PRICE_AS_OF}です。営業日・営業時間・在庫・再貸出までの日数は、体験用の仮の設定です。</li>
            <li>予約データはこの端末のブラウザだけに保存されます。ほかの人の在庫とは連動しません。</li>
          </ul>
        </div>
        <DemoSettings />
      </div>
    </footer>
  )
}

/** スマホの画面下に固定する帯。本文側の余白は CSS の --bar-h で確保する */
export const BottomBar = ({ children, label }: { children: ReactNode; label: string }) => {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const root = document.documentElement
    const apply = () => root.style.setProperty('--bar-h', `${el.offsetHeight}px`)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--bar-h')
    }
  }, [])
  return (
    <div className="bottom-bar" ref={ref} role="region" aria-label={label}>
      {children}
    </div>
  )
}
