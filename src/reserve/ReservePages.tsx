import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { BRAND, COUNTER, DEMO_RENTERS, PRICE_AS_OF } from '../config/brand'
import { EXTENSION, LATE_PICKUP, LATE_PICKUP_NOTE } from '../config/catalog'
import { SCHEDULE } from '../config/schedule'
import { BottomBar } from '../components/Shell'
import { FieldHead, Garment, Yen } from '../components/bits'
import { keepTime, productTitle, reservedLines, type Issue } from '../domain/order'
import { billingDuration, checkProduct, planOf, rentalLabel } from '../domain/pricing'
import { checkDuration, durationOf, usableSpan } from '../domain/schedule'
import { clock, fullDate, longDate, shortDate } from '../domain/time'
import { useFreshDate } from '../state/draft'
import { placeReservation } from '../state/reservations'
import { DateField } from './DateField'
import { DurationField, TimeField } from './fields'
import { PlanWhy, ProductField } from './ProductField'
import { Progress } from './Progress'
import { SizeField, StockResult } from './SizeField'
import { issuesOf, useOrder, type Order } from './useOrder'

interface Notice {
  notice?: string
  /** 移動した先で、不足や未選択をすぐ赤く出す */
  showMissing?: boolean
  /** 確認画面の「修正」から来た。直したらまっすぐ確認へ戻れるようにする */
  from?: 'confirm'
}

/** 画面が開いた直後の押下か。前の画面の連打が、次の画面のボタンに当たるのを防ぐ */
function useJustOpened() {
  const at = useRef(0)
  useEffect(() => {
    at.current = performance.now()
  }, [])
  return () => performance.now() - at.current < 600
}

const useTitle = (t: string) =>
  useEffect(() => {
    document.title = `${t}｜${BRAND.name}`
  }, [t])

/** 不備のある最初の場所へ移動する */
function focusField(field: string) {
  requestAnimationFrame(() => {
    const root = document.getElementById(field.startsWith('size-') && !document.getElementById(field) ? 'sizes' : field)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    root?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
    root?.querySelector<HTMLElement>('h2, h3')?.focus({ preventScroll: true })
  })
}

/* ---------- 共通の枠 ---------- */

function Frame({
  step, title, order, children, next, notice,
}: {
  step: 1 | 2 | 3
  title: string
  order: Order
  children: ReactNode
  next: { label: string; onClick: () => void; busy?: boolean }
  notice: string
}) {
  useTitle(title)
  const { quote, back, draft, product } = order
  const total = quote ? <Yen value={quote.total} /> : <span className="bar-none">{product ? '選び直し' : '未選択'}</span>
  const due = back
    ? <><span>{shortDate(back.date)}</span> <span className="num">{clock(back.minutes)}</span></>
    : <span className="bar-none">未定</span>
  const button = (
    <button type="button" className="btn" onClick={next.onClick} aria-disabled={next.busy || undefined}>
      <span>{next.label}</span>
    </button>
  )
  return (
    <div className="reserve">
      <Progress step={step} />
      <div className="reserve-grid">
        <div className="reserve-main">
          <h1 tabIndex={-1}>{title}</h1>
          <p className="notice" role="status" data-empty={!notice || undefined}>{notice}</p>
          {children}
          {step > 1 && (
            <p className="back-link">
              <Link to={step === 2 ? '/reserve' : '/reserve/size'}>{step === 2 ? '日時と商品に戻る' : 'サイズと空きに戻る'}</Link>
            </p>
          )}
        </div>
        <aside className="reserve-side" aria-label="選択中の内容">
          <h2>選択中の内容</h2>
          <dl>
            <div><dt>受取</dt><dd>{draft.date ? `${longDate(draft.date)} ${draft.time !== null ? clock(draft.time) : '時刻未定'}` : '未選択'}</dd></div>
            <div><dt>利用時間</dt><dd>{durationOf(draft.duration).label}</dd></div>
            <div><dt>借りるもの</dt><dd>{product ? productTitle(product) : '未選択'}</dd></div>
            <div className="side-back"><dt>返却予定</dt><dd>{due}</dd></div>
            <div className="side-total"><dt>合計</dt><dd>{total}</dd></div>
          </dl>
          {button}
          <p className="side-note">{PRICE_AS_OF}</p>
        </aside>
      </div>
      <BottomBar label="合計と次の操作">
        <dl className="bar-facts">
          <div><dt>合計</dt><dd>{total}</dd></div>
          <div><dt>返却予定</dt><dd className="bar-back">{due}</dd></div>
        </dl>
        {button}
      </BottomBar>
    </div>
  )
}

