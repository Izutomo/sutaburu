/**
 * 実ブラウザでの通し確認。開発サーバーを自分で立て、この Mac の Google Chrome を画面なしで動かす。
 * 実行: npm run e2e
 */
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const OUT = new URL('./output/', import.meta.url).pathname
mkdirSync(decodeURIComponent(OUT), { recursive: true })
const server = await createServer({ server: { port: 5290, strictPort: false }, logLevel: 'error' })
await server.listen()
const BASE = server.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await chromium.launch({ channel: 'chrome' })

let passed = 0
const failed = []
const ok = (cond, label) => {
  if (cond) passed++
  else failed.push(label)
  console.log(`${cond ? '  ok  ' : ' FAIL '} ${label}`)
}
const eq = (got, want, label) => ok(JSON.stringify(got) === JSON.stringify(want), `${label}${JSON.stringify(got) === JSON.stringify(want) ? '' : `（実際: ${JSON.stringify(got)}）`}`)

const SIZES = { スマホ: { width: 375, height: 812 }, PC: { width: 1280, height: 800 } }
async function open(size, now, opts = {}) {
  const context = await browser.newContext({ viewport: SIZES[size] ?? size, reducedMotion: 'reduce', ...opts })
  const page = await context.newPage()
  const errors = []
  const outside = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('request', (r) => !/^(data|blob):/.test(r.url()) && !r.url().startsWith(BASE) && outside.push(r.url()))
  const go = async (path) => {
    await page.goto(BASE + path + (now ? `${path.includes('?') ? '&' : '?'}now=${now}` : ''))
    await page.locator('h1').first().waitFor()
  }
  const mobile = (page.viewportSize()?.width ?? 0) < 900
  // 画面が開いた直後の押下は、連打の誤作動を防ぐため無視される。人の操作と同じく一拍おく
  const next = async () => {
    await page.waitForTimeout(650)
    await page.locator(mobile ? '.bottom-bar .btn' : '.reserve-side .btn').click()
  }
  const bar = (n) => page.locator(mobile ? '.bar-facts dd' : '.reserve-side dd').nth(mobile ? n : n + 3)
  return { context, page, go, next, errors, outside, mobile, total: () => bar(mobile ? 0 : 1).innerText(), due: () => bar(mobile ? 1 : 0).innerText() }
}
/** 表示されるまで待って判定する */
const see = (loc) => loc.first().waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false)
const MARK = { '/reserve': '#date', '/reserve/size': '#sizes', '/reserve/confirm': '.review' }
const at = (page, path) =>
  page.waitForURL((u) => u.pathname === path, { timeout: 4000 }).then(() => page.locator(MARK[path]).waitFor({ timeout: 4000 })).then(() => true, () => false)
const flat = (s) => s.replace(/\s+/g, '')
const selectTime = (p, t) => {
  const [h, m] = t.split(':').map(Number)
  return p.getByRole('combobox', { name: '受取予定時刻' }).selectOption(String(h * 60 + m))
}
const plan = (p, name) => p.locator('.plan', { has: p.locator('.plan-name', { hasText: new RegExp(`^${name.replace('+', '\\+')}`) }) }).first()
const size = (p, item, label) => p.locator(`#size-${item} .size`, { has: p.locator('.size-name', { hasText: new RegExp(`^${label}$`) }) })
const FRI = '2026-12-18T11:10'
const MON = '2026-12-21T09:00'

