import { useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router'
import type { Draft } from '../domain/order'
import { useNow } from '../state/clock'
import { carryOver, useDraft } from '../state/draft'
import { useReservations } from '../state/reservations'

/**
 * ホームやヘッダーから予約を始める。
 * 下書きがすでに確定済みなら、日付と利用時間だけ引き継いだ新しい下書きとして見せ、その内容で始める。
 * （前の予約の時刻や商品をホームに出したまま、押すと消える、という食い違いを防ぐ）
 */
export function useBegin() {
  const { draft: raw, patch, reset } = useDraft()
  const { list } = useReservations()
  const now = useNow()
  const navigate = useNavigate()
  const placed = list.some((r) => r.draftKey === raw.key)
  const draft = useMemo<Draft>(
    () => (placed ? { ...raw, ...carryOver(raw, now), time: null, mode: 'plan', planId: null, items: [] } : raw),
    [placed, raw, now],
  )
  const set = useCallback(
    (p: Partial<Draft>) => (placed ? reset({ ...carryOver(raw, now), ...p }) : patch(p)),
    [placed, raw, now, patch, reset],
  )
  /** 確定済みなら新しい下書きに切り替える。リンクの onClick にも使う */
  const renew = useCallback(() => {
    if (placed) reset(carryOver(raw, now))
  }, [placed, raw, now, reset])
  const go = useCallback(
    (p: Partial<Draft> = {}) => {
      if (Object.keys(p).length > 0) set(p)
      else renew()
      navigate('/reserve')
    },
    [set, renew, navigate],
  )
  return { draft, set, go, renew }
}
