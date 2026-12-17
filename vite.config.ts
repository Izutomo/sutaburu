import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vitest/config'
import react from '@vitejs/plugin-react'

/** 書体は woff2 だけを使う（旧形式の woff を配信物に含めない） */
const woff2Only: Plugin = {
  name: 'woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (!id.includes('@fontsource') || !id.includes('.css')) return null
    return code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, '')
  },
}

const SEARCH =
  '大学生向けの学内スーツレンタル「スタブル！」の体験版ホームページ兼予約サイト。受取日と利用時間、セットや単品、サイズを選び、空きを確かめてデモ予約を作り、予約票の表示と取消まで試せる。実際の予約や決済は行われない。紺と朱の太い見出しに、スーツ姿の学生と利用手順のイメージ写真。'

/** 共有ページ用：HTML・JS・CSS・書体・画像を1つの index.html にまとめる */
const singleFile: Plugin = {
  name: 'single-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const html = bundle['index.html']
    if (!html || html.type !== 'asset') return
    const logo = readFileSync(new URL('./public/brand/staburu-logo-trim.png', import.meta.url)).toString('base64')
    let js = ''
    let css = ''
    for (const [name, f] of Object.entries(bundle)) {
      if (f.type === 'chunk') js += f.code
      else if (name.endsWith('.css')) css += String(f.source)
      else continue
      delete bundle[name]
    }
    js = js
      .replaceAll('./brand/staburu-logo-trim.png', `data:image/png;base64,${logo}`)
      .replaceAll('</script', '<\\/script')
      .replaceAll('<!--', '<\\!--')
    const page = String(html.source)
      .replace(/\s*<(script type="module"|link rel="(stylesheet|modulepreload|icon)")[^>]*>(<\/script>)?/g, '')
      .replace(/<!doctype html>/i, '<!DOCTYPE html>')
      .replace('</title>', () => `</title>\n    <meta name="claude:search" content="${SEARCH}" />`)
      .replace('</head>', () => `  <style>${css}</style>\n  </head>`)
      .replace('</body>', () => `  <script type="module">${js}</script>\n  </body>`)
    html.source = page
  },
}

export default defineConfig(({ mode }) => {
  const share = mode === 'share'
  return {
    plugins: [react(), woff2Only, ...(share ? [singleFile] : [])],
    base: share ? './' : '/',
    publicDir: share ? false : 'public',
    resolve: share
      ? { alias: [{ find: /^@fontsource\/line-seed-jp\/\d+\.css$/, replacement: fileURLToPath(new URL('./src/share/fonts/fonts.css', import.meta.url)) }] }
      : {},
    build: share ? { outDir: 'dist-share', assetsInlineLimit: Infinity, cssCodeSplit: false, modulePreload: false } : {},
    // 体験版は手元の端末だけで動かす（外部には公開しない）
    server: { host: 'localhost', port: 5273 },
    preview: { host: 'localhost', port: 5274 },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  }
})