/** すでに確定した下書きで戻ってきたとき。二重予約を防ぐ */
function AlreadyPlaced({ order }: { order: Order }) {
  const navigate = useNavigate()
  const { placed, reset } = order
  const active = placed!.status === 'active'
  const title = active ? 'この内容は予約済みです' : 'この内容は取り消し済みです'
  useTitle(title)
  return (
    <div className="reserve plain">
      <h1 tabIndex={-1}>{title}</h1>
      <p>デモ予約番号 <b className="num">{placed!.number}</b></p>
      <div className="plain-actions">
        <Link className="btn" to={`/reservations/${placed!.id}`}><span>予約票を見る</span></Link>
        <button type="button" className="btn-line" onClick={() => { reset(); navigate('/reserve') }}>新しく予約する</button>
      </div>
    </div>
  )
}

const useIncoming = () => (useLocation().state ?? {}) as Notice

/** 操作の結果を知らせる一文。前の画面から戻された理由は、何か変えるまで消さない */
function useNotice(initial = '') {
  const [notice, set] = useState({ text: initial, keep: true })
  useEffect(() => {
    if (!notice.text || notice.keep) return
    const t = setTimeout(() => set({ text: '', keep: false }), 8000)
    return () => clearTimeout(t)
  }, [notice])
  return [notice.text, (text: string) => set({ text, keep: false })] as const
}

/* ---------- ① 日時と商品 ---------- */

