import { useId } from 'react'
import { DURATIONS, type DurationId } from '../config/catalog'
import { SCHEDULE } from '../config/schedule'
import { checkDate, checkDuration, checkSlot, returnMoment, SLOTS } from '../domain/schedule'
import { clock, type Moment } from '../domain/time'

/** 利用時間。その日に返せないものは、理由を添えて選べなくする */
export function DurationField({
  value, onChange, date, now, compact = false, name,
}: {
  value: DurationId
  onChange: (d: DurationId) => void
  date: string | null
  now: Moment
  compact?: boolean
  name?: string
}) {
  const auto = useId()
  const group = name ?? auto
  const rows = DURATIONS.map((d) => ({ d, check: date ? checkDuration(d.id, date, null, now) : ({ ok: true } as const) }))
  const reasons = rows.flatMap((r) => (r.check.ok ? [] : [{ id: r.d.id, label: r.d.label, reason: r.check.reason }]))
  return (
    <>
      <div className={`durations${compact ? ' durations-compact' : ''}`} role="radiogroup" aria-label="利用時間">
        {rows.map(({ d, check }) => (
          <label key={d.id} className="pick duration" data-off={!check.ok || undefined}>
            <input
              type="radio"
              className="vh"
              name={group}
              value={d.id}
              checked={value === d.id}
              disabled={!check.ok}
              onChange={() => onChange(d.id)}
            />
            <span className="duration-label">{d.label}</span>
            {!compact && <span className="duration-due">{check.ok ? d.due : '選べません'}</span>}
          </label>
        ))}
      </div>
      {reasons.map((r) => (
        <p key={r.id} className="why">{r.reason}。</p>
      ))}
    </>
  )
}

/** 受取予定時刻。枠ごとに返却予定も見せる */
export function TimeField({
  date, duration, value, onChange, now, onSwitchDuration, error,
}: {
  date: string | null
  duration: DurationId
  error: string | undefined
  value: number | null
  onChange: (t: number) => void
  now: Moment
  onSwitchDuration: (d: DurationId) => void
}) {
  if (!date || !checkDate(date, now).ok) return <p className="why">先に受取日を選んでください。</p>
  const rows = SLOTS.map((t) => ({ t, check: checkSlot(date, t, duration, now) }))
  const available = checkDuration(duration, date, null, now).ok ? rows.filter((r) => r.check.ok) : []
  const invalidTime = value !== null && !available.some((r) => r.t === value)
  const late = rows.find((r) => !r.check.ok && r.check.code === 'late')
  const d = DURATIONS.find((x) => x.id === duration)!
  const dayOk = late && checkDuration('d1', date, late.t, now).ok
  return (
    <>
      <select
        className="pickup-time"
        aria-labelledby="time-h"
        aria-describedby={error ? 'time-e time-help' : 'time-help'}
        aria-invalid={error ? true : undefined}
        value={value ?? ''}
        disabled={!available.length}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      >
        <option value="" disabled>
          {available.length ? `時刻を選択（${SCHEDULE.slotMinutes}分刻み）` : '選べる時刻がありません'}
        </option>
        {invalidTime && <option value={value} disabled>{clock(value)} は選べません</option>}
        {available.map(({ t }) => (
          <option key={t} value={t}>
            {clock(t)} 受取 → {d.nights ? '翌日' : ''}{clock(returnMoment(date, t, duration).minutes)} 返却
          </option>
        ))}
      </select>
      {late && (
        <p className="why">
          {clock(late.t)}以降の受取は、{d.label}だと返却が{clock(SCHEDULE.closeMinutes)}を過ぎるため選べません。
          {dayOk && (
            <button type="button" className="link-btn" onClick={() => onSwitchDuration('d1')}>
              1day（当日{clock(SCHEDULE.dayReturnMinutes)}まで）に変える
            </button>
          )}
        </p>
      )}
    </>
  )
}