for (const device of ['スマホ', 'PC']) {
  console.log(`\n■ ${device}: トップ → 予約 → 予約票 → 取消`)
  const t = await open(device, FRI)
  const { page } = t
  await t.go('/')
  ok((await page.locator('.demo-band').innerText()).includes('体験版｜実際の予約・決済は行われません'), '体験版の表示')
  eq(flat(await page.locator('.answer').innerText()).includes('11:15に受け取ると返却は14:15まで上だけなら1,280円'), true, '最初の画面で受取・返却・金額が分かる')
  await page.locator(t.mobile ? '.bottom-bar .btn' : '.hero-cta').click()
  ok(await at(page, '/reserve'), '空き検索から予約へ')
  eq(await page.locator('.duration:has(input:checked) .duration-label').innerText(), '3時間', '利用時間を引き継ぐ')

  await t.next()
  ok(await see(page.getByText('受取予定時刻を選んでください')), '未選択のまま進むとエラー')
  await page.waitForTimeout(150)
  eq(await page.evaluate(() => document.activeElement?.textContent), '受取予定時刻', 'エラーの場所にフォーカス')
  const times = page.getByRole('combobox', { name: '受取予定時刻' }).locator('option:enabled')
  eq(await times.evaluateAll((options) => options.map((o) => Number(o.value))), Array.from({ length: 23 }, (_, i) => 675 + 15 * i), '11:15〜16:45の受取枠だけ選べる')
  await selectTime(page, '12:15')
  await page.getByRole('tab', { name: '単品で借りる' }).click()
  for (const n of ['シャツ', 'ジャケット', 'ネクタイ']) await page.locator('.single', { hasText: n }).first().click()
  eq(flat(await t.total()), '2,300円', '単品3点は2,300円')
  ok((await page.locator('.better').innerText()).includes('1,020円'), 'セットとの差額1,020円')
  await page.getByRole('button', { name: 'アッパープランに切り替える' }).click()
  eq([flat(await t.total()), flat(await t.due())], ['1,280円', '12/18(金)15:15'], 'アッパー3時間 1,280円・15時15分返却')

  await t.next()
  await page.locator('.cut', { hasText: 'メンズ型' }).click()
  await size(page, 'shirt', 'M').click()
  await size(page, 'jacket', 'S').click()
  ok(await see(page.getByText('すべて空いています')), '全品そろう判定')
  await page.goBack()
  eq(await page.locator('.plan:has(input:checked) .plan-name').innerText().then((s) => s.startsWith('アッパープラン')), true, '戻っても選択が残る')
  await page.goForward()
  eq(await page.locator('#size-jacket .size:has(input:checked) .size-name').innerText(), 'S', '進んでもサイズが残る')
  await t.next()
  ok(await see(page.getByRole('heading', { name: '内容を確認する' })), '確認画面')
  await page.waitForTimeout(700)
  await page.locator(t.mobile ? '.bottom-bar .btn' : '.reserve-side .btn').dblclick()
  await page.getByText('デモ予約を確定しました').waitFor()
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('staburu:reservations:v1')).length), 1, '連打しても予約は1件')
  const ticket = flat(await page.locator('.ticket').innerText())
  ok(['DEMO-1218-', '12:15', '15:15', '学内の生協窓口（予定）', 'ジャケットS', '1,280円', '学生証をお持ちください'].every((x) => ticket.includes(x)), '予約票に必要な項目')
  await page.reload()
  ok((await page.locator('.ticket-no').innerText()).startsWith('DEMO-'), '再読み込みしても予約票が残る')
  await t.go('/')
  await page.getByRole('link', { name: /予約を確認/ }).click()
  await page.locator('.res-row').first().click()
  ok(await see(page.locator('.ticket')), 'ヘッダーから予約票を再表示')

  await t.go('/reserve')
  ok(await see(page.getByText('この内容は予約済みです')), '確定済みの内容に戻っても二重予約しない')
  await page.getByRole('button', { name: '新しく予約する' }).click()
  await selectTime(page, '13:00')
  await page.getByRole('tab', { name: '単品で借りる' }).click()
  await page.locator('.single', { hasText: 'ジャケット' }).click()
  await t.next()
  await page.locator('.cut', { hasText: 'メンズ型' }).click()
  await size(page, 'jacket', 'S').click()
  ok((await page.locator('.stock-ng').innerText()).includes('Sサイズのジャケットが空いていません'), '同日のSジャケットは単品でも取れない')
  await t.next(); await page.waitForTimeout(300)
  eq(new URL(page.url()).pathname, '/reserve/size', '不足したままでは進めない')

  await page.getByRole('link', { name: /予約を確認/ }).click()
  await page.locator('.res-row').first().click()
  await page.getByRole('button', { name: 'デモ予約を取り消す' }).click()
  ok(await see(page.getByRole('dialog')), '取消の確認ダイアログ')
  await page.keyboard.press('Escape')
  ok(!(await page.getByRole('dialog').isVisible()), 'Esc で取消をやめる')
  await page.getByRole('button', { name: 'デモ予約を取り消す' }).click()
  await page.getByRole('button', { name: '取り消す', exact: true }).click()
  ok(await see(page.getByText('在庫は元に戻っています')), '取消')
  await t.go('/reserve/size')
  ok(await see(page.getByText('すべて空いています')), '取消後は同じSジャケットを予約できる')
  eq(t.errors, [], 'コンソールエラーなし')
  eq(t.outside, [], '外部への通信なし')
  await t.context.close()
}

