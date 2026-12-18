import { describe, expect, it } from 'vitest'
import { STOCK_GROUPS } from '../src/config/inventory'
import {
  alternatives, canCancel, chosenSku, groupsFor, keepTime, place, reservedLines, shortages, sizeIssues, sizeLines, timingIssues,
  withSize, type Draft, type Reservation,
} from '../src/domain/order'
import { productItems, stockItems } from '../src/domain/pricing'
import { productOf } from '../src/domain/order'
import { remaining } from '../src/domain/stock'
import type { SingleId } from '../src/config/catalog'

const now = { date: '2026-12-17', minutes: 10 * 60 }
let n = 0
const draft = (o: Partial<Draft> = {}): Draft => ({
  key: `k${n++}`, autoDate: false, date: '2026-12-18', time: 720, duration: 'h3', mode: 'plan', planId: 'upper', items: [],
  cut: 'mens', sizes: {}, renterId: 'haruto', ...o,
})
/** 必要なサイズをまとめて選ぶ */
const sized = (d: Draft, sizes: Partial<Record<SingleId, string>>): Draft => {
  const items = stockItems(productItems(productOf(d)!))
  return items.reduce((acc, i) => (sizes[i] ? withSize(acc, i, items, sizes[i]!) : acc), d)
}
const M = { shirt: 'shirt-m/M', jacket: 'jacket-m/M', bottom: 'pants/M', shoes: 'leather/26.5cm', vest: 'vest-m/M' }
const ok = (d: Draft, db: Reservation[], t = now) => {
  const r = place(d, t, db, 1)
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.reservation
}

describe('完成チェックの金額と返却予定', () => {
  it('12時受取のアッパー3時間は1,280円、15時返却', () => {
    const r = ok(sized(draft(), M), [])
    expect(r.priceAsOf).toBe('2026年12月18日時点の予定料金')
    expect([r.quote.total, r.returnDate, r.returnTime]).toEqual([1280, '2026-12-18', 900])
  })
  it('フル+Sの1dayは2,380円で当日17時、1泊2日は2,780円で翌日17時', () => {
    const a = ok(sized(draft({ planId: 'fullS', duration: 'd1', date: '2026-12-21' }), M), [])
    const b = ok(sized(draft({ planId: 'fullS', duration: 'n1', date: '2026-12-21' }), M), [])
    expect([a.quote.total, a.returnDate, a.returnTime]).toEqual([2380, '2026-12-21', 1020])
    expect([b.quote.total, b.returnDate, b.returnTime]).toEqual([2780, '2026-12-22', 1020])
  })
  it('15分単位の受取と返却を予約票に保存する', () => {
    const r = ok(sized(draft({ time: 11 * 60 + 45, duration: 'h5' }), M), [])
    expect([r.pickupTime, r.returnTime]).toEqual([11 * 60 + 45, 16 * 60 + 45])
  })
  it('15:15受取は3時間・1dayのどちらも1,280円で当日17時返却', () => {
    for (const duration of ['h3', 'd1'] as const) {
      const r = ok(sized(draft({ time: 915, duration }), M), [])
      expect(r).toMatchObject({ pickupTime: 915, returnTime: 1020, returnDate: r.pickupDate, quote: { total: 1280 }, durationLabel: '3時間料金' })
    }
  })
  it('スカートとパンプスに替えても同額', () => {
    const d = sized(draft({ planId: 'fullS', duration: 'd1', cut: 'ladies' }), {
      shirt: 'shirt-l/9号', jacket: 'jacket-l/9号', bottom: 'skirt/9号', shoes: 'pumps/24.0cm',
    })
    const r = ok(d, [])
    expect(r.quote.total).toBe(2380)
    expect(r.lines.map((l) => l.name)).toContain('スカート')
    expect(r.lines.map((l) => l.name)).toContain('パンプス')
  })
  it('フォーマルのハンカチは在庫に数えず、内容には載る', () => {
    const r = ok(sized(draft({ planId: 'formal', duration: 'd1' }), M), [])
    expect(r.lines).toHaveLength(8)
    expect(r.skuIds).toHaveLength(7)
  })
})

