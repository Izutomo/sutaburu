import { useId, useRef, type KeyboardEvent } from 'react'
import { DURATIONS, ITEMS, PLANS, SINGLE_IDS, type DurationId, type ItemId, type Plan, type SingleId } from '../config/catalog'
import { SCHEDULE } from '../config/schedule'
import { Garment, GarmentRow, ItemNames, Yen } from '../components/bits'
import { keepTime, nextDateForProduct } from '../domain/order'
import { betterPlan, checkProduct, checkSeason, quote, stockItems } from '../domain/pricing'
import { checkDate, checkDuration, durationOf, returnMoment } from '../domain/schedule'
import { remainingOfItem } from '../domain/stock'
import { clock, shortDate, yen } from '../domain/time'
import type { Order } from './useOrder'

/** 品目ごとの残数のうち、いちばん少ないもので空きを表す（サイズを聞く前の目安） */
function Stock({ items, order }: { items: readonly ItemId[]; order: Order }) {
  const { draft, holds, now } = order
  if (!draft.date || !checkDate(draft.date, now).ok) return null
  const back = returnMoment(draft.date, draft.time ?? SCHEDULE.openMinutes, draft.duration).date
  const left = Math.min(...stockItems(items).map((i) => remainingOfItem(i, draft.date!, back, holds)))
  if (left <= 0) return <span className="tag tag-off">空きなし</span>
  if (left <= 2) return <span className="tag tag-few">残りわずか</span>
  return <span className="tag">空きあり</span>
}