console.log('\n■ 料金・期間・営業日')
{
  const t = await open('スマホ', MON)
  const { page } = t
  await t.go('/reserve')
  await selectTime(page, '12:00')
  ok(await plan(page, 'フォーマルプラン').locator('input').isDisabled(), 'フォーマル3時間は選べない')
  ok(await plan(page, 'クールビズプラン').locator('input').isDisabled(), '12月はクールビズを選べない')
  await page.locator('.duration', { hasText: '1day' }).click()
  await plan(page, 'フルプラン+S').click()
  eq([flat(await t.total()), flat(await t.due())], ['2,380円', '12/21(月)17:00'], 'フル+S 1day')
  await selectTime(page, '13:45')
  eq(flat(await t.total()), '2,380円', '13:45の1dayは通常料金')
  await selectTime(page, '14:00')
  eq(flat(await t.total()), '1,980円', '14:00から3時間料金')
  await selectTime(page, '16:45')
  eq([flat(await t.total()), flat(await t.due())], ['1,980円', '12/21(月)17:00'], '最終枠も3時間料金で当日返却')
  await page.locator('.duration', { hasText: '1泊2日' }).click()
  eq([flat(await t.total()), flat(await t.due())], ['2,780円', '12/22(火)17:00'], 'フル+S 1泊2日')
  await t.next()
  await page.locator('.cut', { hasText: 'レディース型' }).click()
  await size(page, 'shirt', '9号').click()
  await size(page, 'jacket', '9号').click()
  await size(page, 'bottom', '9号').click()
  await size(page, 'shoes', '24.0').click()
  eq(flat(await t.total()), '2,780円', 'スカート・パンプスでも同額')
  ok(await see(page.getByText('すべて空いています')), 'スカート・パンプスで揃う')
  await page.getByRole('link', { name: '日時と商品に戻る' }).click()
  await page.getByRole('button', { name: 'ほかの日' }).click()
  await page.locator('[data-day="2026-12-26"]').click({ force: true })
  ok((await page.locator('.calendar-note').innerText()).includes('土曜日は休業日'), '休業日は理由を表示')
  await page.locator('[data-day="2026-12-25"]').click()
  ok(await see(page.getByText('返却日の12/26(土)が休業日のため、1泊2日は選べません').first()), '翌日が休業日なら1泊2日を停止')
  await t.next(); await page.waitForTimeout(300)
  eq(new URL(page.url()).pathname, '/reserve', '日付変更で無効になった条件では進めない')
  for (const [month, enabled] of [['2027-04-15', false], ['2027-05-06', true], ['2027-09-30', true], ['2027-10-01', false]]) {
    await t.go('/reserve')
    await page.evaluate((d) => {
      const k = 'staburu:draft:v1'
      const v = JSON.parse(sessionStorage.getItem(k))
      sessionStorage.setItem(k, JSON.stringify({ ...v, date: d, duration: 'h3', time: 720, mode: 'plan', planId: null }))
    }, month)
    await page.reload()
    const c = plan(page, 'クールビズプラン')
    eq(!(await c.locator('input').isDisabled()), enabled, `クールビズ ${month} は${enabled ? '選べる' : '選べない'}`)
    if (enabled) {
      await c.click()
      eq(flat(await t.total()), '1,480円', `クールビズ ${month} 3時間`)
    }
  }
  await t.context.close()
}

