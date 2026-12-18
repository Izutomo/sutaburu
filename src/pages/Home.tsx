import { useEffect } from 'react'
import { Link } from 'react-router'
import { BRAND } from '../config/brand'
import { Phrases } from '../components/bits'
import { BottomBar } from '../components/Shell'
import { Logo } from '../components/Logo'
import { Faq } from '../home/Faq'
import { BarAnswer, Hero } from '../home/Hero'
import { HowTo } from '../home/HowTo'
import { Pricing } from '../home/Pricing'
import { useBegin } from '../home/useBegin'
import { UseCases } from '../home/UseCases'
import { useNow } from '../state/clock'
import { useFreshDate } from '../state/draft'

export function Home() {
  const { draft, set, go } = useBegin()
  const now = useNow()
  useFreshDate(now)
  useEffect(() => {
    document.title = `${BRAND.name}｜学内スーツレンタル`
  }, [])
  return (
    <div className="home">
      <Hero draft={draft} set={set} go={() => go()} now={now} />
      <BottomBar label="空き状況の確認">
        <BarAnswer draft={draft} now={now} />
        <button type="button" className="btn" onClick={() => go()}><span><span className="phrase">空き状況を</span><span className="phrase">確認する</span></span></button>
      </BottomBar>
      <UseCases draft={draft} set={set} go={go} now={now} />
      <Pricing go={go} initial={draft.duration} />
      <HowTo />
      <Faq />
      <section className="name" aria-labelledby="name-h">
        <Logo />
        <div>
          <h2 id="name-h"><Phrases>suit と suitable から|生まれた名前。</Phrases></h2>
          <p>
            suitable は「適切な、ふさわしい」という意味です。必要な時間だけスーツを着て、あとは好きな服で過ごす。就活のほか、インターン、発表、式典、塾講師のアルバイトにも使えます。
          </p>
          <button type="button" className="btn" onClick={() => go()}><span>空き状況を確認する</span></button>
          <Link className="link-btn about-link" to="/about">スタブル！の想いと事業構想を読む</Link>
        </div>
      </section>
    </div>
  )
}