export function ProductField({ order, onNotice }: { order: Order; onNotice: (text: string) => void }) {
  const { draft, patch } = order
  const id = useId()
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const modes = [
    { id: 'plan' as const, label: 'セットで借りる' },
    { id: 'single' as const, label: '単品で借りる' },
  ]
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const next = (i + 1) % 2
    patch({ mode: modes[next]!.id })
    tabs.current[next]?.focus()
  }
  return (
    <>
      <div className="tabs" role="tablist" aria-label="借り方の種類">
        {modes.map((m, i) => (
          <button
            key={m.id}
            ref={(el) => { tabs.current[i] = el }}
            type="button"
            role="tab"
            id={`${id}-${m.id}`}
            aria-selected={draft.mode === m.id}
            aria-controls={`${id}-panel`}
            tabIndex={draft.mode === m.id ? 0 : -1}
            className="tab"
            onClick={() => patch({ mode: m.id })}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${draft.mode}`}>
        {draft.mode === 'plan' ? <Plans order={order} onNotice={onNotice} /> : <Singles order={order} onNotice={onNotice} />}
      </div>
    </>
  )
}

function Plans({ order, onNotice }: { order: Order; onNotice: (text: string) => void }) {
  const { draft, patch } = order
  const group = useId()
  return (
    <ul className="plans">
      {PLANS.map((plan) => {
        const product = { kind: 'plan' as const, planId: plan.id }
        const check = checkProduct(product, draft.duration, draft.date)
        const price = quote(product, draft.duration, order.priceTime)?.total ?? null
        const checked = draft.planId === plan.id
        return (
          <li key={plan.id} className="plan-item">
            <label className="pick plan" data-off={!check.ok || undefined}>
              <input
                type="radio"
                className="vh"
                id={`plan-${plan.id}`}
                name={group}
                value={plan.id}
                checked={checked}
                disabled={!check.ok}
                onChange={() => patch({ planId: plan.id })}
              />
              <span className="plan-main">
                <span className="plan-name">
                  {plan.name}
                  <span className="plan-gist">{plan.months ? plan.months.label : plan.gist}</span>
                </span>
                <GarmentRow items={plan.items} />
                <span className="plan-items"><ItemNames items={plan.items} /></span>
              </span>
              <span className="plan-side">
                {price === null ? <span className="plan-none">設定なし</span> : <Yen value={price} />}
                {check.ok && <Stock items={plan.items} order={order} />}
              </span>
            </label>
            {/* 選択中のプランの理由は、見出しのすぐ下に出す */}
            {!check.ok && !checked && <PlanWhy plan={plan} reason={check.reason} order={order} onNotice={onNotice} />}
          </li>
        )
      })}
    </ul>
  )
}

/** 利用時間や日付を変えた結果を一文にする。選んでいた受取時刻が使えなくなったら、それも伝える */
const changed = (what: string, lost: number | null) =>
  `${what}に変えました。${lost === null ? '' : `選んでいた${clock(lost)}受取は使えなくなったので、受取時刻を選び直してください。`}`

const focusPlan = (id: string) => requestAnimationFrame(() => document.getElementById(`plan-${id}`)?.focus({ preventScroll: true }))

/** 選べない理由と、そのプランを選ぶための変更候補 */
export function PlanWhy({ plan, reason, order, onNotice }: { plan: Plan; reason: string; order: Order; onNotice: (t: string) => void }) {
  const { draft, patch, now } = order
  const product = { kind: 'plan' as const, planId: plan.id }
  const seasonNg = draft.date !== null && !checkSeason(plan, draft.date).ok
  // いまの利用時間に近いものから順に勧める
  const at = DURATIONS.findIndex((d) => d.id === draft.duration)
  const offered = DURATIONS.map((d, i) => ({ id: d.id, gap: Math.abs(i - at) }))
    .filter((d) => plan.prices[d.id] !== null)
    .sort((a, b) => a.gap - b.gap)
    .map((d) => d.id)
  const fits = (time: number | null) =>
    offered.find((d) => !draft.date || !checkDate(draft.date, now).ok || checkDuration(d, draft.date, time, now).ok)
  const target: DurationId | undefined = seasonNg ? offered[0] : (fits(draft.time) ?? fits(null))
  if (!target) return <p className="why plan-why">{reason}。</p>

  const next = seasonNg && draft.date ? nextDateForProduct(product, target, now, draft.date) : null
  const label = durationOf(target).label
  const price = yen(quote(product, target, seasonNg ? draft.time : order.priceTime)!.total)
  const swap = target !== draft.duration
  const apply = (date: string | null, what: string) => {
    const kept = keepTime(draft.time, date, target, now)
    patch({ planId: plan.id, date, duration: target, time: kept.time })
    onNotice(changed(what, kept.lost))
    focusPlan(plan.id)
  }
  return (
    <p className="why plan-why">
      {reason}。
      {seasonNg
        ? next && (
            <button
              type="button"
              className="link-btn"
              onClick={() => apply(next.date, `受取日を${shortDate(next.date)}${swap ? `、利用時間を${label}` : ''}`)}
            >
              受取日を{shortDate(next.date)}{swap && `、利用時間を${label}（${price}）`}に変える
            </button>
          )
        : (
            <button type="button" className="link-btn" onClick={() => apply(draft.date, `利用時間を${label}`)}>
              {label}（{price}）に変える
            </button>
          )}
    </p>
  )
}

function Singles({ order, onNotice }: { order: Order; onNotice: (text: string) => void }) {
  const { draft, patch, now, holds } = order
  const none = draft.duration === 'n1'
  const found = betterPlan(draft.items, draft.duration, draft.date, order.priceTime)
  // 増える品目が在庫切れなら、予約できなくなるセットは勧めない
  const free = (i: SingleId) =>
    !draft.date || remainingOfItem(i, draft.date, returnMoment(draft.date, draft.time ?? SCHEDULE.openMinutes, draft.duration).date, holds) > 0
  const better = found && stockItems(found.extra).every(free) ? found : null
  const dayOk = draft.date ? checkDuration('d1', draft.date, null, now).ok : true
  return (
    <>
      {none && (
        <p className="why">
          単品に1泊2日の設定はありません。
          {dayOk && (
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                const kept = keepTime(draft.time, draft.date, 'd1', now)
                patch({ duration: 'd1', time: kept.time })
                onNotice(changed('利用時間を1day', kept.lost))
              }}
            >
              1dayに変える
            </button>
          )}
        </p>
      )}
      <ul className="singles">
        {SINGLE_IDS.map((i) => {
          const price = quote({ kind: 'single', items: [i] }, draft.duration, order.priceTime)?.total ?? null
          const checked = draft.items.includes(i)
          return (
            <li key={i}>
              <label className="pick single" data-off={price === null || undefined}>
                <input
                  type="checkbox"
                  className="vh"
                  checked={checked}
                  disabled={price === null}
                  onChange={() =>
                    patch((d) => ({
                      ...d,
                      items: d.items.includes(i) ? d.items.filter((x) => x !== i) : SINGLE_IDS.filter((x) => x === i || d.items.includes(x)),
                    }))
                  }
                />
                <Garment art={ITEMS[i].art} />
                <span className="single-name">{ITEMS[i].singleName}</span>
                <span className="single-side">
                  {price === null ? <span className="plan-none">設定なし</span> : <Yen value={price} />}
                  {price !== null && <Stock items={[i]} order={order} />}
                </span>
                <span className="check" aria-hidden="true" />
              </label>
            </li>
          )
        })}
      </ul>
      <div aria-live="polite">
        {better && (
          <div className="better">
            <p>
              <b>{better.plan.name}なら<em>{yen(better.saved)}</em>お得</b>
              <span>
                {better.extra.length > 0
                  ? `選んだ品目に${better.extra.map((i) => ITEMS[i].name).join('・')}も付いて、${yen(better.planTotal)}です。`
                  : `同じ品目で${yen(better.planTotal)}です。`}
              </span>
            </p>
            <button
              type="button"
              className="btn-line"
              onClick={() => {
                patch({ mode: 'plan', planId: better.plan.id })
                onNotice(`${better.plan.name}に切り替えました。単品の選択も残してあります。`)
                focusPlan(better.plan.id)
              }}
            >
              {better.plan.name}に切り替える
            </button>
          </div>
        )}
      </div>
    </>
  )
}
