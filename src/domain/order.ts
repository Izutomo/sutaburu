/** 予約の下書きから、必要なサイズ・不足・代わりの案・確定までを組み立てる（画面に依存しない） */
import { ITEMS, PLANS, type DurationId, type ItemId, type PlanId, type SingleId } from '../config/catalog'
import { STOCK_GROUPS, type Cut, type StockGroup } from '../config/inventory'
import { SCHEDULE } from '../config/schedule'
import { DEMO_RENTERS, PRICE_AS_OF } from '../config/brand'
import { checkProduct, planOf, productItems, quote, rentalLabel, stockItems, type Product, type Quote } from './pricing'
import { checkDate, checkDuration, checkSlot, checkTiming, earliestSlot, returnMoment } from './schedule'
import { remaining, skuName, skuOf, SKUS, type Hold, type Sku } from './stock'
import { addDays, isBefore, shortDate, type Moment } from './time'

export interface Draft {
  /** 同じ下書きから二重に予約を作らないための鍵 */
  key: string
  date: string | null
  /** 受取日を自動で入れたまま、利用者がまだ選んでいない */
  autoDate: boolean
  time: number | null
  duration: DurationId
  mode: 'plan' | 'single'
  planId: PlanId | null
  items: SingleId[]
  cut: Cut | null
  /** サイズの選択。型を切り替えても前の選択が残るよう、型ごとに分けて持つ */
  sizes: Record<string, string>
  renterId: string
}

export const productOf = (d: Draft): Product | null =>
  d.mode === 'plan'
    ? d.planId && { kind: 'plan', planId: d.planId }
    : d.items.length > 0
      ? { kind: 'single', items: d.items }
      : null

export const productTitle = (p: Product) => (p.kind === 'plan' ? planOf(p.planId).name : '単品')

/** 短い呼び名。「上だけ」「ネクタイ」「単品3点」 */
export const productGist = (p: Product) =>
  p.kind === 'plan'
    ? planOf(p.planId).gist
    : p.items.length === 1
      ? ITEMS[p.items[0]!].singleName
      : `単品${p.items.length}点`

/* ---------- サイズ ---------- */

const CUT_ITEMS: readonly SingleId[] = ['shirt', 'jacket', 'vest']
const groupsOfItem = (item: SingleId) => STOCK_GROUPS.filter((g) => g.item === item)

/** メンズ型／レディース型を尋ねる必要があるか */
export const needsCut = (items: readonly SingleId[]) => items.some((i) => CUT_ITEMS.includes(i))

/**
 * その品目で選べる在庫グループ。
 * メンズ型はパンツと革靴、レディース型はパンツ／スカートと革靴／パンプスから選べる（同額）。
 * 型を尋ねない組み合わせ（靴だけ等）では、全部を並べる。
 */
export function groupsFor(item: SingleId, items: readonly SingleId[], cut: Cut | null): readonly StockGroup[] {
  const groups = groupsOfItem(item)
  if (groups.every((g) => g.cut === null)) return groups
  if (!needsCut(items)) return groups
  if (cut === null) return []
  if (CUT_ITEMS.includes(item)) return groups.filter((g) => g.cut === cut)
  return cut === 'mens' ? groups.filter((g) => g.cut === 'mens') : [...groups].reverse()
}

const sizeKey = (item: SingleId, items: readonly SingleId[], cut: Cut | null) =>
  `${item}:${needsCut(items) ? (cut ?? '-') : 'any'}`

export function chosenSku(d: Draft, item: SingleId, items: readonly SingleId[]): Sku | null {
  const groups = groupsFor(item, items, d.cut)
  const only = groups.length === 1 && groups[0]!.cut === null ? groups[0]! : null
  if (only) return SKUS.find((s) => s.group.id === only.id) ?? null
  const sku = skuOf(d.sizes[sizeKey(item, items, d.cut)] ?? '')
  return sku && groups.some((g) => g.id === sku.group.id) ? sku : null
}

