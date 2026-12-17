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
  date, duration, value, onChange, now, onSwitchDuration,
}: {
  date: string | null
  duration: DurationId
  value: number | null
  onChange: (t: number) => void
  now: Moment
  onSwitchDuration: (d: DurationId) => void
}) {
  const group = useId()
  if (!date || !checkDate(date, now).ok) return <p className="why">先に受取日を選んでください。</p>
  const rows = SLOTS.map((t) => ({ t, check: checkSlot(date, t, duration, now) }))
  const past = rows.some((r) => !r.check.ok && r.check.code === 'past')
  const late = rows.find((r) => !r.check.ok && r.check.code === 'late')
  const d = DURATIONS.find((x) => x.id === duration)!
  const dayOk = late && checkDuration('d1', date, late.t, now).ok
  return (
    <>
      <div className="slots" role="radiogroup" aria-label="受取予定時刻">
        {rows.map(({ t, check }) => {
          const back = returnMoment(date, t, duration)
          return (
            <label key={t} className="pick slot" data-off={!check.ok || undefined}>
              <input
                type="radio"
                className="vh"
                name={group}
                value={t}
                checked={value === t}
                disabled={!check.ok}
                onChange={() => onChange(t)}
              />
              <span className="num slot-time">{clock(t)}</span>
              <span className="slot-back">
                {check.ok
                  ? `${d.nights ? '翌' : ''}${clock(back.minutes)}返却`
                  : check.code === 'past' ? '受付終了' : '返却不可'}
              </span>
            </label>
          )
        })}
      </div>
      {past && <p className="why">{clock(now.minutes)}より前の枠は、受付時刻を過ぎています。</p>}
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
