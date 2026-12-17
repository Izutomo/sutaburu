import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DURATIONS, PLANS, SINGLE_IDS } from '../config/catalog'
import { DEMO_RENTERS } from '../config/brand'
import type { Draft } from '../domain/order'
import { checkDate, earliestSlot, nextDateFor } from '../domain/schedule'
import { isDate, type Moment } from '../domain/time'
import { readNow } from './clock'

/** 予約の下書き。ページを移動しても、再読み込みしても、同じタブなら残る */
const KEY = 'staburu:draft:v1'

const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function emptyDraft(): Draft {
  return {
    key: newKey(),
    // 今から借りられるいちばん早い日（遅い時刻なら次の営業日）
    date: nextDateFor('h3', readNow())?.date ?? null,
    autoDate: true,
    time: null,
    duration: 'h3',
    mode: 'plan',
    planId: null,
    items: [],
    cut: null,
    sizes: {},
    renterId: DEMO_RENTERS[0].id,
  }
}

/** 保存データや過去の予約の控えを、今のマスタで使える形に直す */
export function normalizeDraft(v: unknown): Draft | null {
  const d = v as Partial<Draft> | null
  if (!d || typeof d !== 'object' || typeof d.key !== 'string') return null
  const base = emptyDraft()
  const planId = PLANS.some((p) => p.id === d.planId) ? d.planId! : null
  return {
    key: d.key,
    // 利用者が選んだ日が過ぎていても勝手に変えず、画面側で理由を出す
    date: isDate(d.date) ? d.date : base.date,
    autoDate: isDate(d.date) ? d.autoDate === true : true,
    time: typeof d.time === 'number' ? d.time : null,
    duration: DURATIONS.some((x) => x.id === d.duration) ? d.duration! : base.duration,
    mode: d.mode === 'single' ? 'single' : 'plan',
    planId,
    items: Array.isArray(d.items) ? SINGLE_IDS.filter((i) => d.items!.includes(i)) : [],
    cut: d.cut === 'mens' || d.cut === 'ladies' ? d.cut : null,
    sizes:
      d.sizes && typeof d.sizes === 'object'
        ? Object.fromEntries(Object.entries(d.sizes).filter(([, s]) => typeof s === 'string'))
        : {},
    renterId: DEMO_RENTERS.some((r) => r.id === d.renterId) ? d.renterId! : base.renterId,
  }
}

function restore(): Draft | null {
  try {
    return normalizeDraft(JSON.parse(sessionStorage.getItem(KEY) ?? 'null'))
  } catch {
    return null
  }
}

/** 自動で入れた受取日が古くなったときの、次に借りられる日。利用者が選んだ日は動かさない */
export const freshDate = (d: Draft, now: Moment): string | null =>
  d.autoDate && d.date !== null && earliestSlot(d.date, d.duration, now) === null
    ? (nextDateFor(d.duration, now)?.date ?? d.date)
    : d.date

interface DraftApi {
  draft: Draft
  patch: (p: Partial<Draft> | ((d: Draft) => Draft)) => void
  reset: (from?: Partial<Draft>) => void
}
const Ctx = createContext<DraftApi | null>(null)

export function DraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<Draft>(() => restore() ?? emptyDraft())
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(draft))
    } catch {
      /* 保存できなくても、ページを閉じるまでは保持される */
    }
  }, [draft])
  const patch = useCallback<DraftApi['patch']>(
    (p) =>
      setDraft((d) => {
        const next = typeof p === 'function' ? p(d) : { ...d, ...p }
        const touchedDate = next.date !== d.date || next.time !== d.time || (typeof p === 'object' && 'date' in p && !('autoDate' in p))
        // 利用者名のほかが変われば別の内容なので、二重予約を防ぐ鍵も新しくする
        const sameOrder = (Object.keys(next) as (keyof Draft)[]).every(
          (k) => k === 'renterId' || k === 'autoDate' || next[k] === d[k],
        )
        return {
          ...next,
          autoDate: typeof p === 'object' && 'autoDate' in p ? next.autoDate : next.autoDate && !touchedDate,
          key: sameOrder ? next.key : newKey(),
        }
      }),
    [],
  )
  const reset = useCallback<DraftApi['reset']>((from) => setDraft({ ...emptyDraft(), ...from, key: newKey() }), [])
  const api = useMemo(() => ({ draft, patch, reset }), [draft, patch, reset])
  return <Ctx value={api}>{children}</Ctx>
}

export function useDraft(): DraftApi {
  const api = use(Ctx)
  if (!api) throw new Error('DraftProvider の中で使ってください')
  return api
}

/** 開いたまま時間がたったとき、自動で入れた受取日を次に借りられる日へ進める */
export function useFreshDate(now: Moment) {
  const { draft, patch } = useDraft()
  const date = freshDate(draft, now)
  useEffect(() => {
    if (date !== draft.date) patch({ date, autoDate: true })
  }, [date, draft.date, patch])
}

/** 確定済みの下書きから新しく始めるときに引き継ぐ、日付と利用時間 */
export function carryOver(d: Draft, now: Moment): Pick<Draft, 'date' | 'duration' | 'autoDate'> {
  const ok = d.date !== null && checkDate(d.date, now).ok
  return {
    date: ok ? d.date : (nextDateFor(d.duration, now)?.date ?? null),
    autoDate: ok ? d.autoDate : true,
    duration: d.duration,
  }
}
