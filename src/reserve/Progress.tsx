const STEPS = ['日時と商品', 'サイズと空き', '確認', '予約票'] as const

export function Progress({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <ol className="progress" aria-label={`予約の進み具合。全4段階の${step}段階目`}>
      {STEPS.map((label, i) => (
        <li key={label} className={i + 1 < step ? 'is-done' : ''} aria-current={i + 1 === step ? 'step' : undefined}>
          <span className="num">{i + 1}</span>
          <span className="progress-label">{label}</span>
        </li>
      ))}
    </ol>
  )
}
