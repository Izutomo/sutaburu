import { ITEMS, LATE_PICKUP, PLANS, SINGLE_PRICES, type DurationId, type ItemId, type Plan, type PlanId, type SingleId } from '../config/catalog'
import { durationOf, type Check } from './schedule'
import { monthOf } from './time'

export const planOf = (id: PlanId): Plan => PLANS.find((p) => p.id === id)!

/** 何を借りるか。セットと単品は同時に選べない */
export type Product = { kind: 'plan'; planId: PlanId } | { kind: 'single'; items: SingleId[] }

/** 在庫を使う品目（消耗品を除く） */
export const stockItems = (items: readonly ItemId[]) => items.filter((i): i is SingleId => !ITEMS[i].consumable)
export const productItems = (p: Product): readonly ItemId[] => (p.kind === 'plan' ? planOf(p.planId).items : p.items)

/** 期間限定のプランが、その受取月に選べるか */
export function checkSeason(plan: Plan, date: string): Check {
  if (!plan.months) return { ok: true }
  const m = monthOf(date)
  if (m >= plan.months.from && m <= plan.months.to) return { ok: true }
  return { ok: false, reason: `受取日が${plan.months.from}月〜${plan.months.to}月のときだけ選べます` }
}

export function checkProduct(product: Product, duration: DurationId, date: string | null): Check {
  if (product.kind === 'plan') {
    const plan = planOf(product.planId)
    if (date) {
      const season = checkSeason(plan, date)
      if (!season.ok) return season
    }
    if (plan.prices[duration] === null)
      return { ok: false, reason: `${plan.name}に${durationOf(duration).label}の設定はありません` }
    return { ok: true }
  }
  if (product.items.length === 0) return { ok: false, reason: '借りる品目を1つ以上選んでください' }
  if (product.items.some((i) => SINGLE_PRICES[i][duration] === null))
    return { ok: false, reason: `単品に${durationOf(duration).label}の設定はありません` }
  return { ok: true }
}

// 14時以降の当日返却は3時間料金。3時間の設定がない商品や翌日返却は通常どおり。
export function billingDuration(product: Product, duration: DurationId, time: number | null): DurationId {
  if (duration !== 'd1' || time === null || time < LATE_PICKUP) return duration
  return checkProduct(product, 'h3', null).ok ? 'h3' : duration
}

export function rentalLabel(product: Product, duration: DurationId, time: number | null): string {
  const rate = billingDuration(product, duration, time)
  return rate === 'h3' && time !== null && time >= LATE_PICKUP ? '3時間料金' : durationOf(duration).label
}

export interface Quote {
  lines: { label: string; amount: number }[]
  total: number
}

/** 料金の内訳。提供のない組み合わせは null（0円にしない） */
export function quote(product: Product, duration: DurationId, time: number | null = null): Quote | null {
  const rate = billingDuration(product, duration, time)
  if (product.kind === 'plan') {
    const plan = planOf(product.planId)
    const amount = plan.prices[rate]
    return amount === null ? null : { lines: [{ label: plan.name, amount }], total: amount }
  }
  if (product.items.length === 0) return null
  const lines: Quote['lines'] = []
  for (const id of product.items) {
    const amount = SINGLE_PRICES[id][rate]
    if (amount === null) return null
    lines.push({ label: ITEMS[id].singleName, amount })
  }
  return { lines, total: lines.reduce((s, l) => s + l.amount, 0) }
}

export interface Saving {
  plan: Plan
  planTotal: number
  saved: number
  /** 単品の選択に対して、プランで増える品目 */
  extra: ItemId[]
}

/** 単品の合計より安く、選んだ品目をすべて含むセット。差額が最も大きいものを返す */
export function betterPlan(items: readonly SingleId[], duration: DurationId, date: string | null, time: number | null = null): Saving | null {
  const now = quote({ kind: 'single', items: [...items] }, duration, time)
  if (!now) return null
  let best: Saving | null = null
  for (const plan of PLANS) {
    const price = quote({ kind: 'plan', planId: plan.id }, duration, time)?.total
    if (price === undefined || price >= now.total) continue
    if (date && !checkSeason(plan, date).ok) continue
    // 受取日が未定のうちは、期間限定のプランを勧めない
    if (!date && plan.months) continue
    if (!items.every((i) => plan.items.includes(i))) continue
    const saved = now.total - price
    if (!best || saved > best.saved)
      best = { plan, planTotal: price, saved, extra: plan.items.filter((i) => !items.includes(i as SingleId)) }
  }
  return best
}

/** 通年で借りられるセットの最安値（期間限定プランは含めない） */
export const cheapestYearRound = () => {
  const all = PLANS.filter((p) => !p.months).flatMap((plan) =>
    (Object.entries(plan.prices) as [DurationId, number | null][])
      .filter((e): e is [DurationId, number] => e[1] !== null)
      .map(([duration, price]) => ({ plan, duration, price })),
  )
  return all.reduce((a, b) => (b.price < a.price ? b : a))
}
