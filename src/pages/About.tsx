import { useEffect } from 'react'
import { Link } from 'react-router'
import story from '../art/story.webp'
import { Logo } from '../components/Logo'
import { Tight } from '../components/bits'
import { BRAND, COUNTER } from '../config/brand'
import { useBegin } from '../home/useBegin'
import '../styles/about.css'

const survey = [
  { count: 30, answer: 'スーツが必要な日に困ったことがある' },
  { count: 6, answer: '服装の準備ができず、参加を見送ったり日程を変えたりした' },
  { count: 34, answer: '学内でスーツを借りられるなら、使ってみたい' },
]

const values = [
  { title: '安さ', text: 'オンライン面談なら上半身だけ。ネクタイを忘れたら、その一本だけ。借りる品目と時間に応じて料金が決まります。' },
  { title: 'スピード', text: '授業の合間に学内で受け取り、その場で着替えて面接へ。在庫があれば、当日も追加料金なしで申し込める仕組みです。' },
  { title: '気軽さ', text: 'スマホで品目とサイズを選び、着たあとは洗わずに窓口へ。返却後のクリーニングは私たちが手配します。' },
]

export function About() {
  const { renew } = useBegin()
  useEffect(() => {
    document.title = `事業紹介｜${BRAND.name}`
  }, [])

  return (
    <article className="about">
      <header className="about-hero">
        <div>
          <p className="about-label">スタブル！について</p>
          <h1 tabIndex={-1}>面接は数時間。<br />スーツは一日中<span>？</span></h1>
          <p className="about-lead">授業には、好きな服で。面接には、スーツで。<br />スタブル！は、就活スーツを必要な時間だけ借りられる学内レンタルの構想です。</p>
        </div>
        <div className="about-photo">
          <img src={story} alt="キャンパスで私服の学生が紺のスーツを手に取る様子" fetchPriority="high" />
        </div>
      </header>

      <section className="about-section about-split">
        <div>
          <p className="about-label" lang="en">Our story</p>
          <h2>好きな服で、<br />大学に行きたい。</h2>
        </div>
        <div className="about-copy">
          <p>高校を卒業して、制服から解放された。大学では毎朝、何を着ていくかを自分で決められる。それが楽しみでした。</p>
          <p>ところが、塾講師のアルバイトに、就活のオンライン面談、インターンシップ。スーツが必要な日が増えていきました。午後に面接がひとつあるだけで、朝からスーツで過ごすか、大学まで一式を持ち歩くことになります。</p>
          <p>「面接の前に大学でスーツを借りて、終わったらまた好きな服に戻れたら」。そんな学生の実感から、スタブル！の構想が生まれました。</p>
        </div>
      </section>

      <section className="about-section about-survey">
        <p className="about-label" lang="en">Student voices</p>
        <h2>学内の47人に聞きました。</h2>
        <ul>
          {survey.map(({ count, answer }) => (
            <li key={answer}>
              <div><strong className="num">{Math.round(count / 47 * 100)}<span>%</span></strong><b>{count}人</b></div>
              <p>{answer}</p>
            </li>
          ))}
        </ul>
        <p className="about-source">学内アンケート（2026年12月11日〜16日、回答47人）。回答者の74%が2回生で、70%が就活を始める前の学生です。</p>
      </section>

      <section className="about-section about-purpose" aria-label="ミッション・ビジョン・バリュー">
        <div className="about-principle">
          <h2 lang="en">Mission</h2>
          <p>服装の準備が理由で、<br />就活の機会を逃す学生をなくす。</p>
        </div>
        <div className="about-principle">
          <h2 lang="en">Vision</h2>
          <p>スーツを持ち歩かなくても、<br />どのキャンパスからでも面接に行ける。</p>
        </div>
        <div className="about-principle">
          <h2 lang="en">Values</h2>
          <ul>
            {values.map(({ title, text }) => (
              <li key={title}><h3>{title}</h3><p>{text}</p></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="about-section about-split about-name">
        <Logo />
        <div className="about-copy">
          <h2>「スタブル！」の由来</h2>
          <p>英語の <b lang="en">suit</b> は、名詞なら「スーツ」、動詞なら「似合う」「都合がいい」。そこから生まれた <b lang="en">suitable</b> は「ふさわしい」という意味です。</p>
          <p>その場にふさわしい服を、自分の都合に合わせて着られるように。「スータブル」を親しみやすい4文字に縮めて、スタブル！と名付けました。</p>
        </div>
      </section>

      <section className="about-section about-split about-next">
        <div>
          <p className="about-label" lang="en">Next steps</p>
          <h2>授業から面接へ。<br />目標は<span className="num">10</span>分。</h2>
        </div>
        <div className="about-copy">
          <p>急な面談が決まっても、家に帰らず10分で面接に臨めることが目標です。私たちチーム西園寺は、{COUNTER.campus}をモデルに、予約の体験版を作りました。</p>
          <p>次は、就活中の学生に必要な品目やサイズを聞き、学内での受け渡しやクリーニングの条件を確かめます。大学・生協との提携やサービス開始日は未定です。</p>
        </div>
      </section>

      <section className="about-end">
        <h2>{BRAND.headline.map((line) => <span className="line" key={line}><Tight>{line}</Tight></span>)}</h2>
        <div>
          <Link className="btn" to="/reserve" onClick={renew}><span>予約を体験する</span></Link>
          <Link className="link-btn" to="/#pricing">料金を見る</Link>
        </div>
      </section>
    </article>
  )
}