export const withSize = (d: Draft, item: SingleId, items: readonly SingleId[], skuId: string): Draft => ({
  ...d,
  sizes: { ...d.sizes, [sizeKey(item, items, d.cut)]: skuId },
})

/* ---------- 検証 ---------- */

export type StepField = 'date' | 'duration' | 'time' | 'product' | 'cut' | `size-${SingleId}` | 'stock'
export interface Issue {
  field: StepField
  message: string
  /** まだ選んでいないだけの項目。押される前から赤く出さないために区別する */
  missing?: boolean
}

/** ① 日時と商品の不備 */
export function timingIssues(d: Draft, now: Moment): Issue[] {
  const out: Issue[] = []
  const date = d.date
  const dateCheck = date === null ? null : checkDate(date, now)
  if (date === null) out.push({ field: 'date', message: '受取日を選んでください', missing: true })
  else if (dateCheck && !dateCheck.ok) out.push({ field: 'date', message: `${shortDate(date)}は選べません。${dateCheck.reason}` })

  if (date !== null && dateCheck?.ok) {
    const span = checkDuration(d.duration, date, null, now)
    if (!span.ok) out.push({ field: 'duration', message: span.reason })
    if (d.time === null) out.push({ field: 'time', message: '受取予定時刻を選んでください', missing: true })
    else if (span.ok) {
      const slot = checkSlot(date, d.time, d.duration, now)
      if (!slot.ok) out.push({ field: 'time', message: `選んだ受取時刻は使えません。${slot.reason}` })
    }
  } else if (d.time === null) out.push({ field: 'time', message: '受取予定時刻を選んでください', missing: true })

  const product = productOf(d)
  if (!product)
    out.push({
      field: 'product',
      message: d.mode === 'plan' ? 'セットを選んでください' : '借りる品目を1つ以上選んでください',
      missing: true,
    })
  else {
    const p = checkProduct(product, d.duration, date)
    if (!p.ok) out.push({ field: 'product', message: p.reason })
  }
  return out
}

export interface SizeLine {
  item: SingleId
  sku: Sku | null
  left: number
}

/** 選んだ品目ごとの、サイズと残数 */
export function sizeLines(d: Draft, holds: readonly Hold[]): SizeLine[] {
  const product = productOf(d)
  if (!product || d.date === null) return []
  const items = stockItems(productItems(product))
  const back = returnMoment(d.date, d.time ?? SCHEDULE.openMinutes, d.duration).date
  return items.map((item) => {
    const sku = chosenSku(d, item, items)
    return { item, sku, left: sku ? remaining(sku.id, d.date!, back, holds) : 0 }
  })
}

export const shortageMessage = (sku: Sku) => `${skuName(sku)}が空いていません`
export const shortages = (lines: readonly SizeLine[]) =>
  lines.filter((l): l is SizeLine & { sku: Sku } => l.sku !== null && l.left <= 0)

/** ② サイズと空きの不備 */
export function sizeIssues(d: Draft, holds: readonly Hold[]): Issue[] {
  const product = productOf(d)
  if (!product) return []
  const items = stockItems(productItems(product))
  if (needsCut(items) && d.cut === null) return [{ field: 'cut', message: '服の型を選んでください', missing: true }]
  const lines = sizeLines(d, holds)
  const missing = lines
    .filter((l) => !l.sku)
    .map((l): Issue => ({ field: `size-${l.item}`, message: `${ITEMS[l.item].singleName}のサイズを選んでください`, missing: true }))
  if (missing.length) return missing
  return shortages(lines).map((l) => ({ field: 'stock', message: shortageMessage(l.sku) }))
}

/** 日付や利用時間を変えても、選んでいた受取時刻がそのまま使えるか。使えなければ時刻を外す */
export function keepTime(
  time: number | null,
  date: string | null,
  duration: DurationId,
  now: Moment,
): { time: number | null; lost: number | null } {
  if (time === null || date === null || checkTiming(date, time, duration, now).ok) return { time, lost: null }
  return { time: null, lost: time }
}