console.log('\n■ 用途の選択')
{
  const t = await open('スマホ', '2026-12-17T14:10')
  const { page } = t
  await t.go('/')
  await page.locator('.date-chip').first().click()
  await page.locator('.use-pick', { hasText: 'オンライン面談で' }).click()
  ok(flat(await page.locator('.use-back').innerText()).includes('14:15受取なら、返却は17:00まで'), '14時以降も当日17時まで借りられる')
  for (const [need, price] of [['靴は持参', '1,880円'], ['靴まで一式', '1,980円'], ['ネクタイを忘れた', '500円'], ['上だけ', '1,280円']]) {
    await page.locator('.use-pick', { hasText: need }).click()
    eq(flat(await page.locator('.use-total .yen').innerText()), price, `${need} ${price}`)
  }
  await page.locator('.use-facts .btn').click()
  await at(page, '/reserve')
  eq(await page.locator('.plan:has(input:checked) .plan-name').innerText().then((s) => s.startsWith('アッパープラン')), true, '用途の内容を予約へ引き継ぐ')
  await t.context.close()
}

console.log('\n■ 遅い時刻・別タイムゾーン・保存できない環境・ロゴの代替・別タブ')
{
  const late = await open('スマホ', '2026-12-18T20:30')
  await late.go('/')
  ok((await late.page.locator('.answer').innerText()).includes('12/21(月)'), '金曜の夜は次の営業日（月曜）を案内')
  await late.context.close()

  // 2026-12-17T16:00Z = 日本時間 12/18 1:00。端末がニューヨークでも日本の日付で動く
  const ny = await open('スマホ', null, { timezoneId: 'America/New_York' })
  await ny.page.clock.setFixedTime(new Date('2026-12-17T16:00:00Z'))
  await ny.go('/')
  eq(flat(await ny.page.locator('.date-chip').first().innerText()).startsWith('今日12/18'), true, '端末の地域に関係なく日本時間')
  await ny.context.close()

  const mem = await open('スマホ', FRI)
  await mem.context.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError') }
  })
  await mem.go('/')
  ok(await see(mem.page.getByText('再読み込みすると消えます')), '保存できないときは明示')
  await mem.page.locator('.bottom-bar .btn').click()
  await at(mem.page, '/reserve')
  await selectTime(mem.page, '12:00')
  await mem.page.getByRole('tab', { name: '単品で借りる' }).click()
  await mem.page.locator('.single', { hasText: 'ネクタイ' }).click()
  await mem.next(); await at(mem.page, '/reserve/size')
  await mem.next(); await at(mem.page, '/reserve/confirm')
  await mem.next()
  ok(await see(mem.page.getByText('デモ予約を確定しました')), '保存できなくてもメモリ上で予約できる')
  await mem.context.close()

  const logo = await open('スマホ', FRI)
  await logo.page.route('**/brand/*', (r) => r.abort())
  await logo.go('/')
  await logo.page.locator('.logo-text').first().waitFor()
  eq(await logo.page.locator('.header .logo-text').innerText(), 'スタブル！', 'ロゴが読めないときの文字表示')
  await logo.context.close()

  const a = await open('スマホ', FRI)
  const pick = async (page, next) => {
    await selectTime(page, '12:00')
    await page.getByRole('tab', { name: '単品で借りる' }).click()
    await page.locator('.single', { hasText: 'ジャケット' }).click()
    await next()
    await page.locator('.cut', { hasText: 'メンズ型' }).click()
    await size(page, 'jacket', 'S').click()
    await next()
  }
  await a.go('/reserve'); await pick(a.page, a.next); await at(a.page, '/reserve/confirm')
  const b = await a.context.newPage()
  await b.goto(`${BASE}/reserve?now=${FRI}`)
  const bNext = async () => { await b.waitForTimeout(650); await b.locator('.bottom-bar .btn').click() }
  await pick(b, bNext); await at(b, '/reserve/confirm'); await bNext()
  await b.getByText('デモ予約を確定しました').waitFor()
  await a.page.waitForTimeout(200)
  if (new URL(a.page.url()).pathname === '/reserve/confirm') await a.next()
  ok(await see(a.page.locator('.stock-ng')), '別タブで在庫が埋まったら確定できない')
  eq(await a.page.evaluate(() => JSON.parse(localStorage.getItem('staburu:reservations:v1')).length), 1, '在庫1着に予約は1件だけ')
  await a.context.close()
}

