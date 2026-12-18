import { CALENDAR_UNTIL, CLOSED_DATES, EXTRA_OPEN_DATES, SCHEDULE } from '../config/schedule'
import { DURATIONS, type Duration, type DurationId } from '../config/catalog'
import { addDays, clock, daysBetween, isBefore, shortDate, spanLabel, weekday, weekdayName, type Moment } from './time'

/** code は画面側の出し分け用（past=受付時刻を過ぎた / late=閉店までに返せない） */
export type Check = { ok: true } | { ok: false; reason: string; code?: 'past' | 'late' }
const OK: Check = { ok: true }
const no = (reason: string, code?: 'past' | 'late'): Check => (code ? { ok: false, reason, code } : { ok: false, reason })

export const durationOf = (id: DurationId): Duration => DURATIONS.find((d) => d.id === id)!

/** 休業日なら理由、営業日なら null */
export function closedReason(date: string): string | null {
  if (EXTRA_OPEN_DATES.includes(date)) return null
  const named = CLOSED_DATES[date]
  if (named) return `${named}のため休業日`
  if (SCHEDULE.closedWeekdays.includes(weekday(date))) return `${weekdayName(date)}曜日は休業日`
  return null
}

/** 受取枠の一覧（閉店時刻は受取に含めない） */
export const SLOTS: readonly number[] = Array.from(
  { length: Math.ceil((SCHEDULE.closeMinutes - SCHEDULE.openMinutes) / SCHEDULE.slotMinutes) },
  (_, i) => SCHEDULE.openMinutes + i * SCHEDULE.slotMinutes,
)

/** 受取予定から返却予定を計算する。可否の判定はしない */
export function returnMoment(date: string, time: number, durationId: DurationId): Moment {
  const d = durationOf(durationId)
  if (d.minutes !== null) {
    const due = time + d.minutes
    return { date, minutes: durationId === 'h3' ? Math.min(due, SCHEDULE.closeMinutes) : due }
  }
  return { date: addDays(date, d.nights), minutes: SCHEDULE.dayReturnMinutes }
}

/** 受取日として選べるか（利用時間は問わない） */
export function checkDate(date: string, now: Moment): Check {
  if (date < now.date) return no('過ぎた日付です')
  const closed = closedReason(date)
  if (closed) return no(closed)
  if (date > CALENDAR_UNTIL) return no('営業日がまだ決まっていません')
  if (daysBetween(now.date, date) > SCHEDULE.bookingWindowDays)
    return no(`予約できるのは${shortDate(addDays(now.date, SCHEDULE.bookingWindowDays))}までです`)
  if (date === now.date && !SLOTS.some((t) => t >= now.minutes)) return no('本日の受取受付は終了しました')
  return OK
}

/** 利用時間がその日に成り立つか。time を渡すと、その受取時刻で返せるかまで見る */
export function checkDuration(durationId: DurationId, date: string, time: number | null, now: Moment): Check {
  const d = durationOf(durationId)
  if (d.nights > 0) {
    const back = addDays(date, d.nights)
    if (back > CALENDAR_UNTIL) return no(`返却日の${shortDate(back)}の営業が決まっていないため、${d.label}は選べません`)
    const closed = closedReason(back)
    if (closed) return no(`返却日の${shortDate(back)}が休業日のため、${d.label}は選べません`)
  }
  if (time !== null) return checkSlot(date, time, durationId, now)
  if (checkDate(date, now).ok && !SLOTS.some((t) => checkSlot(date, t, durationId, now).ok))
    return no(`今からの${d.label}は、返却が${clock(SCHEDULE.closeMinutes)}を過ぎます`)
  return OK
}

/** その受取時刻を選べるか */
export function checkSlot(date: string, time: number, durationId: DurationId, now: Moment): Check {
  if (time < SCHEDULE.openMinutes || time >= SCHEDULE.closeMinutes)
    return no(`営業時間（${clock(SCHEDULE.openMinutes)}〜${clock(SCHEDULE.closeMinutes)}）の外です`)
  if ((time - SCHEDULE.openMinutes) % SCHEDULE.slotMinutes !== 0)
    return no(`受取時刻は${SCHEDULE.slotMinutes}分刻みです`)
  if (isBefore({ date, minutes: time }, now)) return no('受付時刻を過ぎました', 'past')
  const back = returnMoment(date, time, durationId)
  if (back.minutes > SCHEDULE.closeMinutes)
    return no(`返却が${clock(back.minutes)}になり、${clock(SCHEDULE.closeMinutes)}を過ぎます`, 'late')
  return OK
}

/** 日付・利用時間・時刻をまとめて判定 */
export function checkTiming(date: string, time: number, durationId: DurationId, now: Moment): Check {
  const d = checkDate(date, now)
  if (!d.ok) return d
  return checkDuration(durationId, date, time, now)
}

/** その日で最も早い受取枠 */
export const earliestSlot = (date: string, durationId: DurationId, now: Moment): number | null =>
  SLOTS.find((t) => checkTiming(date, t, durationId, now).ok) ?? null

/** from 以降で、その利用時間を受け付けられる最初の日 */
export function nextDateFor(durationId: DurationId, now: Moment, from = now.date): { date: string; time: number } | null {
  for (let i = 0; i < SCHEDULE.searchDays; i++) {
    const date = addDays(from, i)
    const time = earliestSlot(date, durationId, now)
    if (time !== null) return { date, time }
  }
  return null
}

/** 受取を受け付けられる日を先頭から count 件 */
export function upcomingDates(now: Moment, count: number): string[] {
  const out: string[] = []
  for (let i = 0; i < SCHEDULE.searchDays && out.length < count; i++) {
    const date = addDays(now.date, i)
    if (checkDate(date, now).ok) out.push(date)
  }
  return out
}

/** 実際に使える時間の説明（閉店までの時間が短い場合に表示） */
export function usableSpan(date: string, time: number, durationId: DurationId): string {
  const back = returnMoment(date, time, durationId)
  return spanLabel(daysBetween(date, back.date) * 1440 + back.minutes - time)
}
