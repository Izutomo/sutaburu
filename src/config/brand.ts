/**
 * ブランドの設定。ロゴの差し替えはこのファイルの logo だけを変更する。
 */
export const BRAND = {
  name: 'スタブル！',
  logo: {
    /** 画像の場所（public/ からのパス）。差し替え時は width / height も実寸に合わせる */
    src: `${import.meta.env.BASE_URL}brand/staburu-logo-trim.png`,
    width: 720,
    height: 646,
    alt: 'スタブル！',
  },
  /** ブランドの言葉。必ず2行で組む */
  headline: ['好きな時に、好きな服を。', '勝負の時に、勝負の服を。'],
  lead: '就活スーツを、学内で3時間から。空きがあれば、当日も追加料金なし。',
  demoNotice: '体験版｜実際の予約・決済は行われません',
} as const

/** 受取・返却の場所。公認・提携・場所・開始日は未確定のため、必ず「予定」を付ける */
export const COUNTER = {
  campus: '立命館大学 大阪いばらきキャンパス（OIC）',
  campusShort: '大阪いばらきキャンパス',
  desk: '学内の生協窓口（予定）',
} as const

/** 料金の基準日 */
export const PRICE_AS_OF = '2026年12月18日時点の予定料金'

/** 体験用の架空の利用者。実在の個人情報は入力させない */
export const DEMO_RENTERS = [
  { id: 'haruto', name: '体験 ハルト' },
  { id: 'aoi', name: '体験 アオイ' },
  { id: 'yuu', name: '体験 ユウ' },
] as const