/** その内容と利用時間で受け付けられる、from 以降で最初の日。期間限定プランの案内に使う */
export function nextDateForProduct(
  product: Product,
  duration: DurationId,
  now: Moment,
  from: string,
): { date: string; time: number } | null {
  for (let i = 0; i <= SCHEDULE.searchDays; i++) {
    const date = addDays(from, i)
    if (!checkProduct(product, duration, date).ok) continue
    const time = earliestSlot(date, duration, now)
    if (time !== null) return { date, time }
  }
  return null
}

/* ---------- 不足時の代わりの案 ---------- */

export type Alternative =
  | { kind: 'date'; date: string; time: number; total: number }
  | { kind: 'product'; product: Product; duration: DurationId; without: ItemId[]; total: number; diff: number }

/** 同じサイズ・同じ内容で揃う、次の受取日 */
export function nextDateWithStock(d: Draft, now: Moment, holds: readonly Hold[]): { date: string; time: number } | null {
  const product = productOf(d)
  if (!product || !d.date) return null
  for (let i = 1; i <= SCHEDULE.searchDays; i++) {
    const date = addDays(d.date, i)
    if (!checkDate(date, now).ok || !checkProduct(product, d.duration, date).ok) continue
    const time =
      d.time !== null && checkTiming(date, d.time, d.duration, now).ok ? d.time : earliestSlot(date, d.duration, now)
    if (time === null) continue
    const lines = sizeLines({ ...d, date, time }, holds)
    if (lines.every((l) => l.sku && l.left > 0)) return { date, time }
  }
  return null
}

export function alternatives(d: Draft, now: Moment, holds: readonly Hold[]): Alternative[] {
  const product = productOf(d)
  const current = product && quote(product, d.duration, d.time)
  if (!product || !current || !d.date) return []
  const lines = sizeLines(d, holds)
  const short = shortages(lines).map((l) => l.item)
  if (!short.length) return []
  const out: Alternative[] = []

  const next = nextDateWithStock(d, now, holds)
  if (next) out.push({ kind: 'date', ...next, total: current.total })

  const items = productItems(product)
  const rest = stockItems(items).filter((i) => !short.includes(i))
  const add = (p: Product, duration: DurationId) => {
    const q = quote(p, duration, d.time)
    if (!q) return
    const kept = productItems(p)
    out.push({
      kind: 'product',
      product: p,
      duration,
      without: items.filter((i) => !kept.includes(i)),
      total: q.total,
      diff: q.total - current.total,
    })
  }

  // 不足した品目を含まない、いちばん品目の多いセット。
  // 同じ利用時間になければ（1泊2日など）、1dayに変えた場合を案内する
  const smallerAt = (duration: DurationId) =>
    PLANS.filter(
      (p) =>
        (product.kind !== 'plan' || p.id !== product.planId) &&
        checkProduct({ kind: 'plan', planId: p.id }, duration, d.date).ok &&
        p.items.every((i) => items.includes(i)) &&
        !p.items.some((i) => short.includes(i as SingleId)),
    ).sort((a, b) => b.items.length - a.items.length)[0]
  const dayOk = d.time !== null && checkTiming(d.date, d.time, 'd1', now).ok
  const same = smallerAt(d.duration)
  const day = !same && dayOk ? smallerAt('d1') : undefined
  if (same) add({ kind: 'plan', planId: same.id }, d.duration)
  else if (day) add({ kind: 'plan', planId: day.id }, 'd1')

  // 単品で選んでいる場合と、外して成り立つセットがない場合は、残りを単品で
  if (rest.length && (product.kind === 'single' || (!same && !day))) {
    const single: Product = { kind: 'single', items: rest }
    if (checkProduct(single, d.duration, d.date).ok) add(single, d.duration)
    else if (dayOk) add(single, 'd1')
  }
  // 品目が減るのに高くなる案は、ほかに案があるときは出さない
  const fair = out.filter((a) => a.kind === 'date' || a.diff <= 0)
  return fair.length ? fair : out
}

/* ---------- 予約 ---------- */