console.log('\n■ キーボードだけで予約')
{
  const t = await open('PC', MON)
  const { page } = t
  await t.go('/reserve')
  const tabTo = async (test, max = 80) => {
    for (let i = 0; i < max; i++) {
      await page.keyboard.press('Tab')
      if (await page.evaluate(test)) return true
    }
    return false
  }
  ok(await tabTo(() => document.activeElement?.matches('select.pickup-time')), '受取時刻へ移動')
  ok(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'), 'フォーカスが見える')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  ok((await page.locator('.pickup-time').inputValue()) !== '', '矢印キーで時刻を選ぶ')
  await tabTo(() => document.activeElement?.getAttribute('role') === 'tab')
  await page.keyboard.press('ArrowRight')
  await tabTo(() => document.activeElement?.closest('.single')?.textContent?.includes('ネクタイ') ?? false)
  await page.keyboard.press('Space')
  const btn = () => document.activeElement?.closest('.reserve-side') !== null && document.activeElement?.tagName === 'BUTTON'
  await tabTo(btn); await page.keyboard.press('Enter')
  await page.getByText('サイズと空きを確認する').waitFor()
  eq(await page.evaluate(() => document.activeElement?.tagName), 'H1', '画面が変わると見出しにフォーカス')
  await tabTo(btn); await page.keyboard.press('Enter')
  await page.getByText('内容を確認する').waitFor()
  await tabTo(btn); await page.waitForTimeout(650); await page.keyboard.press('Enter')
  await page.getByText('デモ予約を確定しました').waitFor()
  ok(true, 'キーボードだけで確定できる')
  await page.goto(`${BASE}/reserve?now=${MON}`)
  await t.context.close()
}

console.log('\n■ レビューで見つかった不具合の再発防止')
{
  const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('staburu:reservations:v1') ?? '[]').length)
  const inView = (page, loc) =>
    loc.first().evaluate((el) => {
      const r = el.getBoundingClientRect()
      const bar = document.querySelector('.bottom-bar')?.getBoundingClientRect()
      return r.top >= 30 && r.bottom <= (bar && bar.height ? bar.top : innerHeight)
    })
  const tieTo2 = async (t) => {
    await selectTime(t.page, '12:00')
    await t.page.getByRole('tab', { name: '単品で借りる' }).click()
    await t.page.locator('.single', { hasText: 'ネクタイ' }).click()
    await t.next(); await at(t.page, '/reserve/size')
  }
  for (const gap of [120, 300]) {
    const t = await open('スマホ', FRI)
    await t.go('/reserve'); await tieTo2(t)
    const box = await t.page.locator('.bottom-bar .btn').boundingBox()
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await t.page.waitForTimeout(700)
    await t.page.mouse.click(x, y); await t.page.waitForTimeout(gap); await t.page.mouse.click(x, y)
    await t.page.waitForTimeout(500)
    eq([new URL(t.page.url()).pathname, await saved(t.page)], ['/reserve/confirm', 0], `「確認へ」の2度押し（${gap}ms）で確定しない`)
    await t.context.close()
  }
  {
    const t = await open('スマホ', FRI)
    const { page } = t
    await t.go('/')
    eq(await page.locator('.use-pick[aria-pressed=true]').count(), 0, '何も選ばないうちは、用途を選択中に見せない')
    for (const [need, text] of [['靴まで一式', '上下と靴2,380円'], ['ネクタイを忘れた', 'ネクタイ500円'], ['靴は持参', '上下2,180円']]) {
      await page.locator('.use-pick', { hasText: need }).click()
      ok(flat(await page.locator('.bar-pick').innerText()).includes(text), `固定帯の金額が選んだ内容と一致（${text}）`)
      ok(await inView(page, page.locator('.use-pick[aria-pressed=true]')), `選んだ行が画面内に残る（${need}）`)
    }
    await page.locator('.bottom-bar .btn').click(); await at(page, '/reserve')
    eq(flat(await t.total()), '2,180円', '固定帯のボタンで、表示と同じ金額の予約へ進む')
    await page.goBack(); await page.locator('.use-list').waitFor()
    eq(flat(await page.locator('.use-pick[aria-pressed=true]').innerText()).includes('靴は持参'), true, '戻っても用途の選択が一致')
    await t.context.close()
  }
  {
    const t = await open('スマホ', '2026-12-21T11:10')
    const { page } = t
    await t.go('/')
    await page.locator('.price-row', { hasText: 'クールビズプラン' }).click(); await at(page, '/reserve')
    eq(flat(await t.total()), '選び直し', '期間外のクールビズで合計を出さない')
    await selectTime(page, '12:00'); await t.next(); await page.waitForTimeout(200)
    ok(await inView(page, page.locator('#product .error-text')), '選べない理由が画面内に出る')
    await page.locator('#product > .plan-why .link-btn').click()
    eq([flat(await t.total()), flat(await t.due())], ['1,480円', '5/6(木)15:00'], '受取日の変更候補で借りられる')
    await t.context.close()
  }
  {
    const t = await open('スマホ', MON)
    const { page } = t
    await t.go('/reserve')
    await selectTime(page, '14:00'); await t.next(); await page.waitForTimeout(200)
    ok(await inView(page, page.locator('#product .error-text')), 'セット未選択のエラーが画面内に出る')
    await page.locator('.plan-item', { hasText: 'フォーマルプラン' }).locator('.link-btn').click()
    eq([flat(await t.total()), flat(await t.due())], ['3,180円', '12/21(月)17:00'], '選べないプランでは、選んだ受取時刻を保てる利用時間を勧める')
    await selectTime(page, '12:00')
    await t.next(); await at(page, '/reserve/size')
    await page.locator('.cut', { hasText: 'メンズ型' }).click()
    for (const i of ['shirt', 'jacket', 'bottom', 'vest', 'shoes']) await page.locator(`#size-${i} .size`).nth(1).click()
    await t.next(); await at(page, '/reserve/confirm')
    await page.locator('.review-edit').first().click(); await at(page, '/reserve')
    eq(await page.evaluate(() => document.activeElement?.textContent), '受取日', '「修正」で該当の見出しへ')
    await selectTime(page, '11:00')
    await page.getByRole('button', { name: '確認に戻る' }).first().click(); await at(page, '/reserve/confirm')
    ok(flat(await page.locator('.review').innerText()).includes('11:00'), '直したら確認へまっすぐ戻れる')
    await t.next(); await page.getByText('デモ予約を確定しました').waitFor()
    await page.getByRole('link', { name: /予約を確認/ }).click()
    await page.getByRole('link', { name: 'もう一件、空きを確認する' }).click()
    ok(await at(page, '/reserve'), '「もう一件」で新しい予約が始まる')
    eq(await page.locator('h1').innerText(), '日時と商品を選ぶ', '「もう一件」が予約済み画面で止まらない')
    await page.locator('.header-logo').click(); await page.locator('.bar-pick').waitFor()
    ok(!flat(await page.locator('.answer').innerText()).includes('11:00に受け取る'), '予約後のホームに前の予約の時刻を残さない')
    await t.context.close()
  }
  {
    const t = await open('スマホ', '2026-12-18T12:00')
    await t.go('/reserve'); await tieTo2(t)
    await t.next(); await at(t.page, '/reserve/confirm'); await t.next()
    await t.page.getByText('デモ予約を確定しました').waitFor()
    ok(await see(t.page.getByRole('button', { name: 'デモ予約を取り消す' })), '現在時刻ちょうどの枠でも取り消せる')
    await t.context.close()
  }
  {
    // 14時以降も当日受付。最終受取枠を過ぎてから翌営業日に切り替わる
    const t = await open('スマホ', null)
    await t.page.clock.install({ time: new Date('2026-12-18T07:43:00Z') })
    await t.go('/')
    const before = flat(await t.page.locator('.answer').innerText())
    ok(before.includes('16:45') && before.includes('17:00まで') && before.includes('1,280円'), '最終枠でも当日の3時間料金を案内')
    await t.page.clock.runFor(3 * 60_000)
    const text = flat(await t.page.locator('.answer').innerText())
    ok(text.includes('12/21(月)') && text.includes('本日の受取受付は終了しました'), '16:46に次の営業日へ自動で進む')
    await t.context.close()
  }
  {
    const t = await open('スマホ', FRI)
    await t.context.addInitScript(() => {
      localStorage.setItem('staburu:reservations:v1', JSON.stringify([{ id: 'x', number: 'X', status: 'active', pickupDate: '2026-12-18', returnDate: '', pickupTime: 1, returnTime: 2, skuIds: [], lines: [null], quote: { total: 1 }, draft: {} }]))
      sessionStorage.setItem('staburu:draft:v1', '{"key":"a","items":7,"sizes":{"shirt:mens":3}}')
    })
    await t.go('/reservations')
    ok(await see(t.page.getByText('まだデモ予約がありません')), '壊れた保存データがあっても表示できる')
    await t.page.goto(`${BASE}/reserve#%E0`)
    ok(await see(t.page.locator('#date')), '壊れた URL でも表示できる')
    await t.context.close()
  }
  {
    const t = await open({ width: 375, height: 667 }, FRI)
    const { page } = t
    for (const path of ['/', '/reserve']) {
      await t.go(path)
      const hidden = []
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab')
        const r = await page.evaluate(() => {
          const el = document.activeElement
          const bar = document.querySelector('.bottom-bar')
          if (!el || el === document.body || bar.contains(el)) return null
          const b = (el.closest('.pick') ?? el).getBoundingClientRect()
          const cover = Math.min(b.bottom, innerHeight) - Math.max(b.top, bar.getBoundingClientRect().top)
          return cover > b.height / 2 ? `${el.tagName} ${el.textContent.trim().slice(0, 10)}` : null
        })
        if (r) hidden.push(r)
      }
      eq(hidden, [], `Tab 移動で、操作中の部品が固定帯に隠れない（${path}）`)
    }
    await t.context.close()
  }
  {
    const t = await open('スマホ', FRI, { reducedMotion: 'no-preference' })
    await t.go('/reserve')
    await selectTime(t.page, '12:00')
    await plan(t.page, 'アッパープラン').click()
    await t.page.evaluate(() => scrollTo(0, 1e6))
    await t.next(); await t.page.locator('#sizes').waitFor()
    ok((await t.page.evaluate(() => scrollY)) < 5, '次の画面は先頭から開く（長いスクロール演出をしない）')
    await t.context.close()
  }
  {
    const t = await open({ width: 1280, height: 720 }, FRI)
    const top = () => t.page.locator('.hero-art').evaluate((e) => Math.round(e.getBoundingClientRect().top))
    await t.go('/')
    ok(await inView(t.page, t.page.locator('.hero-cta')), '1280×720 で主ボタンまで最初の画面に入る')
    const before = await top()
    await t.page.getByRole('button', { name: 'ほかの日' }).click()
    eq(await top(), before, 'カレンダーを開いても主役の絵が動かない')
    await t.page.keyboard.press('Escape')
    ok(!(await t.page.locator('.calendar').isVisible()), 'Esc でカレンダーを閉じる')
    await t.context.close()
  }
}