export function StepPlan() {
  const order = useOrder()
  const { draft, patch, now, step1, step2, back, product } = order
  const navigate = useNavigate()
  const incoming = useIncoming()
  const [tried, setTried] = useState(Boolean(incoming.showMissing))
  // 直したあとに「戻る」や再読み込みをしても、古い理由を出さない
  const [notice, setNotice] = useNotice(step1.length > 0 ? incoming.notice : '')
  const justOpened = useJustOpened()
  useFreshDate(now)
  if (order.placed) return <AlreadyPlaced order={order} />

  const err = (prefix: string) => issuesOf(step1, prefix).filter((i) => tried || !i.missing)[0]?.message
  const change = (p: Parameters<typeof patch>[0]) => {
    setNotice('')
    patch(p)
  }
  const toConfirm = incoming.from === 'confirm' && step1.length === 0 && step2.length === 0
  const badPlan = product?.kind === 'plan' ? checkProduct(product, draft.duration, draft.date) : null
  return (
    <Frame
      step={1}
      title="日時と商品を選ぶ"
      order={order}
      notice={notice}
      next={{
        label: toConfirm ? '確認に戻る' : 'サイズと空きへ',
        onClick: () => {
          if (toConfirm) return navigate('/reserve/confirm')
          if (step1.length === 0) return navigate('/reserve/size', { state: { from: incoming.from } })
          if (step1.every((i) => i.missing) && justOpened()) return
          setTried(true)
          focusField(step1[0]!.field)
        },
      }}
    >
      <section className="field" id="date" aria-labelledby="date-h">
        <FieldHead id="date" error={err('date')}>受取日</FieldHead>
        <DateField value={draft.date} now={now} onChange={(date) => change({ date })} />
      </section>

      <section className="field" id="duration" aria-labelledby="duration-h">
        <FieldHead
          id="duration"
          error={draft.date && !checkDuration(draft.duration, draft.date, null, now).ok ? err('duration') && '利用時間を選び直してください' : undefined}
        >
          利用時間
        </FieldHead>
        <DurationField value={draft.duration} date={draft.date} now={now} onChange={(duration) => change({ duration })} />
      </section>

      <section className="field" id="time" aria-labelledby="time-h">
        <FieldHead id="time" error={err('time')}>受取予定時刻</FieldHead>
        <p className="field-help" id="time-help">
          窓口の営業時間（仮）は平日{clock(SCHEDULE.openMinutes)}〜{clock(SCHEDULE.closeMinutes)}です。{LATE_PICKUP_NOTE}
        </p>
        <TimeField
          error={err('time')}
          date={draft.date}
          duration={draft.duration}
          value={draft.time}
          now={now}
          onChange={(time) => change({ time })}
          onSwitchDuration={(duration) => {
            patch({ duration, time: keepTime(draft.time, draft.date, duration, now).time })
            setNotice(`利用時間を${durationOf(duration).label}に変えました。`)
            document.getElementById('time-h')?.focus({ preventScroll: true })
          }}
        />
        {back && draft.time !== null && draft.date && (draft.duration === 'd1' || draft.duration === 'h3') && draft.time >= LATE_PICKUP && (
          <p className="why" role="status">
            {product && draft.duration === 'd1' && billingDuration(product, draft.duration, draft.time) === 'h3' && '3時間料金を適用しました。'}
            返却は{clock(back.minutes)}までです。利用可能時間は{usableSpan(draft.date, draft.time, draft.duration)}です。
          </p>
        )}
      </section>

      <section className="field" id="product" aria-labelledby="product-h">
        <FieldHead id="product" error={err('product')}>借りるもの</FieldHead>
        {product?.kind === 'plan' && badPlan && !badPlan.ok && (
          <PlanWhy plan={planOf(product.planId)} reason={`選択中の${planOf(product.planId).name}は、この条件では借りられません`} order={{ ...order, patch: change }} onNotice={setNotice} />
        )}
        <ProductField order={{ ...order, patch: change }} onNotice={setNotice} />
      </section>
    </Frame>
  )
}

/* ---------- ② サイズと空き ---------- */

export function StepSize() {
  const order = useOrder()
  const { step1, step2, patch } = order
  const navigate = useNavigate()
  const incoming = useIncoming()
  const [tried, setTried] = useState(Boolean(incoming.showMissing))
  const [notice, setNotice] = useNotice(step2.length > 0 ? incoming.notice : '')
  if (order.placed) return <AlreadyPlaced order={order} />
  if (step1.length > 0) return <Navigate to="/reserve" replace state={backTo(step1)} />
  const quiet: Order = {
    ...order,
    patch: (p) => {
      setNotice('')
      patch(p)
    },
  }
  return (
    <Frame
      step={2}
      title="サイズと空きを確認する"
      order={order}
      notice={notice}
      next={{
        label: incoming.from === 'confirm' ? '確認に戻る' : '確認へ',
        onClick: () => {
          if (step2.length === 0) return navigate('/reserve/confirm')
          setTried(true)
          focusField(step2[0]!.field)
        },
      }}
    >
      <SizeField order={quiet} showMissing={tried} />
      <StockResult order={quiet} onNotice={setNotice} />
    </Frame>
  )
}

const backTo = (issues: readonly Issue[]): Notice => {
  const broken = issues.find((i) => !i.missing)
  return { showMissing: true, notice: broken ? `条件を選び直してください。${broken.message}。` : 'まだ選んでいない項目があります。' }
}

/* ---------- ③ 確認 ---------- */

