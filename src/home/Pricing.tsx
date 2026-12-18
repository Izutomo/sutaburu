import { useState } from 'react'
import { PRICE_AS_OF } from '../config/brand'
import { DURATIONS, EXTENSION, ITEMS, LATE_PICKUP_NOTE, PLANS, SINGLE_IDS, SINGLE_PRICES, type DurationId, type Plan, type SingleId } from '../config/catalog'
import { Garment, GarmentRow, ItemNames, Yen } from '../components/bits'
import type { Draft } from '../domain/order'
import { cheapestYearRound } from '../domain/pricing'
import { durationOf } from '../domain/schedule'
import { yen } from '../domain/time'

type Go = (p: Partial<Draft>) => void
const goPlan = (go: Go, plan: Plan, duration: DurationId) => go({ mode: 'plan', planId: plan.id, duration })
const goSingle = (go: Go, item: SingleId, duration: DurationId) => go({ mode: 'single', items: [item], duration })

export function Pricing({ go, initial }: { go: Go; initial: DurationId }) {
  const min = cheapestYearRound()
  const singleMin = Math.min(...SINGLE_IDS.map((i) => SINGLE_PRICES[i].h3!))
  return (
    <section className="pricing" id="pricing" tabIndex={-1} aria-labelledby="pricing-h">
      <div className="pricing-head">
        <h2 id="pricing-h">料金</h2>
        <p className="pricing-say">短いほど安い。1品からでも。</p>
        <p className="pricing-min">
          <span className="phrase">セットは{durationOf(min.duration).label}<Yen value={min.price} />から、</span>
          <span className="phrase">単品は{durationOf('h3').label}<Yen value={singleMin} />から。</span>
        </p>
      </div>
      <Switcher go={go} initial={initial} />
      <Table go={go} />
      <ul className="pricing-notes">
        <li>{LATE_PICKUP_NOTE}</li>
        <li>{PRICE_AS_OF}です。当日の予約も同じ料金です。</li>
        <li>返却が遅れるときの延長料金：{EXTENSION.hourly}{EXTENSION.daily}</li>
        <li>レディース型では、パンツをスカートに、革靴をパンプスに、同じ料金で替えられます。</li>
      </ul>
    </section>
  )
}

/** スマホ：利用時間を切り替えて、全プランの中身と金額を1画面で比べる */
function Switcher({ go, initial }: { go: Go; initial: DurationId }) {
  const [duration, setDuration] = useState<DurationId>(initial)
  const d = durationOf(duration)
  return (
    <div className="price-mobile">
      <div className="price-switch" role="radiogroup" aria-label="料金を比べる利用時間">
        {DURATIONS.map((x) => (
          <label key={x.id} className="pick duration">
            <input type="radio" className="vh" name="price-duration" value={x.id} checked={x.id === duration} onChange={() => setDuration(x.id)} />
            <span className="duration-label">{x.label}</span>
          </label>
        ))}
      </div>
      <p className="price-due">返却は{d.due}</p>
      <ul className="price-plans">
        {PLANS.map((p) => {
          const price = p.prices[duration]
          const body = (
            <>
              <span className="price-name">{p.name}{p.months && <small>{p.months.label}</small>}</span>
              <span className="price-items"><ItemNames items={p.items} /></span>
              {price === null ? <span className="plan-none">設定なし</span> : <Yen value={price} />}
            </>
          )
          return (
            <li key={p.id}>
              {price === null ? (
                <div className="price-row" data-off>{body}</div>
              ) : (
                <button type="button" className="price-row" onClick={() => goPlan(go, p, duration)}>
                  {body}
                  <span className="vh">この内容で空きを見る</span>
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <h3>単品</h3>
      {duration === 'n1' ? (
        <p className="why">単品に1泊2日の設定はありません。1dayまで選べます。</p>
      ) : (
        <ul className="price-singles">
          {SINGLE_IDS.map((i) => (
            <li key={i}>
              <button type="button" className="price-single" onClick={() => goSingle(go, i, duration)}>
                <Garment art={ITEMS[i].art} />
                <span>{ITEMS[i].singleName}</span>
                <Yen value={SINGLE_PRICES[i][duration]!} />
                <span className="vh">この内容で空きを見る</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** PC：全プラン × 全利用時間の一覧表 */
function Table({ go }: { go: Go }) {
  const cell = (label: string, d: DurationId, price: number | null, onClick: () => void) => (
    <td key={d}>
      {price === null ? (
        <span className="plan-none">設定なし</span>
      ) : (
        <button type="button" className="price-cell" onClick={onClick} aria-label={`${label} ${durationOf(d).label} ${yen(price)}。この内容で空きを見る`}>
          <Yen value={price} />
        </button>
      )}
    </td>
  )
  return (
    <div className="price-table">
      <table>
        <caption>セットの料金。金額を選ぶと、その内容で空きを確認できます。</caption>
        <thead>
          <tr>
            <th scope="col">プラン</th>
            {DURATIONS.map((d) => <th key={d.id} scope="col">{d.label}<small>{d.due}</small></th>)}
          </tr>
        </thead>
        <tbody>
          {PLANS.map((p) => (
            <tr key={p.id}>
              <th scope="row">
                <span className="price-name">{p.name}{p.months && <small>{p.months.label}</small>}</span>
                <GarmentRow items={p.items} />
                <span className="price-items"><ItemNames items={p.items} /></span>
              </th>
              {DURATIONS.map((d) => cell(p.name, d.id, p.prices[d.id], () => goPlan(go, p, d.id)))}
            </tr>
          ))}
        </tbody>
      </table>
      <table className="price-table-single">
        <caption>単品の料金。1品目から借りられ、複数選ぶと合算になります。</caption>
        <thead>
          <tr>
            <th scope="col">品目</th>
            {DURATIONS.map((d) => <th key={d.id} scope="col">{d.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {SINGLE_IDS.map((i) => (
            <tr key={i}>
              <th scope="row"><Garment art={ITEMS[i].art} /><span>{ITEMS[i].singleName}</span></th>
              {DURATIONS.map((d) =>
                cell(ITEMS[i].singleName, d.id, SINGLE_PRICES[i][d.id], () => goSingle(go, i, d.id)),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
