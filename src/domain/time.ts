/** 日本時間の日付（YYYY-MM-DD）と、0時からの分だけで計算する。端末のタイムゾーンには依存しない */
export interface Moment {
  date: string
  minutes: number
}

const JST_OFFSET = 9 * 60 * 60 * 1000
const DAY = 24 * 60 * 60 * 1000
const WEEK = '日月火水木金土'

export function toJst(epochMs: number): Moment {
  const d = new Date(epochMs + JST_OFFSET)
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() }
}

const utc = (date: string) => Date.parse(`${date}T00:00:00Z`)

export const isDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(utc(v)) &&
  new Date(utc(v)).toISOString().slice(0, 10) === v

export const addDays = (date: string, n: number) => new Date(utc(date) + n * DAY).toISOString().slice(0, 10)
export const weekday = (date: string) => new Date(utc(date)).getUTCDay()
export const weekdayName = (date: string) => WEEK[weekday(date)] ?? ''
export const monthOf = (date: string) => Number(date.slice(5, 7))
export const dayOf = (date: string) => Number(date.slice(8, 10))
export const yearOf = (date: string) => Number(date.slice(0, 4))
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY)

export const isBefore = (a: Moment, b: Moment) => a.date < b.date || (a.date === b.date && a.minutes < b.minutes)

export const clock = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`

/** 12/18 */
export const monthDay = (date: string) => `${monthOf(date)}/${dayOf(date)}`
/** 12/18(金) */
export const shortDate = (date: string) => `${monthOf(date)}/${dayOf(date)}(${weekdayName(date)})`
/** 12月18日(金) */
export const longDate = (date: string) => `${monthOf(date)}月${dayOf(date)}日(${weekdayName(date)})`
/** 2026年12月18日(金) */
export const fullDate = (date: string) => `${yearOf(date)}年${longDate(date)}`

export const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`

/** 180 → 3時間、210 → 3時間30分 */
export const spanLabel = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h ? `${h}時間` : ''}${m ? `${m}分` : ''}`
}