describe('必要なサイズだけを聞く', () => {
  it('ネクタイとベルトだけならサイズは不要', () => {
    const d = draft({ mode: 'single', planId: null, items: ['tie', 'belt'], cut: null })
    expect(sizeIssues(d, [])).toEqual([])
  })
  it('型が未選択なら型を、未選択のサイズがあれば品目名を知らせる', () => {
    expect(sizeIssues(draft({ cut: null }), [])[0]?.message).toBe('服の型を選んでください')
    expect(sizeIssues(draft(), []).map((i) => i.field)).toEqual(['size-shirt', 'size-jacket'])
  })
  it('レディース型ではパンツとスカート、革靴とパンプスの両方から選べる', () => {
    const items: SingleId[] = ['shirt', 'bottom', 'shoes']
    expect(groupsFor('bottom', items, 'ladies').map((g) => g.id)).toEqual(['skirt', 'pants'])
    expect(groupsFor('shoes', items, 'ladies').map((g) => g.id)).toEqual(['pumps', 'leather'])
    expect(groupsFor('bottom', items, 'mens').map((g) => g.id)).toEqual(['pants'])
  })
  it('型を切り替えて戻しても、前のサイズが残る', () => {
    const items: SingleId[] = ['shirt', 'jacket', 'tie']
    const d = sized(draft(), M)
    const l = { ...d, cut: 'ladies' as const }
    expect(chosenSku(l, 'shirt', items)).toBeNull()
    expect(chosenSku({ ...l, cut: 'mens' }, 'shirt', items)?.id).toBe('shirt-m/M')
  })
})

describe('在庫', () => {
  const S = { ...M, jacket: 'jacket-m/S' }
  it('Sのジャケット1着を予約した日は単品でも取れず、取消後は取れる', () => {
    const first = ok(sized(draft(), S), [])
    const single = () => sized(draft({ mode: 'single', planId: null, items: ['jacket'] }), { jacket: 'jacket-m/S' })
    const no = place(single(), now, [first], 1)
    expect(no.ok).toBe(false)
    if (!no.ok) expect([no.step, no.issues[0]?.message]).toEqual([2, 'Sサイズのジャケットが空いていません'])
    expect(place(single(), now, [{ ...first, status: 'cancelled' }], 1).ok).toBe(true)
  })
  it('ジャケットは返却の翌日から、シャツは7日後から貸せる', () => {
    const r = ok(sized(draft(), { ...S, shirt: 'shirt-m/S' }), [])
    const left = (sku: string, d: string) => remaining(sku, d, d, [r])
    expect([left('jacket-m/S', '2026-12-18'), left('jacket-m/S', '2026-12-19')]).toEqual([0, 1])
    expect([left('shirt-m/S', '2026-12-24'), left('shirt-m/S', '2026-12-25')]).toEqual([1, 2])
  })
  it('先に入っている後日の予約ともぶつからない', () => {
    // 12/22のSジャケットがあるとき、12/21の1泊2日（返却12/22）は取れない
    const later = ok(sized(draft({ date: '2026-12-22' }), S), [])
    const stay = sized(draft({ date: '2026-12-21', duration: 'n1', planId: 'fullS' }), S)
    expect(place(stay, now, [later], 1).ok).toBe(false)
    const day = sized(draft({ date: '2026-12-21' }), S)
    expect(place(day, now, [later], 1).ok).toBe(true)
  })
  it('セットと単品は同じ在庫を使い、1品目でも足りなければ確定できない', () => {
    const db: Reservation[] = []
    const tie = () => draft({ mode: 'single', planId: null, items: ['tie'], cut: null })
    for (let i = 0; i < 6; i++) db.push(ok(tie(), db))
    const set = place(sized(draft(), M), now, db, 1)
    expect(set.ok).toBe(false)
    if (!set.ok) expect(set.issues).toEqual([{ field: 'stock', message: 'ネクタイが空いていません' }])
  })
})

