import { useId } from 'react'
import { ITEMS, type SingleId } from '../config/catalog'
import { CUTS, STOCK_GROUPS } from '../config/inventory'
import { ErrorText, FieldHead, Garment, Yen } from '../components/bits'
import { alternatives, chosenSku, groupsFor, needsCut, shortageMessage, shortages, withSize, type Alternative, type Draft } from '../domain/order'
import { planOf, productItems, stockItems } from '../domain/pricing'
import { durationOf, returnMoment } from '../domain/schedule'
import { remaining, SKUS } from '../domain/stock'
import { clock, longDate, shortDate, yen } from '../domain/time'
import { issuesOf, type Order } from './useOrder'

export function SizeField({ order, showMissing }: { order: Order; showMissing: boolean }) {
  const { draft, patch, product, step2 } = order
  const group = useId()
  if (!product) return null
  const items = stockItems(productItems(product))
  const cutAsked = needsCut(items)
  const cutError = showMissing ? issuesOf(step2, 'cut')[0]?.message : undefined
  // 選ぶものに合わせて、何を目安にするかを案内する
  const sized = items.filter((i) => STOCK_GROUPS.some((g) => g.item === i && g.cut !== null))
  const help = sized.length === 0
    ? 'どれもフリーサイズなので、選ぶものはありません。'
    : `ふだん${sized.every((i) => i === 'shoes') ? '履いている靴' : '着ている服'}の表示サイズを目安に選んでください。実寸の一覧は準備中です。`
  return (
    <>
      {cutAsked && (
        <section className="field" id="cut" aria-labelledby="cut-h">
          <FieldHead id="cut" error={cutError}>服の型</FieldHead>
          <p className="field-help">着たいシルエットを選んでください。あとから変えても、選んだサイズは残ります。</p>
          <div className="cuts" role="radiogroup" aria-labelledby="cut-h">
            {CUTS.map((c) => (
              <label key={c.id} className="pick cut">
                <input
                  type="radio"
                  className="vh"
                  name={`${group}-cut`}
                  value={c.id}
                  checked={draft.cut === c.id}
                  onChange={() => patch({ cut: c.id })}
                />
                <b>{c.label}</b>
                <span>{c.sizes}</span>
              </label>
            ))}
          </div>
        </section>
      )}
      <section className="field" id="sizes" aria-labelledby="sizes-h">
        <h2 id="sizes-h" tabIndex={-1}>サイズ</h2>
        <p className="field-help">{help}</p>
        {cutAsked && draft.cut === null ? (
          <p className="why">服の型を選ぶと、サイズが表示されます。</p>
        ) : (
          <ul className="size-list">
            {items.map((i) => (
              <SizeRow key={i} item={i} items={items} order={order} showMissing={showMissing} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function SizeRow({ item, items, order, showMissing }: { item: SingleId; items: readonly SingleId[]; order: Order; showMissing: boolean }) {
  const { draft, patch, holds, step2 } = order
  const name = useId()
  const groups = groupsFor(item, items, draft.cut)
  const sku = chosenSku(draft, item, items)
  const back = returnMoment(draft.date!, draft.time!, draft.duration).date
  const left = (id: string) => remaining(id, draft.date!, back, holds)
  const oneSize = groups.length === 1 && groups[0]!.cut === null
  const error = showMissing ? issuesOf(step2, `size-${item}`)[0]?.message : undefined
  const label = groups.map((g) => g.name).join('・')
  return (
    <li className="size-row" id={`size-${item}`}>
      <Garment art={sku?.group.art ?? groups[0]?.art ?? ITEMS[item].art} />
      <div className="size-body">
        <h3 tabIndex={-1} aria-describedby={error ? `size-${item}-e` : undefined}>{label}{item === 'shoes' && <small>単位はcm</small>}</h3>
        {error && <ErrorText id={`size-${item}-e`}>{error}</ErrorText>}
        {oneSize ? (
          <p className={left(sku!.id) > 0 ? 'size-free' : 'size-free is-off'}>
            フリーサイズ <span>{left(sku!.id) > 0 ? `残り${left(sku!.id)}` : '空きなし'}</span>
          </p>
        ) : (
          groups.map((g) => (
            <div key={g.id} className="size-group">
              {groups.length > 1 && <p className="size-group-name">{g.name}</p>}
              <div className="sizes" role="radiogroup" aria-label={`${g.name}のサイズ`}>
                {SKUS.filter((s) => s.group.id === g.id).map((s) => {
                  const n = left(s.id)
                  return (
                    <label key={s.id} className="pick size" data-empty={n <= 0 || undefined}>
                      <input
                        type="radio"
                        className="vh"
                        name={name}
                        value={s.id}
                        checked={sku?.id === s.id}
                        onChange={() => patch((d) => withSize(d, item, items, s.id))}
                      />
                      <span className="size-name">{s.size.replace('cm', '')}</span>
                      <span className="size-left">{n > 0 ? `残り${n}` : '空きなし'}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          ))
        )}
        {groups.length > 1 && <p className="size-same">どちらを選んでも同じ料金です。</p>}
      </div>
    </li>
  )
}

/** 全品が揃うかの判定と、足りないときの代わりの案 */
export function StockResult({ order, onNotice }: { order: Order; onNotice: (t: string) => void }) {
  const { draft, patch, lines, now, holds, step2 } = order
  const short = shortages(lines)
  if (short.length === 0) {
    if (step2.length > 0) return null
    return (
      <div className="stock stock-ok" role="status" id="stock-ok" tabIndex={-1}>
        <p><b>すべて空いています</b>{longDate(draft.date!)} {clock(draft.time!)}の受取で用意できる在庫があります。</p>
      </div>
    )
  }
  const alts = alternatives(draft, now, holds)
  const apply = (a: Alternative) => {
    // 押したボタンは消えるので、結果の表示へフォーカスを移す
    requestAnimationFrame(() => document.getElementById('stock-ok')?.focus({ preventScroll: true }))
    if (a.kind === 'date') {
      patch({ date: a.date, time: a.time })
      onNotice(`受取を${shortDate(a.date)} ${clock(a.time)}に変えました。`)
    } else {
      patch((d) => {
        const next: Draft = a.product.kind === 'plan'
          ? { ...d, mode: 'plan', planId: a.product.planId, duration: a.duration }
          : { ...d, mode: 'single', items: a.product.items, duration: a.duration }
        // 品目が減って型を尋ねなくなる場合も、選び済みのサイズを引き継ぐ
        const before = stockItems(productItems(d.mode === 'plan' ? { kind: 'plan', planId: d.planId! } : { kind: 'single', items: d.items }))
        const after = stockItems(productItems(a.product))
        return after.reduce((acc, i) => {
          const s = chosenSku(d, i, before)
          return s ? withSize(acc, i, after, s.id) : acc
        }, next)
      })
      onNotice('借りる内容を変えました。')
    }
  }
  return (
    <div className="stock stock-ng" id="stock" role="alert">
      <h2 tabIndex={-1}>
        {short.map((l) => {
          const [name, rest] = shortageMessage(l.sku).split(/(?<=が)/)
          return <span key={l.sku.id} className="line"><span className="phrase">{name}</span><span className="phrase">{rest}</span></span>
        })}
      </h2>
      <p>サイズを自動で変えることはありません。ほかのサイズにする場合は、上で選び直してください。</p>
      {alts.length > 0 && (
        <ul className="alts">
          {alts.map((a, i) => (
            <li key={i}>
              <button type="button" className="alt" onClick={() => apply(a)}>
                <span className="alt-main">
                  {a.kind === 'date' ? (
                    <><b><span className="phrase">{shortDate(a.date)} {clock(a.time)}に</span><span className="phrase">受け取る</span></b>同じサイズがすべて空いています</>
                  ) : (
                    <>
                      <b>
                        {a.without.map((w) => ITEMS[w].name).join('・')}なしで、
                        {a.product.kind === 'plan' ? planOf(a.product.planId).name : '残りを単品で'}
                      </b>
                      {a.duration !== draft.duration && `利用時間は${durationOf(a.duration).label}に変わります（${durationOf(a.duration).due}）`}
                      {a.duration === draft.duration && (a.diff === 0 ? '料金は同じです' : `いまより${yen(Math.abs(a.diff))}${a.diff < 0 ? '安い' : '高い'}`)}
                    </>
                  )}
                </span>
                <Yen value={a.total} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
