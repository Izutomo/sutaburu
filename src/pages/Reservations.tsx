import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { BRAND, COUNTER } from '../config/brand'
import { EXTENSION, LATE_PICKUP } from '../config/catalog'
import { Garment, Yen } from '../components/bits'
import { canCancel, isBeforePickup, type Reservation } from '../domain/order'
import { clock, fullDate, isBefore, longDate, monthDay, shortDate, weekdayName, type Moment } from '../domain/time'
import { Progress } from '../reserve/Progress'
import { useNow } from '../state/clock'
import { useBegin } from '../home/useBegin'
import { normalizeDraft, useDraft } from '../state/draft'
import { cancelReservation, useReservations } from '../state/reservations'

const statusOf = (r: Reservation, now: Moment) =>
  r.status === 'cancelled'
    ? { label: '取消済み', tone: 'off' }
    : isBeforePickup(r, now)
      ? { label: '受取前', tone: 'on' }
      : isBefore(now, { date: r.returnDate, minutes: r.returnTime })
        ? { label: '受取予定時刻を過ぎています', tone: 'mid' }
        : { label: '返却予定を過ぎています', tone: 'mid' }

/* ---------- 一覧 ---------- */

export function ReservationList() {
  const { list } = useReservations()
  const now = useNow()
  const { renew } = useBegin()
  useEffect(() => {
    document.title = `予約を確認｜${BRAND.name}`
  }, [])
  const sorted = [...list].sort((a, b) =>
    a.status !== b.status ? (a.status === 'active' ? -1 : 1) : a.pickupDate.localeCompare(b.pickupDate) || a.pickupTime - b.pickupTime,
  )
  return (
    <div className="plain list-page">
      <h1 tabIndex={-1}>予約を確認</h1>
      {sorted.length === 0 ? (
        <>
          <p>この端末には、まだデモ予約がありません。受取日と利用時間を選ぶと、空きを確認できます。</p>
          <div className="plain-actions">
            <Link className="btn" to="/reserve" onClick={renew}><span>空き状況を確認する</span></Link>
          </div>
        </>
      ) : (
        <>
          <p>この端末に保存されているデモ予約です。選ぶと予約票が開きます。</p>
          <ul className="res-list">
            {sorted.map((r) => {
              const s = statusOf(r, now)
              return (
                <li key={r.id}>
                  <Link to={`/reservations/${r.id}`} className="res-row" data-off={r.status === 'cancelled' || undefined}>
                    <span className="res-when"><span className="num">{monthDay(r.pickupDate)}</span>({weekdayName(r.pickupDate)})<span className="num">{clock(r.pickupTime)}</span></span>
                    <span className="res-what"><b>{r.title}</b>{r.durationLabel}・{shortDate(r.returnDate)} {clock(r.returnTime)}返却予定</span>
                    <span className={`tag tag-${s.tone}`}>{s.label}</span>
                    <span className="res-no num">{r.number}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
          <div className="plain-actions">
            <Link className="btn" to="/reserve" onClick={renew}><span>もう一件、空きを確認する</span></Link>
          </div>
        </>
      )}
    </div>
  )
}

/* ---------- 予約票 ---------- */

export function Ticket() {
  const { id } = useParams()
  const { list } = useReservations()
  const now = useNow()
  const navigate = useNavigate()
  const { reset } = useDraft()
  const fresh = Boolean((useLocation().state as { fresh?: boolean } | null)?.fresh)
  const r = list.find((x) => x.id === id)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    document.title = `予約票｜${BRAND.name}`
  }, [])

  if (!r)
    return (
      <div className="plain">
        <h1 tabIndex={-1}>予約が見つかりません</h1>
        <p>この端末に保存されていない予約か、消去された予約です。</p>
        <div className="plain-actions">
          <Link className="btn" to="/reservations"><span>予約の一覧を見る</span></Link>
          <Link className="btn-line" to="/reserve">空き状況を確認する</Link>
        </div>
      </div>
    )

  const s = statusOf(r, now)
  const cancelled = r.status === 'cancelled'
  const again = () => {
    const same = normalizeDraft(r.draft)
    if (!same) return navigate('/reserve')
    reset({ ...same, autoDate: false })
    navigate('/reserve/confirm')
  }
  return (
    <div className="ticket-page">
      {fresh && !cancelled && <Progress step={4} />}
      <h1 tabIndex={-1} ref={heading}>
        {cancelled ? '取り消したデモ予約' : fresh ? 'デモ予約を確定しました' : '予約票'}
      </h1>
      {cancelled && <p className="ticket-lead" role="status">このデモ予約は取り消され、在庫は元に戻っています。</p>}

      <article className="ticket" data-off={cancelled || undefined} aria-label={`デモ予約 ${r.number}`}>
        <header className="ticket-top">
          <div>
            <p>デモ予約番号</p>
            <p className="ticket-no num">{r.number}</p>
          </div>
          <span className={`tag tag-${s.tone}`}>{s.label}</span>
        </header>
        <div className="ticket-times">
          <div>
            <h2>受取</h2>
            <p className="ticket-date">{longDate(r.pickupDate)}</p>
            <p className="ticket-time num">{clock(r.pickupTime)}</p>
          </div>
          <div className="is-back">
            <h2>返却予定</h2>
            <p className="ticket-date">{longDate(r.returnDate)}</p>
            <p className="ticket-time num">{clock(r.returnTime)}</p>
          </div>
        </div>
        {!cancelled && <p className="ticket-id">学生証をお持ちください</p>}
        <dl className="ticket-facts">
          <div><dt>窓口</dt><dd><b>{COUNTER.desk}</b><span>{COUNTER.campus}の例</span></dd></div>
          <div>
            <dt>品目・サイズ</dt>
            <dd>
              <b>{r.title}（{r.durationLabel}）</b>
              <ul className="review-items">
                {r.lines.map((l) => (
                  <li key={l.item}><Garment art={l.art} /><span>{l.name}</span><b>{l.size ?? (l.skuId ? 'フリー' : '付属')}</b></li>
                ))}
              </ul>
            </dd>
          </div>
          <div className="ticket-total"><dt>合計</dt><dd><Yen value={r.quote.total} /><span>体験版のため、支払いはありません</span></dd></div>
          <div><dt>利用者（架空）</dt><dd>{r.renterName}</dd></div>
        </dl>
      </article>

      <div className="ticket-after">
        {!cancelled && (
          <section>
            <h2>返却について</h2>
            <p>
              {(r.duration === 'h3' && r.pickupTime < LATE_PICKUP) || r.duration === 'h5'
                ? `返却期限は、実際に受け取った時刻から${r.durationLabel}後です。当日の閉店までに返してください。上の時刻は、予定どおりに受け取った場合のものです。`
                : `${fullDate(r.returnDate)} ${clock(r.returnTime)}までに窓口へ返してください。`}
              洗わずにそのまま返せます。
            </p>
            <p>{EXTENSION.hourly}{EXTENSION.daily}{EXTENSION.undecided}</p>
          </section>
        )}
        <div className="plain-actions">
          <Link className="btn" to="/reservations"><span>予約の一覧を見る</span></Link>
          {cancelled ? (
            <button type="button" className="btn-line" onClick={again}>同じ内容で予約し直す</button>
          ) : canCancel(r, now) ? (
            <button type="button" className="btn-line btn-danger" onClick={() => { setFailed(false); dialog.current?.showModal() }}>
              デモ予約を取り消す
            </button>
          ) : (
            <p className="why">受取予定時刻を過ぎたため、この画面からは取り消せません。</p>
          )}
        </div>
        <p className="side-note">{r.priceAsOf ?? '予約時点の予定料金'}</p>
      </div>

      {!cancelled && <dialog ref={dialog} className="dialog" aria-labelledby="cancel-h">
        <h2 id="cancel-h">このデモ予約を取り消しますか？</h2>
        <p>{longDate(r.pickupDate)} {clock(r.pickupTime)}受取の{r.title}です。取り消すと、押さえていた在庫が元に戻ります。</p>
        {failed && <p className="error-text" role="alert">受取予定時刻を過ぎたため、取り消せませんでした。</p>}
        <div className="dialog-actions">
          <button type="button" className="btn-line" onClick={() => dialog.current?.close()} autoFocus>取り消さない</button>
          <button
            type="button"
            className="btn btn-ver"
            onClick={() => {
              if (!cancelReservation(r.id)) return setFailed(true)
              dialog.current?.close()
              window.scrollTo(0, 0)
              requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
            }}
          >
            <span>取り消す</span>
          </button>
        </div>
      </dialog>}
    </div>
  )
}
