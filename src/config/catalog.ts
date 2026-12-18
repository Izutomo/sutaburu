/**
 * 料金・品目構成・期間制限のマスタ。
 * ホーム、予約、確認、予約票はすべてここを参照する（金額を画面側に直接書かない）。
 */
import { SCHEDULE } from './schedule'
import { clock } from '../domain/time'

export type DurationId = 'h3' | 'h5' | 'd1' | 'n1'
export type ItemId = 'shirt' | 'jacket' | 'tie' | 'bottom' | 'belt' | 'vest' | 'shoes' | 'hanky'
export type SingleId = Exclude<ItemId, 'hanky'>
export type PlanId = 'upper' | 'full' | 'fullS' | 'formal' | 'coolbiz'
export type ArtId =
  | 'shirt' | 'jacket' | 'pants' | 'skirt' | 'vest' | 'shoes' | 'pumps' | 'tie' | 'belt' | 'hanky'

export interface Duration {
  id: DurationId
  label: string
  /** 時間貸しの長さ（分）。日単位は null */
  minutes: number | null
  /** 日単位の返却日が受取日の何日後か */
  nights: number
  /** 返却期限の短い説明 */
  due: string
}

/** 営業時間を変えたら、画面の「17:00」も一緒に変わるように設定から作る */
const DAY_DUE = clock(SCHEDULE.dayReturnMinutes)
const CLOSE = clock(SCHEDULE.closeMinutes)

export const SHORT_RENTAL_MINUTES = 180
export const LATE_PICKUP = SCHEDULE.closeMinutes - SHORT_RENTAL_MINUTES
export const LATE_PICKUP_NOTE = `${clock(LATE_PICKUP)}以降に受け取り、当日${CLOSE}までに返却する場合は、1dayを選んでも3時間料金です。3時間料金のないフォーマルプランは対象外です。`

export const DURATIONS: readonly Duration[] = [
  { id: 'h3', label: '3時間', minutes: SHORT_RENTAL_MINUTES, nights: 0, due: `最長3時間・当日${CLOSE}まで` },
  { id: 'h5', label: '5時間', minutes: 300, nights: 0, due: '受取から5時間後まで' },
  { id: 'd1', label: '1day', minutes: null, nights: 0, due: `受取当日の${DAY_DUE}まで` },
  { id: 'n1', label: '1泊2日', minutes: null, nights: 1, due: `翌日の${DAY_DUE}まで` },
]

/** null は「提供なし」。0円ではない */
export type PriceTable = Record<DurationId, number | null>

export interface Item {
  id: ItemId
  /** セットの中身に書く名前 */
  name: string
  /** 単品として借りるときの名前 */
  singleName: string
  art: ArtId
  /** 在庫として数えず、別途用意する消耗品 */
  consumable?: boolean
}

export const ITEMS: Record<ItemId, Item> = {
  shirt: { id: 'shirt', name: 'シャツ', singleName: 'シャツ', art: 'shirt' },
  jacket: { id: 'jacket', name: 'ジャケット', singleName: 'ジャケット', art: 'jacket' },
  tie: { id: 'tie', name: 'ネクタイ', singleName: 'ネクタイ', art: 'tie' },
  bottom: { id: 'bottom', name: 'パンツ', singleName: 'パンツ・スカート', art: 'pants' },
  belt: { id: 'belt', name: 'ベルト', singleName: 'ベルト', art: 'belt' },
  vest: { id: 'vest', name: 'ベスト', singleName: 'ベスト', art: 'vest' },
  shoes: { id: 'shoes', name: '革靴', singleName: '革靴・パンプス', art: 'shoes' },
  // フォーマルのハンカチは消耗品として仮設定（在庫143点に含めない）
  hanky: { id: 'hanky', name: 'ハンカチ', singleName: 'ハンカチ', art: 'hanky', consumable: true },
}

