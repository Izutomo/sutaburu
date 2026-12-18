import { useMemo } from 'react'
import { productOf, sizeIssues, sizeLines, timingIssues, type Draft, type Issue } from '../domain/order'
import { checkProduct, quote } from '../domain/pricing'
import { checkTiming, earliestSlot, returnMoment } from '../domain/schedule'
import { useNow } from '../state/clock'
import { useDraft } from '../state/draft'
import { useReservations } from '../state/reservations'

/** 下書きから、画面が必要とする計算結果をまとめて出す */
export function useOrder() {
  const { draft, patch, reset } = useDraft()
  const now = useNow()
  const { list } = useReservations()
  return useMemo(() => {
    const product = productOf(draft)
    // 受取時刻が未定でも、今日の残りがすべて14時以降なら適用料金を表示する。
    const priceTime = draft.time ?? (draft.date ? earliestSlot(draft.date, draft.duration, now) : null)
    const timingOk =
      draft.date !== null && draft.time !== null && checkTiming(draft.date, draft.time, draft.duration, now).ok
    return {
      draft,
      patch,
      reset,
      now,
      holds: list,
      product,
      priceTime,
      // 選べない組み合わせ（期間外のクールビズなど）では金額を出さない
      quote: product && checkProduct(product, draft.duration, draft.date).ok ? quote(product, draft.duration, priceTime) : null,
      back: timingOk ? returnMoment(draft.date!, draft.time!, draft.duration) : null,
      step1: timingIssues(draft, now),
      step2: sizeIssues(draft, list),
      lines: sizeLines(draft, list),
      placed: list.find((r) => r.draftKey === draft.key) ?? null,
    }
  }, [draft, patch, reset, now, list])
}
export type Order = ReturnType<typeof useOrder>

export const issuesOf = (issues: readonly Issue[], prefix: string) => issues.filter((i) => i.field.startsWith(prefix))
export type Patch = (p: Partial<Draft> | ((d: Draft) => Draft)) => void
