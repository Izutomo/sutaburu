import { describe, expect, it } from 'vitest'
import {
  checkDate, checkDuration, checkSlot, checkTiming, closedReason, nextDateFor, returnMoment, SLOTS, upcomingDates,
} from '../src/domain/schedule'
import { addDays, clock, shortDate, toJst, weekday } from '../src/domain/time'

const at = (date: string, hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  return { date, minutes: h * 60 + m }
}
const NOON = 12 * 60
const THU = '2026-12-17'
const FRI = '2026-12-18'
const MON = '2026-12-21'

describe('日本時間', () => {
  it('UTCの15時は日本の翌日0時', () => expect(toJst(Date.UTC(2026, 11, 17, 15, 0))).toEqual({ date: FRI, minutes: 0 }))
  it('曜日と表記', () => expect([weekday(THU), shortDate(FRI), clock(540)]).toEqual([4, '12/18(金)', '9:00']))
  it('月末と年末をまたぐ', () => expect([addDays('2027-02-28', 1), addDays('2026-12-31', 1)]).toEqual(['2027-03-01', '2027-01-01']))
})

describe('返却予定', () => {
  it('12時に3時間なら15時、5時間なら17時', () => {
    expect(returnMoment(FRI, NOON, 'h3')).toEqual(at(FRI, '15:00'))
    expect(returnMoment(FRI, NOON, 'h5')).toEqual(at(FRI, '17:00'))
  })
  it('3時間の返却期限は受取の3時間後と17時の早い方', () => {
    expect(returnMoment(FRI, 825, 'h3')).toEqual(at(FRI, '16:45'))
    for (const time of SLOTS.filter((t) => t >= 840))
      expect(returnMoment(FRI, time, 'h3')).toEqual(at(FRI, '17:00'))
  })
  it('1dayは当日17時、1泊2日は翌日17時', () => {
    expect(returnMoment(MON, NOON, 'd1')).toEqual(at(MON, '17:00'))
    expect(returnMoment(MON, NOON, 'n1')).toEqual(at('2026-12-22', '17:00'))
  })
})

describe('営業日', () => {
  it('土日と祝日は休業', () => {
    expect(closedReason('2026-12-19')).toContain('土曜日')
    expect(closedReason('2027-01-01')).toContain('元日')
    expect(closedReason(FRI)).toBeNull()
  })
  it('過去の日付と、受付期間より先は選べない', () => {
    const now = at(THU, '10:00')
    expect(checkDate('2026-12-16', now).ok).toBe(false)
    expect(checkDate('2027-12-17', now).ok).toBe(true)
    expect(checkDate('2027-12-20', now).ok).toBe(false)
  })
  it('祝日を登録していない翌年分は、営業日と取り違えないよう受け付けない', () => {
    expect(checkDate('2028-01-10', at('2027-01-12', '10:00')).ok).toBe(false)
    expect(checkDate('2027-12-28', at('2027-01-12', '10:00')).ok).toBe(true)
    expect(checkDuration('n1', '2027-12-31', null, at('2027-01-12', '10:00')).ok).toBe(false)
  })
  it('最後の受取枠を過ぎたら、当日は選べず次の営業日を案内する', () => {
    expect(checkDate(THU, at(THU, '16:45')).ok).toBe(true)
    expect(checkDate(THU, at(THU, '16:46')).ok).toBe(false)
    expect(upcomingDates(at(THU, '21:52'), 3)).toEqual([FRI, MON, '2026-12-22'])
    expect(nextDateFor('h3', at(THU, '21:52'))).toEqual({ date: FRI, time: 540 })
  })
  it('金曜の夜なら次は月曜', () => expect(nextDateFor('h3', at(FRI, '20:00'))?.date).toBe(MON))
  it('14時以降も3時間と1dayを当日受付', () => {
    expect(nextDateFor('h3', at(THU, '14:01'))).toEqual({ date: THU, time: 855 })
    expect(nextDateFor('h3', at(THU, '16:46'))).toEqual({ date: FRI, time: 540 })
    expect(nextDateFor('d1', at(THU, '14:01'))).toEqual({ date: THU, time: 14 * 60 + 15 })
  })
})

describe('受取枠', () => {
  const now = at(THU, '10:10')
  it('9:00から16:45まで15分刻みで32枠', () => {
    expect(SLOTS).toEqual(Array.from({ length: 32 }, (_, i) => 540 + i * 15))
  })
  it('11:10には11:15を、16:31には16:45を案内する', () => {
    expect(nextDateFor('h3', at(THU, '11:10'))).toEqual({ date: THU, time: 675 })
    expect(nextDateFor('d1', at(THU, '16:31'))).toEqual({ date: THU, time: 1005 })
  })
  it('過去、営業時間外、刻みの外、返却できない枠には理由が付く', () => {
    expect(checkSlot(THU, 10 * 60, 'h3', now)).toEqual({ ok: false, reason: '受付時刻を過ぎました', code: 'past' })
    expect(checkSlot(FRI, 8 * 60, 'h3', now).ok).toBe(false)
    expect(checkSlot(FRI, 17 * 60, 'd1', now).ok).toBe(false)
    expect(checkSlot(FRI, 610, 'h3', now)).toEqual({ ok: false, reason: '受取時刻は15分刻みです' })
    expect(checkSlot(THU, 615, 'h3', now).ok).toBe(true)
    expect(checkSlot(FRI, 14 * 60, 'h3', now).ok).toBe(true)
    expect(checkSlot(FRI, 14 * 60 + 15, 'h3', now).ok).toBe(true)
    expect(checkSlot(FRI, 16 * 60 + 45, 'h3', now).ok).toBe(true)
    expect(checkSlot(FRI, 17 * 60, 'h3', now).ok).toBe(false)
    expect(checkSlot(FRI, 12 * 60 + 15, 'h5', now).ok).toBe(false)
    expect(checkSlot(FRI, 16 * 60 + 45, 'd1', now).ok).toBe(true)
  })
  it('1泊2日は翌日が休業日だと止まる', () => {
    expect(checkDuration('n1', FRI, null, now).ok).toBe(false)
    expect(checkDuration('n1', MON, null, now).ok).toBe(true)
    expect(checkTiming('2026-12-31', NOON, 'n1', now).ok).toBe(false)
  })
})
