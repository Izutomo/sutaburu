import { useSyncExternalStore } from 'react'
import { canCancel, place, type Draft, type PlaceResult, type Reservation } from '../domain/order'
import { isDate } from '../domain/time'
import { readNow } from './clock'

/**
 * 体験版の予約データ。この端末の localStorage だけに置き、外部には送らない。
 * 使えない環境ではメモリに持ち、persistent=false を画面に伝える。
 * 本番では、この1ファイルを共有在庫を持つサーバーのAPIに置き換える。
 */
const KEY = 'staburu:reservations:v1'

interface Snapshot {
  list: readonly Reservation[]
  persistent: boolean
}

function storage(): Storage | null {
  try {
    const s = window.localStorage
    s.setItem('staburu:probe', '1')
    s.removeItem('staburu:probe')
    return s
  } catch {
    return null
  }
}

const isReservation = (v: unknown): v is Reservation => {
  const r = v as Reservation | null
  return (
    !!r && typeof r === 'object' && typeof r.id === 'string' && typeof r.number === 'string' &&
    (r.status === 'active' || r.status === 'cancelled') && isDate(r.pickupDate) && isDate(r.returnDate) && typeof r.pickupTime === 'number' && typeof r.returnTime === 'number' &&
    Array.isArray(r.skuIds) && Array.isArray(r.lines) && r.lines.every((l) => !!l && typeof l.name === 'string') &&
    typeof r.quote?.total === 'number' && !!r.draft
  )
}

function parse(raw: string | null): Reservation[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    return Array.isArray(v) ? v.filter(isReservation) : []
  } catch {
    return []
  }
}

let store = typeof window === 'undefined' ? null : storage()
let snapshot: Snapshot = { list: store ? parse(store.getItem(KEY)) : [], persistent: store !== null }
const listeners = new Set<() => void>()

function emit(next: Snapshot) {
  snapshot = next
  listeners.forEach((l) => l())
}

/** 保存先を読み直す（別タブで増えた予約を取りこぼさない） */
function reload(): readonly Reservation[] {
  if (!store) return snapshot.list
  emit({ list: parse(store.getItem(KEY)), persistent: true })
  return snapshot.list
}

function save(list: readonly Reservation[]) {
  if (store) {
    try {
      store.setItem(KEY, JSON.stringify(list))
    } catch {
      store = null
    }
  }
  emit({ list, persistent: store !== null })
}

/** 確定。直前に在庫を読み直し、同じ下書きからの連打は最初の予約を返す */
export function placeReservation(draft: Draft): PlaceResult {
  const list = reload()
  const result = place(draft, readNow(), list, Date.now())
  if (result.ok && !result.duplicate) save([...list, result.reservation])
  return result
}

/** 受取前なら取り消し、在庫を戻す */
export function cancelReservation(id: string): boolean {
  const list = reload()
  const target = list.find((r) => r.id === id)
  if (!target || !canCancel(target, readNow())) return false
  save(list.map((r) => (r.id === id ? { ...r, status: 'cancelled' as const, cancelledAt: Date.now() } : r)))
  return true
}

export const clearReservations = () => save([])

function subscribe(l: () => void) {
  listeners.add(l)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) reload()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

export const useReservations = () => useSyncExternalStore(subscribe, () => snapshot)
