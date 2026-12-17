/**
 * デモ在庫のマスタ（計143点）と、返却後に再貸出できるまでの日数。
 * 実際の検品・洗濯の運用が決まったら、ここだけ書き換える。
 */
import type { ArtId, ItemId } from './catalog'

/** 服の型。利用者本人の性別ではない */
export type Cut = 'mens' | 'ladies'
export const CUTS: readonly { id: Cut; label: string; sizes: string }[] = [
  { id: 'mens', label: 'メンズ型', sizes: 'S〜LL' },
  { id: 'ladies', label: 'レディース型', sizes: '7〜13号' },
]

export interface StockGroup {
  id: string
  item: Exclude<ItemId, 'hanky'>
  /** 画面と不足メッセージに出す名前 */
  name: string
  cut: Cut | null
  art: ArtId
  /** 数える単位 */
  counter: string
  sizes: readonly (readonly [size: string, quantity: number])[]
}

const ALPHA = ['S', 'M', 'L', 'LL'] as const
const GO = ['7号', '9号', '11号', '13号'] as const
const zip = (sizes: readonly string[], qty: readonly number[]) =>
  sizes.map((s, i) => [s, qty[i] ?? 0] as const)

export const STOCK_GROUPS: readonly StockGroup[] = [
  { id: 'shirt-m', item: 'shirt', name: 'シャツ', cut: 'mens', art: 'shirt', counter: '枚', sizes: zip(ALPHA, [2, 10, 10, 3]) },
  { id: 'shirt-l', item: 'shirt', name: 'シャツ', cut: 'ladies', art: 'shirt', counter: '枚', sizes: zip(GO, [8, 6, 3, 2]) },
  { id: 'jacket-m', item: 'jacket', name: 'ジャケット', cut: 'mens', art: 'jacket', counter: '着', sizes: zip(ALPHA, [1, 5, 6, 2]) },
  { id: 'jacket-l', item: 'jacket', name: 'ジャケット', cut: 'ladies', art: 'jacket', counter: '着', sizes: zip(GO, [5, 4, 2, 1]) },
  { id: 'pants', item: 'bottom', name: 'パンツ', cut: 'mens', art: 'pants', counter: '本', sizes: zip(ALPHA, [2, 8, 9, 3]) },
  { id: 'skirt', item: 'bottom', name: 'スカート', cut: 'ladies', art: 'skirt', counter: '着', sizes: zip(GO, [7, 5, 3, 2]) },
  { id: 'vest-m', item: 'vest', name: 'ベスト', cut: 'mens', art: 'vest', counter: '着', sizes: zip(ALPHA, [1, 1, 1, 1]) },
  { id: 'vest-l', item: 'vest', name: 'ベスト', cut: 'ladies', art: 'vest', counter: '着', sizes: zip(GO, [1, 1, 1, 1]) },
  {
    id: 'leather', item: 'shoes', name: '革靴', cut: 'mens', art: 'shoes', counter: '足',
    sizes: [['25.0cm', 1], ['25.5cm', 1], ['26.0cm', 1], ['26.5cm', 2], ['27.0cm', 1], ['27.5cm', 1], ['28.0cm', 1]],
  },
  {
    id: 'pumps', item: 'shoes', name: 'パンプス', cut: 'ladies', art: 'pumps', counter: '足',
    sizes: [['22.5cm', 1], ['23.0cm', 1], ['23.5cm', 1], ['24.0cm', 2], ['24.5cm', 1]],
  },
  { id: 'tie', item: 'tie', name: 'ネクタイ', cut: null, art: 'tie', counter: '点', sizes: [['フリー', 6]] },
  { id: 'belt', item: 'belt', name: 'ベルト', cut: null, art: 'belt', counter: '点', sizes: [['フリー', 6]] },
]

/** 返却日の何日後から再貸出できるか（仮定） */
export const RELEND_AFTER_DAYS: Record<Exclude<ItemId, 'hanky'>, number> = {
  shirt: 7,
  bottom: 7,
  jacket: 1,
  vest: 1,
  shoes: 1,
  tie: 1,
  belt: 1,
}