export interface ReservedLine {
  item: ItemId
  name: string
  /** 消耗品やフリーサイズは null */
  size: string | null
  art: string
  skuId: string | null
}

export interface Reservation {
  id: string
  number: string
  draftKey: string
  createdAt: number
  status: 'active' | 'cancelled'
  cancelledAt?: number
  pickupDate: string
  pickupTime: number
  returnDate: string
  returnTime: number
  duration: DurationId
  durationLabel: string
  title: string
  /** 同じ内容で選び直すための控え */
  draft: Draft
  lines: ReservedLine[]
  skuIds: string[]
  quote: Quote
  /** 改定前に発行した予約票では未保存 */
  priceAsOf?: string
  renterName: string
}

/** 確認画面・予約票に出す品目の一覧 */
export function reservedLines(d: Draft): ReservedLine[] {
  const product = productOf(d)
  if (!product) return []
  const all = productItems(product)
  const items = stockItems(all)
  return all.map((id) => {
    const meta = ITEMS[id]
    if (meta.consumable) return { item: id, name: meta.name, size: null, art: meta.art, skuId: null }
    const sku = chosenSku(d, id as SingleId, items)
    return {
      item: id,
      name: sku?.group.name ?? meta.name,
      size: sku && sku.group.cut !== null ? sku.size : null,
      art: sku?.group.art ?? meta.art,
      skuId: sku?.id ?? null,
    }
  })
}

export type PlaceResult =
  | { ok: true; reservation: Reservation; duplicate: boolean }
  | { ok: false; step: 1 | 2; issues: Issue[] }

const CODE = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
function newNumber(date: string, taken: readonly Reservation[], random: () => number): string {
  for (;;) {
    let tail = ''
    for (let i = 0; i < 4; i++) tail += CODE[Math.floor(random() * CODE.length)]
    const n = `DEMO-${date.slice(5, 7)}${date.slice(8, 10)}-${tail}`
    if (!taken.some((r) => r.number === n)) return n
  }
}

/**
 * 予約を確定する直前の最終判定。existing には必ず「今」保存されている予約を渡す。
 * 同じ下書きからは一度しか作らない。
 */
export function place(
  d: Draft,
  now: Moment,
  existing: readonly Reservation[],
  createdAt: number,
  random: () => number = Math.random,
): PlaceResult {
  const same = existing.find((r) => r.draftKey === d.key)
  if (same) return { ok: true, reservation: same, duplicate: true }

  const first = timingIssues(d, now)
  if (first.length) return { ok: false, step: 1, issues: first }
  const second = sizeIssues(d, existing)
  if (second.length) return { ok: false, step: 2, issues: second }

  const product = productOf(d)!
  const back = returnMoment(d.date!, d.time!, d.duration)
  const lines = reservedLines(d)
  const number = newNumber(d.date!, existing, random)
  return {
    ok: true,
    duplicate: false,
    reservation: {
      id: number.toLowerCase(),
      number,
      draftKey: d.key,
      createdAt,
      status: 'active',
      pickupDate: d.date!,
      pickupTime: d.time!,
      returnDate: back.date,
      returnTime: back.minutes,
      duration: d.duration,
      durationLabel: rentalLabel(product, d.duration, d.time),
      title: productTitle(product),
      draft: d,
      lines,
      skuIds: lines.flatMap((l) => (l.skuId ? [l.skuId] : [])),
      quote: quote(product, d.duration, d.time)!,
      priceAsOf: PRICE_AS_OF,
      renterName: (DEMO_RENTERS.find((r) => r.id === d.renterId) ?? DEMO_RENTERS[0]).name,
    },
  }
}

/** 受取予定時刻を過ぎていないか。ちょうどの時刻は「受取前」に含める（その枠はまだ予約できるため） */
export const isBeforePickup = (r: Reservation, now: Moment) =>
  !isBefore({ date: r.pickupDate, minutes: r.pickupTime }, now)

/** 取消できるのは、受取前の有効な予約だけ */
export const canCancel = (r: Reservation, now: Moment) => r.status === 'active' && isBeforePickup(r, now)
