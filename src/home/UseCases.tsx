import { useLayoutEffect, useRef, useState } from 'react'
import { SCHEDULE } from '../config/schedule'
import { ITEMS, USE_CASES, type DurationId, type UseCase } from '../config/catalog'
import online from '../art/online.webp'
import seminar from '../art/seminar.webp'
import full from '../art/full.webp'
import tie from '../art/tie.webp'
import { ItemNames, Phrases, Yen } from '../components/bits'
import { nextDateForProduct, type Draft } from '../domain/order'
import { planOf, productItems, quote, type Product } from '../domain/pricing'
import { checkTiming, checkDate, checkDuration, durationOf, earliestSlot, returnMoment, SLOTS } from '../domain/schedule'
import { addDays, clock, shortDate, yen, type Moment } from '../domain/time'

const photos: Record<string, string> = { online, seminar, 'head-to-toe': full, tie }

const productOfCase = (u: UseCase): Product =>
  u.planId ? { kind: 'plan', planId: u.planId } : { kind: 'single', items: u.items ?? [] }
const asDraft = (p: Product): Partial<Draft> =>
  p.kind === 'plan' ? { mode: 'plan', planId: p.planId } : { mode: 'single', items: p.items }

/** 下書きの中身がその用途と同じか。利用時間だけ変えても「選択中」のままにする */
const holds = (d: Draft, u: UseCase) => {
  const p = productOfCase(u)
  return p.kind === 'plan'
    ? d.mode === 'plan' && d.planId === p.planId
    : d.mode === 'single' && d.items.join() === p.items.join()
}

