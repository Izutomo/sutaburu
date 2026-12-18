/**
 * 共有ページ用ビルド（dist-share/index.html）の確認。
 * claude.ai の枠に近い制限（sandbox・CSP）を再現した iframe の中で、予約から取消までを通す。
 * 実行: npm run build:share && npm run e2e:share
 */
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const html = readFileSync(new URL('../dist-share/index.html', import.meta.url))
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'"
const page1 = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP }).end(html)).listen(5291)
const host = createServer((req, res) => {
  const u = new URL(req.url, 'http://x')
  const sandbox = u.searchParams.get('opaque') ? 'allow-scripts' : 'allow-scripts allow-same-origin'
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(`<body style="margin:0"><iframe id="f" sandbox="${sandbox}" src="http://127.0.0.1:5291/${u.searchParams.get('at') ?? ''}" style="border:0;width:100vw;height:100vh;display:block"></iframe>`)
}).listen(5292)
const browser = await chromium.launch({ channel: 'chrome' })
const failed = []
let passed = 0
const ok = (c, label) => { c ? passed++ : failed.push(label); console.log(`${c ? '  ok  ' : ' FAIL '} ${label}`) }
const see = (l) => l.first().waitFor({ timeout: 4000 }).then(() => true, () => false)

for (const [name, w, h, opaque] of [['スマホ', 375, 812], ['共有ページの標準幅', 720, 800], ['PC', 1280, 800], ['保存できない環境', 375, 812, true]]) {
  console.log(`\n■ ${name}`)
  const context = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' })
  const tab = await context.newPage()
  const errors = []
  tab.on('pageerror', (e) => errors.push(e.message))
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await tab.goto(`http://localhost:5292/?${opaque ? 'opaque=1' : ''}`)
  const f = tab.frameLocator('#f')
  const frame = () => tab.frames()[1]
  const name_ = () => frame().evaluate(() => location.hash)
  const mob = w < 900
  const next = async () => { await tab.waitForTimeout(650); await f.locator(mob ? '.bottom-bar .btn' : '.reserve-side .btn').click() }
  ok(await see(f.getByRole('heading', { name: /好きな時に/ })), '表示できる')
  ok(await frame().evaluate(async () => { await document.fonts.ready; return ['400 16px', '700 16px', '800 16px'].every((x) => document.fonts.check(`${x} "LINE Seed JP"`, '好きな服')) && [...document.fonts].filter((x) => x.status === 'loaded').length >= 3 }), '書体が読み込まれる')
  ok(await frame().evaluate(() => document.querySelector('.header .logo')?.naturalWidth > 0), 'ロゴが表示される')
  await f.getByRole('link', { name: '事業紹介' }).click()
  ok(await see(f.getByRole('heading', { name: 'Mission' })) && (await name_()) === '#about', '事業紹介へ移動')
  ok(await frame().evaluate(() => document.documentElement.scrollWidth <= innerWidth), '事業紹介が画面幅に収まる')
  await f.getByRole('link', { name: '料金', exact: true }).click(); await tab.waitForTimeout(200)
  ok((await name_()) === '#pricing' && await frame().evaluate(() => document.getElementById('pricing').getBoundingClientRect().top < 200), 'ヘッダーから料金へ')
  // 夜でも試せるよう、時刻を固定
  await f.locator('.demo-settings summary').click()
  await f.locator('#demo-now').fill('2026-12-18T11:10')
  await f.getByRole('button', { name: '固定する' }).click()
  ok(await see(f.getByText('現在時刻を固定しました')), '時刻を固定できる')
  await f.locator(mob ? '.home .bottom-bar .btn' : '.hero-cta').click()
  ok(await see(f.locator('#date')) && (await name_()) === '#reserve', '予約へ進む')
  await f.getByRole('combobox', { name: '受取予定時刻' }).selectOption(String(12 * 60 + 45))
  await f.locator('.plan', { hasText: 'アッパープラン' }).click()
  await next(); await see(f.locator('#sizes'))
  await f.locator('.cut').first().click()
  await f.locator('#size-shirt .size').nth(1).click(); await f.locator('#size-jacket .size').nth(0).click()
  await next(); ok(await see(f.locator('.review')), '確認画面')
  await tab.evaluate(() => history.back()); ok(await see(f.getByText('サイズと空きを確認する')) && (await f.locator('#size-jacket .size:has(input:checked)').count()) === 1, 'ブラウザの「戻る」で前の画面へ、選択も残る')
  await tab.evaluate(() => history.forward()); await see(f.locator('.review'))
  await f.locator('.review-edit').nth(1).click(); await tab.waitForTimeout(200)
  ok(await frame().evaluate(() => document.activeElement?.textContent) === '利用時間', '「修正」で該当の見出しへ')
  await f.getByRole('button', { name: '確認に戻る' }).first().click({ force: true }).catch(() => {}); await see(f.locator('.review'))
  if (!(await f.locator('.review').count())) { await f.locator('.bottom-bar .btn').click(); await see(f.locator('.review')) }
  await next(); ok(await see(f.getByText('デモ予約を確定しました')), '予約を確定')
  ok(/^#ticket-demo-1218-[a-z0-9]{4}$/.test(await name_()), '予約票の URL が単純な名前になる')
  if (!opaque) {
    await frame().evaluate(() => location.reload()); await tab.waitForTimeout(800)
    ok(await see(f.locator('.ticket')), '再読み込みしても予約票が残る')
  } else ok(await see(f.getByText('再読み込みすると消えます')), '保存できないことを知らせる')
  await f.getByRole('button', { name: 'デモ予約を取り消す' }).click()
  await f.getByRole('button', { name: '取り消す', exact: true }).click()
  ok(await see(f.getByText('在庫は元に戻っています')), '取消')
  if (!(await f.locator('.demo-settings[open]').count())) await f.locator('.demo-settings summary').click()
  await f.getByRole('button', { name: /デモ予約をすべて消す/ }).click()
  await f.getByRole('button', { name: 'すべて消す', exact: true }).click()
  ok(await see(f.getByText('デモ予約をすべて消しました')), '確認のうえデータを消せる')
  ok((await frame().evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, '横はみ出しなし')
  ok(errors.length === 0, `エラーなし ${errors.slice(0, 3).join(' / ')}`)
  await context.close()
}
{
  const tab = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await tab.goto(`http://localhost:5292/?at=${encodeURIComponent('#faq')}`)
  const f = tab.frameLocator('#f'); await f.locator('#faq').waitFor(); await tab.waitForTimeout(400)
  ok(await tab.frames()[1].evaluate(() => Math.abs(document.getElementById('faq').getBoundingClientRect().top) < 120), 'リンクから「よくある質問」を直接開ける')
  await tab.goto(`http://localhost:5292/?at=${encodeURIComponent('#unknown-name')}`)
  ok(await see(f.getByRole('heading', { name: /好きな時に/ })), '知らない名前でもホームを表示')
}
await browser.close(); page1.close(); host.close()
console.log(`\n${passed}件 合格 / ${failed.length}件 不合格`)
if (failed.length) { console.log(failed.map((x) => ` - ${x}`).join('\n')); process.exit(1) }
