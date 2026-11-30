// 설치된 Chrome 을 헤드리스로 띄우고 CDP 로 조작하는 최소 도구.
// 의존성 0개 — Chrome 실행 파일과 Node 내장 WebSocket 만 씁니다
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean)

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function launchChrome(port = 9333) {
  const bin = CANDIDATES.find((p) => existsSync(p))
  if (!bin) {
    throw new Error(
      'Chrome 을 찾지 못했어요. Chrome 을 설치하거나 CHROME_PATH 로 경로를 알려주세요.\n' +
        '  예) CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run smoke',
    )
  }

  const dir = mkdtempSync(join(tmpdir(), 'penguin-smoke-'))
  const proc = spawn(
    bin,
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${dir}`,
      `--remote-debugging-port=${port}`,
      '--remote-allow-origins=*',
      'about:blank',
    ],
    { stdio: 'ignore' },
  )

  const cleanup = () => {
    proc.kill()
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {}
  }

  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (res.ok) return { browser: (await res.json()).Browser, close: cleanup }
    } catch {}
    await sleep(500)
  }
  cleanup()
  throw new Error('Chrome 이 디버깅 포트를 열지 못했어요')
}

// 탭 하나를 열고 그 안에서 JS 를 평가합니다. 콘솔 오류도 함께 모읍니다
export async function openTab(url, port = 9333) {
  const t = await (
    await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, {
      method: 'PUT',
    })
  ).json()

  const ws = new WebSocket(t.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res)
    ws.addEventListener('error', rej)
  })

  let id = 0
  const waiters = new Map()
  const logs = []

  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    if (m.id && waiters.has(m.id)) {
      waiters.get(m.id)(m)
      waiters.delete(m.id)
    }
    if (
      m.method === 'Runtime.consoleAPICalled' &&
      ['error', 'warning'].includes(m.params.type)
    ) {
      logs.push(
        `${m.params.type}: ${m.params.args
          .map((a) => a.value ?? a.description ?? '')
          .join(' ')}`,
      )
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails
      logs.push(`exception: ${d.exception?.description || d.text}`)
    }
  })

  const send = (method, params = {}) =>
    new Promise((res) => {
      const i = ++id
      waiters.set(i, res)
      ws.send(JSON.stringify({ id: i, method, params }))
    })

  await send('Runtime.enable')
  await send('Page.enable')

  return {
    logs,
    async evaluate(expr) {
      const r = await send('Runtime.evaluate', {
        expression: `(()=>{${expr}})()`,
        returnByValue: true,
        awaitPromise: true,
      })
      if (r.result?.exceptionDetails) {
        throw new Error(`페이지 평가 실패: ${r.result.exceptionDetails.text}`)
      }
      return r.result?.result?.value
    },
    close: () => ws.close(),
  }
}

// 페이지 안에서 쓰는 헬퍼 (evaluate 표현식 앞에 붙여 씁니다)
export const PAGE_HELPERS = `
  const txt = () => document.body.innerText;
  const byText = (t, sel) => [...document.querySelectorAll(sel || 'button,a')].find(e => e.innerText.includes(t));
  const setVal = (el, v) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
`
