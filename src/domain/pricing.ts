import { ITEMS, PLANS, SINGLE_PRICES, type DurationId, type ItemId, type Plan, type PlanId, type SingleId } from '../config/catalog'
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

export interface Quote {
  lines: { label: string; amount: number }[]
  total: number
}

/** 料金の内訳。提供のない組み合わせは null（0円にしない） */
export function quote(product: Product, duration: DurationId): Quote | null {
  if (product.kind === 'plan') {
    const plan = planOf(product.planId)
    const amount = plan.prices[duration]
    return amount === null ? null : { lines: [{ label: plan.name, amount }], total: amount }
  }
  if (product.items.length === 0) return null
  const lines: Quote['lines'] = []
  for (const id of product.items) {
    const amount = SINGLE_PRICES[id][duration]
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
export function betterPlan(items: readonly SingleId[], duration: DurationId, date: string | null): Saving | null {
  const now = quote({ kind: 'single', items: [...items] }, duration)
  if (!now) return null
  let best: Saving | null = null
  for (const plan of PLANS) {
    const price = plan.prices[duration]
    if (price === null || price >= now.total) continue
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
