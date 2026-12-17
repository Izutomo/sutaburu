import { Fragment, type ReactNode } from 'react'
import { GARMENTS } from '../art/garments'
import type { ArtId, ItemId } from '../config/catalog'
import { ITEMS } from '../config/catalog'

/** 金額。数字だけをロゴの傾きに合わせた書体で見せる */
export const Yen = ({ value, className = '' }: { value: number; className?: string }) => (
  <span className={`yen ${className}`}>
    <span className="num">{value.toLocaleString('ja-JP')}</span>
    <span className="yen-unit">円</span>
  </span>
)

export const Garment = ({ art, className = '' }: { art: ArtId | string; className?: string }) => (
  <svg
    className={`garment ${className}`}
    viewBox="0 0 120 120"
    aria-hidden="true"
    focusable="false"
    dangerouslySetInnerHTML={{ __html: GARMENTS[art as ArtId] ?? '' }}
  />
)

export const GarmentRow = ({ items, className = '' }: { items: readonly ItemId[]; className?: string }) => (
  <span className={`garment-row ${className}`} aria-hidden="true">
    {items.map((i) => (
      <Garment key={i} art={ITEMS[i].art} />
    ))}
  </span>
)

/** 「、」のあとの空きを詰める。見出し専用 */
export const Tight = ({ children }: { children: string }) => (
  <>
    {children.split('、').map((part, i, all) => (
      <Fragment key={i}>
        {part}
        {i < all.length - 1 && <span className="kern">、</span>}
      </Fragment>
    ))}
  </>
)

/** 語の途中で折り返さないよう、「。」と「|」の位置でまとまりを作る（「|」は表示しない） */
export const Phrases = ({ children }: { children: string }) => (
  <>
    {children.match(/[^。|]+。?/g)?.map((t, i) => (
      <span key={i} className="phrase">{t}</span>
    ))}
  </>
)

/** 「シャツ、ジャケット、…」。品目名の途中では折り返さない */
export const ItemNames = ({ items }: { items: readonly ItemId[] }) => (
  <>
    {items.map((i, n) => (
      <span key={i} className="phrase">{ITEMS[i].name}{n < items.length - 1 && '、'}</span>
    ))}
  </>
)

export const ErrorText = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p className="error-text" id={id}>
    {children}
  </p>
)

/** 入力欄の見出し。不備があるときはすぐ下に理由を出し、見出しの説明として読み上げにも渡す */
export const FieldHead = ({ id, error, children }: { id: string; error?: string | undefined; children: ReactNode }) => (
  <>
    <h2 id={`${id}-h`} tabIndex={-1} aria-describedby={error ? `${id}-e` : undefined}>{children}</h2>
    {error && <ErrorText id={`${id}-e`}>{error}</ErrorText>}
  </>
)