export function UseCases({ draft, set, go, now }: { draft: Draft; set: (p: Partial<Draft>) => void; go: (p?: Partial<Draft>) => void; now: Moment }) {
  /** 詳細を開いている用途。選択中かどうかは下書きから決める */
  const [open, setOpen] = useState(() => (USE_CASES.find((u) => holds(draft, u)) ?? USE_CASES[0]!).id)
  /** タップする前に選ばれていた利用時間。変えたときに戻せるようにする */
  const [before, setBefore] = useState<DurationId | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const tapped = useRef(false)
  const pick = (u: UseCase) => {
    tapped.current = true
    setOpen(u.id)
    setBefore(draft.duration !== u.duration ? draft.duration : null)
    set({ ...asDraft(productOfCase(u)), duration: u.duration })
  }
  // スマホでは上の詳細が閉じて行が画面の外へ飛ぶので、選んだ行を見える位置に戻す
  useLayoutEffect(() => {
    if (!tapped.current) return
    tapped.current = false
    const row = list.current?.querySelector('[data-on]')
    if (row && row.getBoundingClientRect().top < 40 && window.matchMedia('(max-width: 899px)').matches)
      row.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [open])
  return (
    <section className="uses" id="scenes" aria-labelledby="uses-h">
      <div className="uses-inner">
        <h2 id="uses-h" tabIndex={-1}>どんな予定ですか？</h2>
        <ul className="use-list" ref={list}>
          {USE_CASES.map((u) => {
            const on = u.id === open
            const time = draft.time ?? (draft.date ? earliestSlot(draft.date, u.duration, now) : null)
            const total = quote(productOfCase(u), u.duration, time)!.total
            return (
              <li key={u.id} data-on={on || undefined}>
                <button type="button" className="use-pick" aria-pressed={on && holds(draft, u)} onClick={() => pick(u)}>
                  <span className="use-words">{u.scene}<b>{u.need}</b></span>
                  <span className="use-price">{durationOf(u.duration).label} <Yen value={total} /></span>
                </button>
                {on && (
                  <div className="use-detail">
                    <Detail u={u} draft={draft} now={now} before={before} set={set} go={go} onUndo={() => setBefore(null)} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

function Detail({
  u, draft, now, before, set, go, onUndo,
}: {
  u: UseCase
  draft: Draft
  now: Moment
  before: DurationId | null
  set: (p: Partial<Draft>) => void
  go: (p?: Partial<Draft>) => void
  onUndo: () => void
}) {
  const product = productOfCase(u)
  // 反映後に利用時間を変えていれば、その時間で見せる
  const mine = holds(draft, u)
  const duration = mine && quote(product, draft.duration) ? draft.duration : u.duration
  const items = productItems(product)
  const date = draft.date
  const dateNg = date ? checkDate(date, now) : null
  const timeNg = date && draft.time !== null ? checkTiming(date, draft.time, duration, now) : null
  const spanNg = date && dateNg?.ok ? checkDuration(duration, date, null, now) : null
  const problem = dateNg && !dateNg.ok
    ? `${shortDate(date!)}は選べません。${dateNg.reason}`
    : spanNg && !spanNg.ok
      ? spanNg.reason
      : timeNg && !timeNg.ok
        ? `選択中の${clock(draft.time!)}受取では、${timeNg.reason}`
        : null
  const ok = !problem && date !== null
  const time = ok ? (draft.time ?? earliestSlot(date, duration, now)) : null
  const total = quote(product, duration, time)!.total
  const back = ok && time !== null ? returnMoment(date, time, duration) : null

  return (
    <>
      {photos[u.id] && <img key={u.id} className="use-art" src={photos[u.id]} loading="lazy" alt="" />}
      <div className="use-facts">
        <h3 tabIndex={-1}>{product.kind === 'plan' ? planOf(product.planId).name : `${ITEMS[product.items[0]!].singleName}（単品）`}</h3>
        <p className="use-items"><ItemNames items={items} /></p>
        <p className="use-total">{durationOf(duration).label}<Yen value={total} /></p>
        <p className="use-note"><Phrases>{u.note}</Phrases></p>
        <div role="status">
          {before && mine && before !== draft.duration && quote(product, before) && (
            <p className="use-change">
              利用時間を{durationOf(before).label}から{durationOf(duration).label}に変えました。
              <button type="button" className="link-btn" onClick={() => { set({ duration: before }); onUndo() }}>
                {durationOf(before).label}（{yen(quote(product, before, time)!.total)}）に戻す
              </button>
            </p>
          )}
          {problem ? (
            <div className="use-problem">
              <p>{problem}。</p>
              <Candidates product={product} duration={duration} draft={draft} now={now} set={set} />
            </div>
          ) : (
            back && (
              <p className="use-back">
                {shortDate(date!)} {clock(time!)}受取なら、返却は{back.date !== date && shortDate(back.date)}<b className="num">{clock(back.minutes)}</b>まで
              </p>
            )
          )}
        </div>
        {!problem && (
          <button type="button" className="btn" onClick={() => go({ ...asDraft(product), duration })}>
            <span>この内容で空きを見る</span>
          </button>
        )}
      </div>
    </>
  )
}

/** 選んだ日時と合わないときの変更候補。同じ日の別の時刻 → 同じ日の1day → 次に借りられる日 */
function Candidates({ product, duration, draft, now, set }: { product: Product; duration: DurationId; draft: Draft; now: Moment; set: (p: Partial<Draft>) => void }) {
  const date = draft.date!
  const base = asDraft(product)
  const out: { key: string; label: string; patch: Partial<Draft> }[] = []
  const price = (d: DurationId, time: number | null) => yen(quote(product, d, time)!.total)
  if (checkDate(date, now).ok) {
    // 過ぎた時刻なら次の枠、返却が間に合わないならいちばん近い早い枠
    const open = SLOTS.filter((t) => checkTiming(date, t, duration, now).ok)
    const slot = draft.time !== null ? (open.find((t) => t >= draft.time!) ?? open.at(-1)) : undefined
    if (slot !== undefined)
      out.push({ key: 'time', label: `受取を${clock(slot)}に変える（${durationOf(duration).label} ${price(duration, slot)}）`, patch: { ...base, duration, time: slot } })
    if (duration !== 'd1' && quote(product, 'd1') && checkDuration('d1', date, null, now).ok) {
      const keep = draft.time !== null && checkTiming(date, draft.time, 'd1', now).ok
      out.push({ key: 'day', label: `1dayに変える（${clock(SCHEDULE.dayReturnMinutes)}まで ${price('d1', keep ? draft.time : earliestSlot(date, 'd1', now))}）`, patch: { ...base, duration: 'd1', time: keep ? draft.time : null } })
    }
  }
  const next = nextDateForProduct(product, duration, now, date > now.date ? addDays(date, 1) : now.date)
  if (next && next.date !== date)
    out.push({ key: 'date', label: `受取日を${shortDate(next.date)}に変える（${durationOf(duration).label} ${price(duration, next.time)}）`, patch: { ...base, duration, date: next.date, time: null } })
  return (
    <ul className="use-cands">
      {out.map((c) => (
        <li key={c.key}><button
            type="button"
            className="btn-line"
            onClick={(e) => {
              const head = e.currentTarget.closest('.use-facts')?.querySelector<HTMLElement>('h3')
              set(c.patch)
              head?.focus({ preventScroll: true })
            }}
          >{c.label}</button></li>
      ))}
    </ul>
  )
}