console.log('\n■ 表示崩れ（横はみ出し・文字切れ・固定ボタンの重なり）')
for (const vp of [{ width: 320, height: 640 }, { width: 375, height: 667 }, { width: 414, height: 896 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
  const t = await open(vp, MON)
  const { page } = t
  const check = async (name) => {
    await page.waitForTimeout(120)
    const r = await page.evaluate(() => {
      const de = document.documentElement
      const out = { over: de.scrollWidth - innerWidth, cut: [], wide: [] }
      // 文字そのものの位置を測り、画面と、入れ物（ボタン・枠・行）からのはみ出しを見る
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const el = n.parentElement
        if (!n.textContent.trim() || !el?.checkVisibility() || el.closest('.vh, .skip, [aria-hidden=true], script, noscript, dialog:not([open])')) continue
        if (el.closest('details:not([open])') && !el.closest('summary')) continue
        const range = document.createRange()
        range.selectNodeContents(n)
        const box = el.closest('button,label,a,td,th,li,p,h1,h2,h3,dt,dd,summary')?.getBoundingClientRect()
        for (const r of range.getClientRects()) {
          if (r.width === 0) continue
          const t = `${el.className || el.tagName}:${n.textContent.trim().slice(0, 14)}`
          if (r.right > innerWidth + 1 || r.left < -1) out.wide.push(t)
          else if (box && (r.right > box.right + 2 || r.left < box.left - 2)) out.cut.push(t)
        }
      }
      // 最下部までスクロールしたとき、本文の最後が固定帯に隠れないか
      const bar = document.querySelector('.bottom-bar')
      if (bar && getComputedStyle(bar).display !== 'none') {
        scrollTo(0, 1e6)
        const last = document.querySelector('.demo-settings summary').getBoundingClientRect()
        out.hidden = last.bottom > bar.getBoundingClientRect().top
        const kids = [...bar.children].map((c) => c.getBoundingClientRect())
        out.barOverlap = kids.length > 1 && kids[0].right > kids[1].left + 1
        scrollTo(0, 0)
      }
      return out
    })
    ok(r.over <= 0 && !r.wide.length && !r.cut.length && !r.hidden && !r.barOverlap, `${vp.width}px ${name}${r.over > 0 ? ` はみ出し${r.over}px` : ''}${r.wide.length ? ` 画面外:${r.wide.slice(0, 4)}` : ''}${r.cut.length ? ` 文字切れ:${r.cut.slice(0, 4)}` : ''}${r.hidden ? ' 固定帯が末尾を隠す' : ''}${r.barOverlap ? ' 固定帯の中で重なり' : ''}`)
  }
  await t.go('/'); await check('ホーム')
  await page.locator('.use-pick', { hasText: '靴まで一式' }).click(); await check('ホーム（用途を選択）')
  await page.locator('.date-chip').last().click(); await check('ホーム（カレンダー）')
  await t.go('/reserve')
  await page.locator('.duration', { hasText: '1泊2日' }).click()
  await selectTime(page, '12:00')
  await plan(page, 'フォーマルプラン').click(); await check('日時と商品')
  await t.next(); await at(page, '/reserve/size')
  await page.locator('.cut', { hasText: 'レディース型' }).click()
  for (const i of ['shirt', 'jacket', 'bottom', 'vest', 'shoes']) await page.locator(`#size-${i} .size`).last().click()
  await check('サイズと空き')
  await t.next(); await at(page, '/reserve/confirm'); await check('確認')
  await t.next(); await page.getByText('デモ予約を確定しました').waitFor(); await check('予約票')
  await t.go('/reservations'); await check('一覧')
  eq(t.errors, [], `${vp.width}px コンソールエラーなし`)
  await t.context.close()
}

await browser.close()
await server.close()
console.log(`\n${passed}件 合格 / ${failed.length}件 不合格`)
if (failed.length) {
  console.log(failed.map((f) => ` - ${f}`).join('\n'))
  process.exit(1)
}