export interface Plan {
  id: PlanId
  name: string
  /** ひと目で分かる言い換え */
  gist: string
  items: readonly ItemId[]
  prices: PriceTable
  /** 受取月で判定する期間限定。未指定なら通年 */
  months?: { from: number; to: number; label: string }
}

export const PLANS: readonly Plan[] = [
  {
    id: 'upper',
    name: 'アッパープラン',
    gist: '上だけ',
    items: ['shirt', 'jacket', 'tie'],
    prices: { h3: 1280, h5: 1380, d1: 1480, n1: null },
  },
  {
    id: 'full',
    name: 'フルプラン',
    gist: '上下',
    items: ['shirt', 'jacket', 'tie', 'bottom', 'belt'],
    prices: { h3: 1880, h5: 2080, d1: 2180, n1: null },
  },
  {
    id: 'fullS',
    name: 'フルプラン+S',
    gist: '上下と靴',
    items: ['shirt', 'jacket', 'tie', 'bottom', 'belt', 'shoes'],
    prices: { h3: 1980, h5: 2280, d1: 2380, n1: 2780 },
  },
  {
    id: 'formal',
    name: 'フォーマルプラン',
    gist: '式典まで一式',
    items: ['shirt', 'jacket', 'tie', 'bottom', 'vest', 'belt', 'shoes', 'hanky'],
    prices: { h3: null, h5: 2980, d1: 3180, n1: 3580 },
  },
  {
    id: 'coolbiz',
    name: 'クールビズプラン',
    gist: '上着なし',
    items: ['shirt', 'bottom'],
    prices: { h3: 1480, h5: 1580, d1: 1680, n1: null },
    months: { from: 5, to: 9, label: '5月〜9月限定' },
  },
]

/** 単品。表示順もこの並び */
export const SINGLE_PRICES: Record<SingleId, PriceTable> = {
  shirt: { h3: 800, h5: 900, d1: 1080, n1: null },
  jacket: { h3: 1000, h5: 1100, d1: 1280, n1: null },
  bottom: { h3: 1200, h5: 1300, d1: 1480, n1: null },
  vest: { h3: 800, h5: 900, d1: 1300, n1: null },
  shoes: { h3: 600, h5: 700, d1: 1100, n1: null },
  tie: { h3: 500, h5: 600, d1: 800, n1: null },
  belt: { h3: 500, h5: 600, d1: 800, n1: null },
}
export const SINGLE_IDS = Object.keys(SINGLE_PRICES) as SingleId[]

/** 延長料金。案内だけに使い、自動計算・自動徴収はしない */
export const EXTENSION = {
  hourly: `3時間・5時間は、当日${CLOSE}までなら1時間につき＋100円。`,
  daily: '1day・1泊\u20602日は、1日ごとに＋1,000円。',
  undecided: '1時間に満たない分や日をまたぐ場合の計算方法は、まだ決まっていません。この体験版では自動で加算しません。',
} as const

/** 「どんな予定ですか？」の選択肢 */
export interface UseCase {
  id: string
  scene: string
  need: string
  duration: DurationId
  planId?: PlanId
  items?: SingleId[]
  note: string
}
export const USE_CASES: readonly UseCase[] = [
  {
    id: 'online',
    scene: 'オンライン面談で、',
    need: '上だけ',
    duration: 'h3',
    planId: 'upper',
    note: '画面に映るのは上半身だけ。下は私服のままで大丈夫です。',
  },
  {
    id: 'seminar',
    scene: '説明会に、',
    need: '靴は持参',
    duration: 'd1',
    planId: 'full',
    note: '上下とベルトまで揃います。靴は手持ちのものを合わせてください。',
  },
  {
    id: 'head-to-toe',
    scene: '私服で来たけど、',
    need: '靴まで一式',
    duration: 'd1',
    planId: 'fullS',
    note: 'シャツから革靴まで揃います。靴下は含まれません。',
  },
  {
    id: 'tie',
    scene: 'しまった、',
    need: 'ネクタイを忘れた',
    duration: 'h3',
    items: ['tie'],
    note: '足りない1点だけでも借りられます。',
  },
]
