import { useSyncExternalStore } from 'react'
import { isDate, toJst, type Moment } from '../domain/time'

/**
 * 日本時間の現在時刻。体験版では時刻を固定でき、夜でも「当日の昼」を試せる。
 * URL の ?now=2026-12-18T11:10 か、フッターの「体験版の設定」で指定する。
 */
const KEY = 'staburu:demo-now'
const PATTERN = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/

export function parseMoment(v: string | null): Moment | null {
  const m = v ? PATTERN.exec(v) : null
  if (!m || !isDate(m[1])) return null
  const minutes = Number(m[2]) * 60 + Number(m[3])
  return minutes < 1440 ? { date: m[1], minutes } : null
}

const session = {
  get: () => {
    try {
      return sessionStorage.getItem(KEY)
    } catch {
      return null
    }
  },
  set: (v: string | null): boolean => {
    try {
      if (v) sessionStorage.setItem(KEY, v)
      else sessionStorage.removeItem(KEY)
      return true
    } catch {
      return false // 保存できなくても、開いている間は有効
    }
  },
}

const fromUrl = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('now')
if (parseMoment(fromUrl) && session.set(fromUrl)) {
  // 残しておくと、あとで設定を変えても再読み込みのたびに元へ戻ってしまう
  const url = new URL(location.href)
  url.searchParams.delete('now')
  history.replaceState(history.state, '', url)
}
let fixed: Moment | null = parseMoment(fromUrl) ?? parseMoment(session.get())

const listeners = new Set<() => void>()
let snapshot: Moment = fixed ?? toJst(Date.now())

function refresh() {
  const next = fixed ?? toJst(Date.now())
  if (next.date === snapshot.date && next.minutes === snapshot.minutes) return
  snapshot = next
  listeners.forEach((l) => l())
}

/** 確定・取消の瞬間に使う、その時点の時刻 */
export const readNow = (): Moment => {
  refresh()
  return snapshot
}

export function setFixedNow(value: string | null) {
  fixed = parseMoment(value)
  session.set(fixed ? value : null)
  refresh()
  listeners.forEach((l) => l())
}
export const isNowFixed = () => fixed !== null

let timer: ReturnType<typeof setInterval> | undefined
function subscribe(l: () => void) {
  listeners.add(l)
  if (!timer) {
    timer = setInterval(refresh, 15_000)
    document.addEventListener('visibilitychange', refresh)
  }
  return () => {
    listeners.delete(l)
    if (listeners.size === 0) {
      clearInterval(timer)
      timer = undefined
      document.removeEventListener('visibilitychange', refresh)
    }
  }
}
export const useNow = () => useSyncExternalStore(subscribe, () => snapshot)
