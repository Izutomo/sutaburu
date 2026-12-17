import { COUNTER } from '../config/brand'
import { Phrases } from '../components/bits'
import reserve from '../art/reserve.webp'
import pickup from '../art/pickup.webp'
import change from '../art/change.webp'
import giveback from '../art/giveback.webp'

const STEPS = [
  { art: reserve, title: 'スマホで予約', text: '日時と借りるものを|選ぶ。会員登録は|いりません。' },
  { art: pickup, title: '学生証を|見せて受取', text: `${COUNTER.desk}で|受け取ります。` },
  { art: change, title: '着替えて面接へ', text: '学内で着替えて、そのまま|面接や説明会へ。' },
  { art: giveback, title: '洗わずに返却', text: '同じ窓口へ、着たあとのまま|返します。' },
]

export const HowTo = () => (
  <section className="how" id="how" tabIndex={-1} aria-labelledby="how-h">
    <h2 id="how-h">借り方</h2>
    <p className="how-say">予約から返却まで、家に帰らずに。</p>
    <ol className="how-steps">
      {STEPS.map((s, i) => (
        <li key={s.title}>
          <img src={s.art} alt="" loading="lazy" width={720} height={540} />
          <div>
            <h3><span className="num">{i + 1}</span><span><Phrases>{s.title}</Phrases></span></h3>
            <p><Phrases>{s.text}</Phrases></p>
          </div>
        </li>
      ))}
    </ol>
  </section>
)
