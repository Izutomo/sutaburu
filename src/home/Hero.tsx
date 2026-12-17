import { BRAND } from '../config/brand'
import { PLANS } from '../config/catalog'
import heroArt from '../art/hero.svg?raw'
import { Phrases, Tight, Yen } from '../components/bits'
import { SCHEDULE } from '../config/schedule'
import { productGist, productOf, type Draft } from '../domain/order'
import { checkProduct, quote, type Product } from '../domain/pricing'
import { checkDate, checkDuration, checkTiming, closedReason, durationOf, earliestSlot, returnMoment } from '../domain/schedule'
import { clock, shortDate, type Moment } from '../domain/time'
import { DateField } from '../reserve/DateField'
import { DurationField } from '../reserve/fields'

const Headline = () => (
  <>
    {BRAND.headline.map((l) => (
      <span key={l} className="hero-line"><Tight>{l}</Tight></span>
    ))}
  </>
)

export function Hero({ draft, set, go, now }: { draft: Draft; set: (p: Partial<Draft>) => void; go: () => void; now: Moment }) {
  return (
    <section className="hero" aria-labelledby="hero-h">
      <div className="hero-stage">
        <h1 id="hero-h" className="hero-title" tabIndex={-1}><Headline /></h1>
        <div
          className="hero-art"
          role="img"
          aria-label="同じ学生の一日。左半分は午前の私服、右半分は午後のスーツ姿"
          dangerouslySetInnerHTML={{ __html: heroArt }}
        />
        {/* 見出しが境界を越えた部分だけを白で重ねる（読み上げの対象外） */}
        <div className="hero-cut" aria-hidden="true">
          <div className="hero-cut-inner"><p className="hero-title"><Headline /></p></div>
        </div>
      </div>
      <div className="hero-search">
        <p className="hero-lead"><Phrases>{BRAND.lead}</Phrases></p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            go()
          }}
        >
          <div className="hero-field">
            <h2>受取日</h2>
            <DateField value={draft.date} now={now} quick={3} onChange={(date) => set({ date })} />
          </div>
          <div className="hero-field">
            <h2>利用時間</h2>
            <DurationField compact value={draft.duration} date={draft.date} now={now} onChange={(duration) => set({ duration })} />
          </div>
          <Answer draft={draft} now={now} set={set} />
          <button type="button" className="btn hero-cta" onClick={go}><span>空き状況を確認する</span></button>
        </form>
      </div>
    </section>
  )
}

/**
 * 選んだ条件で「何時に受け取り、何時までに返し、いくらか」。
 * 時刻が未定ならいちばん早い枠、借りるものが未定なら通年で借りられる最安のセットで答える。
 */
function answerOf(draft: Draft, now: Moment) {
  const { date, duration } = draft
  if (!date || !checkDate(date, now).ok || !checkDuration(duration, date, null, now).ok) return null
  const kept = draft.time === null ? null : checkTiming(date, draft.time, duration, now)
  const time = kept?.ok ? draft.time! : earliestSlot(date, duration, now)!
  const own = productOf(draft)
  const fit = own && checkProduct(own, duration, date)
  const cheapest = PLANS.filter((p) => !p.months && p.prices[duration] !== null).reduce((a, b) =>
    b.prices[duration]! < a.prices[duration]! ? b : a,
  )
  const shown: Product = own ?? { kind: 'plan', planId: cheapest.id }
  return {
    time,
    back: returnMoment(date, time, duration),
    kept: kept?.ok ?? false,
    /** 選んでいた受取時刻が、今の条件では使えないときの理由 */
    lost: kept && !kept.ok ? `選択中の${clock(draft.time!)}受取は使えません。${kept.reason}。` : null,
    gist: productGist(shown),
    total: quote(shown, duration)?.total ?? null,
    /** 選んだ商品が、この日時では借りられないときの理由 */
    problem: fit && !fit.ok ? fit.reason : null,
  }
}

const dayName = (date: string, now: Moment) => (date === now.date ? '今日' : shortDate(date))

function Answer({ draft, now, set }: { draft: Draft; now: Moment; set: (p: Partial<Draft>) => void }) {
  const { date } = draft
  if (!date) return null
  const a = answerOf(draft, now)
  if (!a) {
    const c = checkDate(date, now)
    return (
      <p className="answer-ng" role="status">
        {c.ok ? '利用時間か受取日を選び直してください。' : `${shortDate(date)}は選べません。${c.reason}。受取日を選び直してください。`}
      </p>
    )
  }
  const today = checkDate(now.date, now)
  // 今日もまだ借りられるのに、選んだ利用時間だけ受付が終わっているとき
  const span = durationOf(draft.duration)
  const overToday = draft.autoDate && today.ok && date !== now.date && !checkDuration(span.id, now.date, null, now).ok
  const day = overToday && checkDuration('d1', now.date, null, now).ok
  return (
    <div className="answer" role="status">
      {!today.ok && date !== now.date && (
        <p className="answer-next">
          {closedReason(now.date) ? '今日は休業日です。' : `${today.reason}。`}{shortDate(date)}の受取で案内しています。
        </p>
      )}
      {overToday && (
        <p className="answer-next">
          今日の{span.label}の受付は終わりました。
          {day && (
            <button type="button" className="link-btn" onClick={() => set({ date: now.date, duration: 'd1' })}>
              今日の1day（{clock(SCHEDULE.dayReturnMinutes)}まで）で見る
            </button>
          )}
        </p>
      )}
      {a.lost && <p className="answer-next">{a.lost}</p>}
      <p className="answer-when">
        {dayName(date, now)}の{a.kept ? '' : 'いちばん早い枠、'}<b className="num">{clock(a.time)}</b>に受け取ると
      </p>
      <dl>
        <div className="is-back">
          <dt>{a.back.date === date ? '返却は' : `返却は${shortDate(a.back.date)}`}</dt>
          <dd><span className="num">{clock(a.back.minutes)}</span><small>まで</small></dd>
        </div>
        <div>
          <dt>{a.gist}なら</dt>
          {a.problem || a.total === null ? <dd className="answer-problem">{a.problem ?? '設定がありません'}</dd> : <dd><Yen value={a.total} /></dd>}
        </div>
      </dl>
    </div>
  )
}

/** スマホの固定ボタンの横に、同じ答えを短く出す */
export function BarAnswer({ draft, now }: { draft: Draft; now: Moment }) {
  const a = answerOf(draft, now)
  if (!a) return <p className="bar-pick">日時は次の画面で<br />選び直せます</p>
  return (
    <p className="bar-pick">
      <span>返却は{dayName(a.back.date, now)}<span className="num is-back">{clock(a.back.minutes)}</span>まで</span>
      <span>{a.gist}{a.problem || a.total === null ? <span className="bar-ng">選び直しが必要</span> : <Yen value={a.total} />}</span>
    </p>
  )
}
