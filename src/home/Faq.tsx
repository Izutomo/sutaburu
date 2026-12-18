import { EXTENSION, LATE_PICKUP_NOTE } from '../config/catalog'
import { SCHEDULE } from '../config/schedule'
import { clock } from '../domain/time'

const HOURS = `${clock(SCHEDULE.openMinutes)}〜${clock(SCHEDULE.closeMinutes)}`
const RETURN = clock(SCHEDULE.dayReturnMinutes)
const QA: { q: string; a: string[] }[] = [
  {
    q: '当日でも予約できますか？',
    a: [
      '前日までの予約が基本ですが、当日も在庫があれば追加料金なしで借りられます。',
      `窓口の営業時間は、いまのところ平日${HOURS}の想定です。受取は${SCHEDULE.slotMinutes}分刻みで選べます。`,
    ],
  },
  {
    q: 'サイズはどう選べばいいですか？',
    a: [
      'シャツ・ジャケット・ベストは、メンズ型がS〜LL、レディース型が7〜13号です。革靴は25.0〜28.0cm、パンプスは22.5〜24.5cmがあります。ネクタイとベルトはサイズを選びません。',
      'レディース型では、パンツをスカートに、革靴をパンプスに、同じ料金で替えられます。実寸の一覧は準備中です。',
    ],
  },
  { q: '学生証は必要ですか？', a: ['受取のときに、学生証で本人確認をします。予約票と一緒に窓口で見せてください。'] },
  {
    q: 'いつまでに返せばいいですか？',
    a: [
      '3時間・5時間は、実際に受け取った時刻から数えます。予約のときに出るのは、受取予定時刻から計算した「返却予定」です。',
      LATE_PICKUP_NOTE,
      `1dayは受取当日の${RETURN}、1泊2日は翌日の${RETURN}までです。翌日が休業日の場合、1泊2日は選べません。`,
    ],
  },
  { q: '返却が遅れそうなときは？', a: [`延長料金で、返却を遅らせられるようにする予定です。${EXTENSION.hourly}${EXTENSION.daily}`, EXTENSION.undecided] },
  {
    q: '服はどのくらいの頻度で洗いますか？',
    a: [
      'シャツ・パンツ・スカートは貸し出すたびに、ジャケットは3回着用したときか、洗濯後に最初に貸し出してから1か月以内の、どちらか早いほうで洗濯する計画です。',
    ],
  },
]

export const Faq = () => (
  <section className="faq" id="faq" tabIndex={-1} aria-labelledby="faq-h">
    <h2 id="faq-h">よくある質問</h2>
    <div className="faq-list">
      {QA.map(({ q, a }) => (
        <details key={q}>
          <summary><span>{q}</span></summary>
          <div>{a.map((t) => <p key={t}>{t}</p>)}</div>
        </details>
      ))}
    </div>
  </section>
)
