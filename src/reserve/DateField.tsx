import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { SCHEDULE } from '../config/schedule'
import { checkDate, upcomingDates } from '../domain/schedule'
import { addDays, dayOf, longDate, monthOf, shortDate, weekday, weekdayName, yearOf, type Moment } from '../domain/time'

interface Props {
  value: string | null
  onChange: (date: string) => void
  now: Moment
  /** 先に並べる営業日の数 */
  quick?: number
  describedBy?: string
}

/** 近い営業日はワンタップ、先の日付はカレンダーから */
export function DateField({ value, onChange, now, quick = 4, describedBy }: Props) {
  const id = useId()
  const near = useMemo(() => upcomingDates(now, quick), [now, quick])
  const far = value !== null && !near.includes(value)
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <div
      className="date-field"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        setOpen(false)
        toggle.current?.focus()
      }}
    >
      <div className="date-quick" role="group" aria-label="近い営業日" aria-describedby={describedBy}>
        {near.map((d) => (
          <button key={d} type="button" className="pick date-chip" aria-pressed={d === value} onClick={() => onChange(d)}>
            <span className="date-chip-week">{d === now.date ? '今日' : `${weekdayName(d)}曜`}</span>
            <span className="num">{monthOf(d)}/{dayOf(d)}</span>
            <span className="vh">（{weekdayName(d)}）</span>
          </button>
        ))}
        <button
          ref={toggle}
          type="button"
          className={`pick date-chip date-other${far ? ' is-far' : ''}`}
          aria-expanded={open}
          aria-controls={`${id}-cal`}
          onClick={() => setOpen((o) => !o)}
        >
          {far ? (
            <>
              <span className="date-chip-week">{weekdayName(value)}曜</span>
              <span className="num">{monthOf(value)}/{dayOf(value)}</span>
              <span className="vh">を選択中。カレンダーを{open ? '閉じる' : '開く'}</span>
            </>
          ) : (
            <span className="date-other-text">ほかの日</span>
          )}
        </button>
      </div>
      <div id={`${id}-cal`} hidden={!open}>
        {open && (
          <Calendar
            value={value}
            now={now}
            onPick={(d) => {
              onChange(d)
              setOpen(false)
              toggle.current?.focus()
            }}
          />
        )}
      </div>
    </div>
  )
}

const firstOf = (date: string) => `${date.slice(0, 7)}-01`
const shiftMonth = (first: string, n: number) => firstOf(addDays(first, n > 0 ? 32 : -1))

function Calendar({ value, now, onPick }: { value: string | null; now: Moment; onPick: (d: string) => void }) {
  const last = addDays(now.date, SCHEDULE.bookingWindowDays)
  const start = value && value >= now.date ? value : now.date
  const [month, setMonth] = useState(firstOf(start))
  const [cursor, setCursor] = useState(start)
  const [note, setNote] = useState('')
  const grid = useRef<HTMLTableElement>(null)
  const minMonth = firstOf(now.date)
  const maxMonth = firstOf(last)

  const lead = (weekday(month) + 6) % 7 // 月曜始まり
  const gridStart = addDays(month, -lead)
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(gridStart, w * 7 + i))).filter(
    (w) => w.some((d) => firstOf(d) === month),
  )

  const focusDay = (d: string) => {
    setCursor(d)
    setMonth(firstOf(d))
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${d}"]`)?.focus())
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = addDays(cursor, step)
    if (next >= now.date && next <= last) focusDay(next)
  }
  const go = (n: number) => {
    const m = shiftMonth(month, n)
    if (m < minMonth || m > maxMonth) return
    setMonth(m)
    setCursor(m < now.date ? now.date : m)
    setNote('')
  }
  return (
    <div className="calendar">
      <div className="calendar-head">
        <button type="button" className="calendar-nav" onClick={() => go(-1)} aria-disabled={month <= minMonth} aria-label="前の月">
          <Arrow dir="left" />
        </button>
        <p aria-live="polite"><span className="num">{yearOf(month)}</span>年<span className="num calendar-month">{monthOf(month)}</span>月</p>
        <button type="button" className="calendar-nav" onClick={() => go(1)} aria-disabled={month >= maxMonth} aria-label="次の月">
          <Arrow dir="right" />
        </button>
      </div>
      <table role="grid" aria-label="受取日のカレンダー" ref={grid} onKeyDown={onKeyDown}>
        <thead>
          <tr>{[...'月火水木金土日'].map((w) => <th key={w} scope="col">{w}</th>)}</tr>
        </thead>
        <tbody>
          {weeks.map((w) => (
            <tr key={w[0]}>
              {w.map((d) => {
                if (firstOf(d) !== month) return <td key={d} />
                const c = checkDate(d, now)
                return (
                  <td key={d} role="gridcell" aria-selected={d === value}>
                    <button
                      type="button"
                      data-day={d}
                      className="pick day"
                      tabIndex={d === cursor ? 0 : -1}
                      aria-disabled={!c.ok}
                      aria-pressed={d === value}
                      aria-label={`${longDate(d)}${c.ok ? '' : `、選べません。${c.reason}`}`}
                      onFocus={() => setCursor(d)}
                      onClick={() => (c.ok ? onPick(d) : setNote(`${shortDate(d)}は選べません。${c.reason}。`))}
                    >
                      <span className="num">{dayOf(d)}</span>
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="calendar-note" role="status">{note || '斜線の日は、土日・祝日などの休業日か、受付期間の外です。'}</p>
    </div>
  )
}

export const Arrow = ({ dir = 'right' }: { dir?: 'left' | 'right' }) => (
  <svg className="arrow" viewBox="0 0 24 24" aria-hidden="true" style={dir === 'left' ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M9 4h5l5 8-5 8H9l5-8z" fill="currentColor" />
  </svg>
)