export function StepConfirm() {
  const order = useOrder()
  const { draft, patch, step1, step2, quote, back, product } = order
  const navigate = useNavigate()
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  const justOpened = useJustOpened()
  if (order.placed && !locked.current) return <AlreadyPlaced order={order} />
  if (step1.length > 0) return <Navigate to="/reserve" replace state={backTo(step1)} />
  if (step2.length > 0 && !locked.current) return <Navigate to="/reserve/size" replace state={backTo(step2)} />
  if (!product || !quote || !back) return null

  const submit = () => {
    // 前の画面の「確認へ」を連打した勢いで、内容を読まずに確定しないようにする
    if (locked.current || justOpened()) return
    locked.current = true
    setBusy(true)
    const result = placeReservation(draft)
    if (result.ok) return navigate(`/reservations/${result.reservation.id}`, { replace: true, state: { fresh: true } })
    locked.current = false
    setBusy(false)
    navigate(result.step === 1 ? '/reserve' : '/reserve/size', { replace: true, state: backTo(result.issues) })
  }
  const lines = reservedLines(draft)
  return (
    <Frame
      step={3}
      title="内容を確認する"
      order={order}
      notice=""
      next={{ label: busy ? '確定しています' : 'デモ予約を確定する', onClick: submit, busy }}
    >
      <dl className="review">
        <Row label="受取" to="/reserve#date" edit="受取日時">
          <b className="review-when">{fullDate(draft.date!)} <span className="num">{clock(draft.time!)}</span></b>
        </Row>
        <Row label="返却予定" to="/reserve#duration" edit="利用時間">
          <b className="review-when is-back">{fullDate(back.date)} <span className="num">{clock(back.minutes)}</span></b>
          <span>{draft.duration === 'h3' && draft.time! >= LATE_PICKUP
            ? `3時間料金（利用可能時間 ${usableSpan(draft.date!, draft.time!, draft.duration)}）`
            : `${durationOf(draft.duration).label}（${durationOf(draft.duration).due}）`}</span>
        </Row>
        <Row label="受取・返却の窓口">
          <b>{COUNTER.desk}</b>
          <span>{COUNTER.campus}の例</span>
        </Row>
        <Row label="借りるもの" to="/reserve#product" edit="借りるもの">
          <b>{productTitle(product)}</b>
        </Row>
        <Row label="品目とサイズ" to="/reserve/size#sizes" edit="サイズ">
          <ul className="review-items">
            {lines.map((l) => (
              <li key={l.item}><Garment art={l.art} /><span>{l.name}</span><b>{l.size ?? (l.skuId ? 'フリー' : '付属')}</b></li>
            ))}
          </ul>
        </Row>
        <Row label="料金">
          <ul className="review-price">
            {quote.lines.map((l) => (
              <li key={l.label}><span>{l.label}（{rentalLabel(product, draft.duration, draft.time)}）</span><Yen value={l.amount} /></li>
            ))}
            <li className="is-total"><span>合計</span><Yen value={quote.total} /></li>
          </ul>
          <span>{PRICE_AS_OF}</span>
        </Row>
        <div className="review-row">
          <dt id="renter-l">利用者（架空）</dt>
          <dd>
            <div className="renters" role="radiogroup" aria-labelledby="renter-l">
              {DEMO_RENTERS.map((r) => (
                <label key={r.id} className="pick renter">
                  <input type="radio" className="vh" name="renter" value={r.id} checked={draft.renterId === r.id} onChange={() => patch({ renterId: r.id })} />
                  {r.name}
                </label>
              ))}
            </div>
            <span>体験用の架空の名前です。本名や連絡先は入力しません。</span>
          </dd>
        </div>
      </dl>
      <div className="terms">
        <h2>受取の前に</h2>
        <ul>
          <li><b>学生証をお持ちください。</b>窓口での本人確認に使います。</li>
          <li><b>洗わずに、そのまま返せます。</b></li>
          <li><b>返却が遅れるとき</b>は延長料金がかかります。{EXTENSION.hourly}{EXTENSION.daily}{EXTENSION.undecided}</li>
        </ul>
      </div>
    </Frame>
  )
}

const Row = ({ label, to, edit, children }: { label: string; to?: string; edit?: string; children: ReactNode }) => (
  <div className="review-row">
    <dt>{label}</dt>
    <dd>{children}</dd>
    {to && <Link to={to} state={{ from: 'confirm' }} className="review-edit">修正<span className="vh">する（{edit}）</span></Link>}
  </div>
)
