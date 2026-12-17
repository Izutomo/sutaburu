import { useRef, useState } from 'react'
import { fullDate, clock } from '../domain/time'
import { isNowFixed, setFixedNow, useNow } from '../state/clock'
import { clearReservations, useReservations } from '../state/reservations'
import { useDraft } from '../state/draft'

/** 発表や動作確認のための設定。夜でも「平日の昼」を試せる */
export function DemoSettings() {
  const now = useNow()
  const { list } = useReservations()
  const { reset } = useDraft()
  const [note, setNote] = useState('')
  const [asking, setAsking] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  return (
    <details className="demo-settings">
      <summary>体験版の設定</summary>
      <p>
        この画面の現在時刻は <b>{fullDate(now.date)} {clock(now.minutes)}</b>（日本時間{isNowFixed() ? '・固定中' : ''}）です。
      </p>
      <div>
        <label htmlFor="demo-now">現在時刻を固定して試す</label>
        <div className="demo-settings-row">
          <input id="demo-now" ref={input} type="datetime-local" />
          <button
            className="btn-line"
            type="button"
            onClick={() => {
              const v = input.current?.value
              if (!v) return setNote('日時を入力してください。')
              setFixedNow(v)
              reset()
              setNote('現在時刻を固定しました。選択中の内容は最初に戻しました。')
            }}
          >
            固定する
          </button>
          <button
            className="btn-line"
            type="button"
            onClick={() => {
              setFixedNow(null)
              reset()
              setNote('実際の時刻に戻しました。')
            }}
          >
            実際の時刻に戻す
          </button>
        </div>
      </div>
      {asking ? (
        <div className="demo-settings-row" role="group" aria-label="デモ予約を消す確認">
          <p>保存したデモ予約{list.length}件をすべて消しますか？</p>
          <button
            className="btn-line"
            type="button"
            onClick={() => {
              clearReservations()
              reset()
              setAsking(false)
              setNote('デモ予約をすべて消しました。')
            }}
          >
            すべて消す
          </button>
          <button className="btn-line" type="button" autoFocus onClick={() => setAsking(false)}>消さない</button>
        </div>
      ) : (
        <button className="btn-line" type="button" disabled={list.length === 0} onClick={() => setAsking(true)}>
          デモ予約をすべて消す（{list.length}件）
        </button>
      )}
      <p className="demo-settings-note" role="status">{note}</p>
    </details>
  )
}