describe('不足したときの案', () => {
  const shoesGone = () => {
    const one = () => draft({ mode: 'single', planId: null, items: ['shoes'], cut: null, sizes: { 'shoes:any': 'leather/26.5cm' } })
    const a = ok(one(), [])
    return [a, ok(one(), [a])]
  }
  it('26.5cmの革靴が足りないと、次に揃う日と靴なしプランを金額つきで出す', () => {
    const d = sized(draft({ planId: 'fullS', duration: 'd1' }), M)
    const db = shoesGone()
    expect(sizeIssues(d, db)[0]?.message).toBe('26.5cmの革靴が空いていません')
    const alt = alternatives(d, now, db)
    expect(alt[0]).toMatchObject({ kind: 'date', date: '2026-12-21', time: 720, total: 2380 })
    expect(alt[1]).toMatchObject({ kind: 'product', product: { planId: 'full' }, without: ['shoes'], total: 2180, diff: -200 })
  })
  it('1泊2日で靴が足りないときは、1dayの靴なしプランを案内する', () => {
    const one = (): Draft => draft({ mode: 'single', planId: null, items: ['shoes'], cut: null, date: '2026-12-21', sizes: { 'shoes:any': 'leather/25.0cm' } })
    const db = [ok(one(), [])]
    const d = sized(draft({ planId: 'fullS', duration: 'n1', date: '2026-12-21' }), { ...M, shoes: 'leather/25.0cm' })
    expect(alternatives(d, now, db).find((a) => a.kind === 'product')).toMatchObject({ duration: 'd1', product: { planId: 'full' }, total: 2180 })
  })
  it('品目が減るのに高くなる案は出さない', () => {
    const d = sized(draft(), { ...M, jacket: 'jacket-m/S' })
    const db = [ok(sized(draft({ mode: 'single', planId: null, items: ['jacket'] }), { jacket: 'jacket-m/S' }), [])]
    const alt = alternatives(sized({ ...d, planId: 'fullS' }, { ...M, jacket: 'jacket-m/S' }), now, db)
    expect(alt.map((a) => a.kind)).toEqual(['date'])
  })
  it('利用時間を変えて受取時刻が使えなくなったら、時刻を外して知らせる', () => {
    expect(keepTime(14 * 60, '2026-12-21', 'h5', now)).toEqual({ time: null, lost: 840 })
    expect(keepTime(14 * 60, '2026-12-21', 'd1', now)).toEqual({ time: 840, lost: null })
  })
  it('サイズは勝手に変えない', () => {
    const d = sized(draft({ planId: 'fullS', duration: 'd1' }), M)
    const r = place(d, now, shoesGone(), 1)
    expect(r.ok).toBe(false)
    expect(shortages(sizeLines(d, shoesGone()))[0]?.sku.size).toBe('26.5cm')
  })
})

describe('確定と取消', () => {
  it('同じ下書きから二重に作らない', () => {
    const d = sized(draft(), M)
    const a = place(d, now, [], 1)
    const b = place(d, now, a.ok ? [a.reservation] : [], 2)
    expect(a.ok && b.ok && b.duplicate && a.reservation.id === b.reservation.id).toBe(true)
  })
  it('日付を変えて条件が無効になったら確定できない', () => {
    const d = sized(draft({ planId: 'fullS', duration: 'n1', date: '2026-12-21' }), M)
    expect(timingIssues(d, now)).toEqual([])
    const r = place({ ...d, date: '2026-12-18' }, now, [], 1)
    expect(r.ok).toBe(false)
    if (!r.ok) expect([r.step, r.issues[0]?.field]).toEqual([1, 'duration'])
  })
  it('選んでいる間に受取時刻を過ぎたら確定できない', () => {
    const d = sized(draft({ date: '2026-12-17', time: 600 }), M)
    expect(place(d, now, [], 1).ok).toBe(true)
    expect(place(d, { ...now, minutes: 601 }, [], 1).ok).toBe(false)
  })
  it('取消できるのは受取予定時刻まで（ちょうどを含む）', () => {
    const r = ok(sized(draft(), M), [])
    expect(canCancel(r, { date: '2026-12-18', minutes: 719 })).toBe(true)
    expect(canCancel(r, { date: '2026-12-18', minutes: 720 })).toBe(true)
    expect(canCancel(r, { date: '2026-12-18', minutes: 721 })).toBe(false)
    expect(canCancel({ ...r, status: 'cancelled' }, now)).toBe(false)
  })
})

it('予約票に載る品目名は在庫グループの名前と一致する', () => {
  const names = new Set([...STOCK_GROUPS.map((g) => g.name), 'ハンカチ'])
  for (const l of reservedLines(sized(draft({ planId: 'formal', duration: 'd1' }), M))) expect(names.has(l.name)).toBe(true)
})
