import { RELEND_AFTER_DAYS, STOCK_GROUPS, type StockGroup } from '../config/inventory'
import type { SingleId } from '../config/catalog'
import { addDays } from './time'

/** 在庫1種類。id は「グループ/サイズ」（例: jacket-m/S） */
export interface Sku {
  id: string
  group: StockGroup
  size: string
  quantity: number
}

export const SKUS: readonly Sku[] = STOCK_GROUPS.flatMap((group) =>
  group.sizes.map(([size, quantity]) => ({ id: `${group.id}/${size}`, group, size, quantity })),
)
const BY_ID = new Map(SKUS.map((s) => [s.id, s]))
export const skuOf = (id: string): Sku | undefined => BY_ID.get(id)
export const TOTAL_STOCK = SKUS.reduce((n, s) => n + s.quantity, 0)

/** 在庫計算に必要な、予約の最小限の形 */
export interface Hold {
  status: 'active' | 'cancelled'
  pickupDate: string
  returnDate: string
  skuIds: string[]
}

/** 再貸出できるようになる日（この日から次の人が受け取れる） */
export const relendDate = (item: SingleId, returnDate: string) => addDays(returnDate, RELEND_AFTER_DAYS[item])

/**
 * pickupDate〜returnDate に貸す場合の残数。
 * 返却後の手入れ期間まで含めて日ごとに重なりを数えるので、先の予約ともぶつからない。
 */
export function remaining(skuId: string, pickupDate: string, returnDate: string, holds: readonly Hold[]): number {
  const sku = skuOf(skuId)
  if (!sku) return 0
  const until = relendDate(sku.group.item, returnDate)
  const overlapping = holds.filter(
    (h) =>
      h.status === 'active' &&
      h.skuIds.includes(skuId) &&
      h.pickupDate < until &&
      pickupDate < relendDate(sku.group.item, h.returnDate),
  )
  let peak = 0
  for (let day = pickupDate; day < until; day = addDays(day, 1)) {
    const used = overlapping.filter(
      (h) => h.pickupDate <= day && day < relendDate(sku.group.item, h.returnDate),
    ).length
    peak = Math.max(peak, used)
  }
  return sku.quantity - peak
}

/** 品目全体（全サイズ合計）の残数。サイズを聞く前の空き表示に使う */
export const remainingOfItem = (item: SingleId, pickupDate: string, returnDate: string, holds: readonly Hold[]) =>
  SKUS.filter((s) => s.group.item === item).reduce(
    (n, s) => n + Math.max(0, remaining(s.id, pickupDate, returnDate, holds)),
    0,
  )

/** 「26.5cmの革靴」「Sサイズのジャケット」「ネクタイ」 */
export function skuName(sku: Sku): string {
  if (sku.group.cut === null) return sku.group.name
  const size = /^[SML]+$/.test(sku.size) ? `${sku.size}サイズ` : sku.size
  return `${size}の${sku.group.name}`
}
