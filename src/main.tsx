import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes } from 'react-router'
import '@fontsource/line-seed-jp/400.css'
import '@fontsource/line-seed-jp/700.css'
import '@fontsource/line-seed-jp/800.css'
import '@fontsource/barlow-semi-condensed/latin-700-italic.css'
import './styles/base.css'
import './styles/home.css'
import './styles/reserve.css'
import { ShareRouter } from './share/ShareRouter'
import { Shell } from './components/Shell'
import { About } from './pages/About'
import { Home } from './pages/Home'
import { ReservationList, Ticket } from './pages/Reservations'
import { StepConfirm, StepPlan, StepSize } from './reserve/ReservePages'
import { DraftProvider } from './state/draft'

/** 共有ページ用のビルドだけ、画面移動のしくみを差し替える */
const AppRouter = import.meta.env.MODE === 'share' ? ShareRouter : BrowserRouter
const restart = () => {
  window.history.replaceState(null, '', import.meta.env.MODE === 'share' ? '#' : '/')
  window.location.reload()
}

/** 保存データが壊れているなどで表示できないときの逃げ道 */
class Rescue extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="plain">
        <h1>画面を表示できませんでした</h1>
        <p>この端末に保存した体験版のデータが、読み取れなくなっている可能性があります。</p>
        <div className="plain-actions">
          <button type="button" className="btn" onClick={restart}><span>ホームへ戻る</span></button>
          <button
            type="button"
            className="btn-line"
            onClick={() => {
              try {
                for (const s of [localStorage, sessionStorage])
                  Object.keys(s).filter((k) => k.startsWith('staburu:')).forEach((k) => s.removeItem(k))
              } catch {
                /* 保存領域が使えないなら消すものもない */
              }
              restart()
            }}
          >
            デモデータを消してやり直す
          </button>
        </div>
      </div>
    )
  }
}

const NotFound = () => (
  <div className="plain">
    <h1 tabIndex={-1}>ページが見つかりません</h1>
    <div className="plain-actions"><Link className="btn" to="/"><span>ホームへ戻る</span></Link></div>
  </div>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Rescue>
    <DraftProvider>
      <AppRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Home />} />
            <Route path="about" element={<About />} />
            <Route path="reserve" element={<StepPlan />} />
            <Route path="reserve/size" element={<StepSize />} />
            <Route path="reserve/confirm" element={<StepConfirm />} />
            <Route path="reservations" element={<ReservationList />} />
            <Route path="reservations/:id" element={<Ticket />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AppRouter>
    </DraftProvider>
    </Rescue>
  </StrictMode>,
)
