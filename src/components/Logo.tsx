import { useState } from 'react'
import { BRAND } from '../config/brand'

/** ロゴ。画像を読み込めないときは太字の「スタブル！」を出す */
export function Logo({ className = '' }: { className?: string }) {
  const [failed, setFailed] = useState(false)
  const { src, width, height, alt } = BRAND.logo
  if (failed) return <span className={`logo-text ${className}`}>{BRAND.name.slice(0, -1)}<i>！</i></span>
  return (
    <img className={`logo ${className}`} src={src} width={width} height={height} alt={alt} onError={() => setFailed(true)} />
  )
}
