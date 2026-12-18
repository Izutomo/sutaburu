import { describe, expect, it } from 'vitest'
import { PLANS, SINGLE_PRICES, type DurationId, type PlanId, type SingleId } from '../src/config/catalog'
import { betterPlan, cheapestYearRound, checkProduct, quote, stockItems } from '../src/domain/pricing'
import { SKUS, TOTAL_STOCK } from '../src/domain/stock'

const D: DurationId[] = ['h3', 'h5', 'd1', 'n1']

describe('料金マスタ', () => {
  // 2026年12月18日改定の料金表と照合する
  const table: Record<PlanId, (number | null)[]> = {
    upper: [1280, 1380, 1480, null],
    full: [1880, 2080, 2180, null],
    fullS: [1980, 2280, 2380, 2780],
    formal: [null, 2980, 3180, 3580],
    coolbiz: [1480, 1580, 1680, null],
  }
  const singles: Record<SingleId, (number | null)[]> = {
    shirt: [800, 900, 1080, null],
    jacket: [1000, 1100, 1280, null],
    bottom: [1200, 1300, 1480, null],
    vest: [800, 900, 1300, null],
    shoes: [600, 700, 1100, null],
    tie: [500, 600, 800, null],
    belt: [500, 600, 800, null],
  }
  it('セットの料金が表と一致する', () => {
    for (const p of PLANS) expect(D.map((d) => p.prices[d]), p.id).toEqual(table[p.id])
  })
  it('単品の料金が表と一致し、1泊2日はない', () => {
    for (const [id, want] of Object.entries(singles))
      expect(D.map((d) => SINGLE_PRICES[id as SingleId][d]), id).toEqual(want)
  })
  it('提供のない組み合わせは0円ではなく見積もり不可', () => {
    expect(quote({ kind: 'plan', planId: 'formal' }, 'h3')).toBeNull()
    expect(quote({ kind: 'plan', planId: 'upper' }, 'n1')).toBeNull()
    expect(quote({ kind: 'single', items: ['tie'] }, 'n1')).toBeNull()
  })
  it('同じ品目なら、単品の合計よりセットが必ず安い', () => {
    for (const p of PLANS)
      for (const d of D) {
        const price = p.prices[d]
        const sum = quote({ kind: 'single', items: stockItems(p.items) }, d)
        if (price !== null && sum) expect(price, `${p.id} ${d}`).toBeLessThan(sum.total)
      }
  })
  it('通年の最安セットは3時間1,280円のアッパー', () => {
    const c = cheapestYearRound()
    expect([c.plan.id, c.duration, c.price]).toEqual(['upper', 'h3', 1280])
  })
})

describe('14時以降の当日返却', () => {
  it('13:45は通常料金、14:00以降は3時間の設定がある商品だけ3時間料金', () => {
    for (const plan of PLANS) {
      const product = { kind: 'plan' as const, planId: plan.id }
      expect(quote(product, 'd1', 825)?.total).toBe(plan.prices.d1)
      for (const time of [840, 915, 1005]) {
        expect(quote(product, 'd1', time)?.total).toBe(plan.prices.h3 ?? plan.prices.d1)
        expect(quote(product, 'n1', time)?.total ?? null).toBe(plan.prices.n1)
      }
    }
  })
  it('単品料金とおすすめセットの差額も同じ時刻で計算する', () => {
    const items: SingleId[] = ['shirt', 'jacket', 'tie']
    expect(quote({ kind: 'single', items }, 'd1', 915)?.total).toBe(2300)
    expect(betterPlan(items, 'd1', '2026-12-18', 915)).toMatchObject({ planTotal: 1280, saved: 1020 })
  })
})

describe('クールビズの期間', () => {
  const on = (date: string) => checkProduct({ kind: 'plan', planId: 'coolbiz' }, 'h3', date).ok
  it('5月と9月は選べ、4月と10月は選べない', () => {
    expect([on('2027-04-30'), on('2027-05-06'), on('2027-09-30'), on('2027-10-01')]).toEqual([false, true, true, false])
  })
})

describe('単品とセットの差額', () => {
  it('シャツ・ジャケット・ネクタイ3時間は2,300円、アッパーなら1,020円安い', () => {
    const items: SingleId[] = ['shirt', 'jacket', 'tie']
    expect(quote({ kind: 'single', items }, 'h3')?.total).toBe(2300)
    const b = betterPlan(items, 'h3', '2026-12-18')!
    expect([b.plan.id, b.planTotal, b.saved, b.extra]).toEqual(['upper', 1280, 1020, []])
  })
  it('シャツとジャケットだけでもアッパーのほうが安いときは、増える品目を添えて知らせる', () => {
    const b = betterPlan(['shirt', 'jacket'], 'h3', '2026-12-18')!
    expect([b.plan.id, b.saved, b.extra]).toEqual(['upper', 520, ['tie']])
  })
  it('1dayの単品3点を改定後の料金で合計し、フルプランとの差額を出す', () => {
    const items: SingleId[] = ['shirt', 'jacket', 'bottom']
    expect(quote({ kind: 'single', items }, 'd1')?.total).toBe(3840)
    expect(betterPlan(items, 'd1', '2026-12-18')).toMatchObject({
      plan: { id: 'full' }, planTotal: 2180, saved: 1660,
    })
  })
  it('冬はフル、夏はより安いクールビズを勧める', () => {
    expect(betterPlan(['shirt', 'bottom'], 'h3', '2026-12-18')).toMatchObject({ plan: { id: 'full' }, saved: 120 })
    expect(betterPlan(['shirt', 'bottom'], 'h3', '2027-06-01')?.plan.id).toBe('coolbiz')
  })
  it('ネクタイ1点なら勧めない', () => expect(betterPlan(['tie'], 'h3', '2026-12-18')).toBeNull())
})

describe('在庫マスタ', () => {
  it('合計143点', () => expect(TOTAL_STOCK).toBe(143))
  it('品目ごとの合計', () => {
    const sum = (item: string) => SKUS.filter((s) => s.group.item === item).reduce((n, s) => n + s.quantity, 0)
    expect(['shirt', 'jacket', 'bottom', 'vest', 'shoes', 'tie', 'belt'].map(sum)).toEqual([44, 26, 39, 8, 14, 6, 6])
  })
  it('26.5cmと24.0cmだけ2足', () => {
    const two = SKUS.filter((s) => s.group.item === 'shoes' && s.quantity === 2).map((s) => s.size)
    expect(two).toEqual(['26.5cm', '24.0cm'])
  })
})
