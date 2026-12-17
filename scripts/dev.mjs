/**
 * npm run dev の本体。
 * サイトがすでに動いていれば、そのままブラウザで開く。動いていなければ起動して開く。
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const URL_ = 'http://localhost:5273/'
const root = fileURLToPath(new URL('..', import.meta.url))
const quiet = process.env.BROWSER === 'none'

const running = await fetch(URL_, { signal: AbortSignal.timeout(2000) })
  .then((r) => r.text())
  .then((html) => html.includes('スタブル！'), () => false)

if (running) {
  console.log(`\n  サイトはすでに動いています。ブラウザで開きます: ${URL_}\n`)
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [URL_]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', URL_]]
    : ['xdg-open', [URL_]]
  if (!quiet) spawn(cmd, args, { stdio: 'ignore' }).on('error', () => console.log('  自動で開けませんでした。上のアドレスを開いてください。'))
} else {
  const vite = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), '--open'], {
    cwd: root,
    stdio: 'inherit',
  })
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => vite.kill(s))
  vite.on('exit', (code) => process.exit(code ?? 0))
}
