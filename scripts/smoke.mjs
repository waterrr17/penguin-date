#!/usr/bin/env node
// 펭귄팅 스모크 테스트 — 화면이 실제로 살아 있는지 확인합니다.
//
//   npm run smoke                 로컬 개발 서버 (http://localhost:3000)
//   npm run smoke -- --prod       배포된 사이트
//   npm run smoke -- <url>        임의 주소
//
// 설치된 Chrome 을 헤드리스로 띄워 실제로 클릭·입력합니다. 추가 의존성 없음.
// 읽기만 하므로 DB 에 아무것도 쓰지 않습니다.
import { PAGE_HELPERS, launchChrome, openTab, sleep } from './lib/cdp.mjs'
import { createReport } from './lib/report.mjs'

const LOCAL = 'http://localhost:3000'
const PROD = 'https://waterrr17.github.io/penguin-date'

const arg = process.argv[2]
const base = !arg ? LOCAL : arg === '--prod' ? PROD : arg.replace(/\/$/, '')
// 정적 export 된 배포본은 .html 이 붙고, 개발 서버는 안 붙습니다
const ext = base.startsWith('http://localhost') ? '' : '.html'
const url = (p) => `${base}/${p}${p ? ext : ''}`

const r = createReport('스모크')

async function page(path, wait = 4000) {
  const tab = await openTab(url(path))
  await sleep(wait)
  return tab
}

async function main() {
  const chrome = await launchChrome()
  console.log(`대상: ${base}`)
  console.log(`브라우저: ${chrome.browser}`)

  try {
    // ── 로그인 ──
    r.section('로그인')
    {
      const tab = await page('login')
      const s = await tab.evaluate(`${PAGE_HELPERS}
        const pw = document.querySelector('input[type=password]');
        return {
          heading: document.querySelector('h2')?.innerText,
          hasPw: !!pw, max: pw?.maxLength, ph: pw?.placeholder,
          toggle: byText('비밀번호를 모르겠어요')?.innerText,
        };`)
      r.check('비밀번호 입력칸이 기본 노출', s.hasPw)
      r.check('비밀번호 6자리 제한', s.max === 6, `placeholder="${s.ph}"`)
      r.check('제목 = 이메일로 로그인', s.heading === '이메일로 로그인', s.heading)
      r.check('메일 링크 전환 버튼', !!s.toggle, s.toggle)

      // 6자리 미만은 서버 요청 전에 막혀야 합니다
      const short = await tab.evaluate(`${PAGE_HELPERS}
        document.querySelector('form').noValidate = true;
        setVal(document.querySelector('input[type=email]'), 'nobody@example.com');
        setVal(document.querySelector('input[type=password]'), '123');
        byText('로그인', 'button').click();
        return new Promise(res => setTimeout(() => res(txt()), 900));`)
      r.check('6자리 미만 입력 차단', /숫자 6자리/.test(short),
        (short.match(/비밀번호는[^\n]*/) || [''])[0])

      // 이메일 형식 오류 (네이티브 검증을 끈 상태에서 우리 안내 확인)
      const badEmail = await tab.evaluate(`${PAGE_HELPERS}
        setVal(document.querySelector('input[type=email]'), 'a@b');
        byText('로그인', 'button').click();
        return new Promise(res => setTimeout(() => res(txt()), 900));`)
      r.check('이메일 형식 오류 안내', /이메일 주소를 확인/.test(badEmail),
        (badEmail.match(/이메일 주소를[^\n]*/) || [''])[0])

      const link = await tab.evaluate(`${PAGE_HELPERS}
        byText('비밀번호를 모르겠어요').click();
        return new Promise(res => setTimeout(() => res({
          heading: document.querySelector('h2')?.innerText,
          hasPw: !!document.querySelector('input[type=password]'),
          buttons: [...document.querySelectorAll('button')].map(b => b.innerText).join('|'),
        }), 600));`)
      r.check('메일 링크 모드 전환', link.heading === '메일 링크로 로그인' && !link.hasPw,
        `제목="${link.heading}", 비밀번호칸 숨김=${!link.hasPw}`)
      r.check('버튼이 "로그인 링크 받기"로 변경', /로그인 링크 받기/.test(link.buttons))
      r.check('콘솔 오류 없음', tab.logs.length === 0, tab.logs.join(' / ') || '없음')
      tab.close()
    }

    // ── 둘러보기 ──
    r.section('둘러보기')
    {
      const tab = await page('browse', 5000)
      const s = await tab.evaluate(`${PAGE_HELPERS}
        return {
          loginPill: !!byText('로그인', 'a'),
          picker: !!byText('내 펭귄 고르고 궁합 보기'),
          warn: /불러오지 못했|아직 등록된 펭귄이 없|DB가 연결되지/.test(txt()),
          warnText: (txt().match(/.*(불러오지 못했|아직 등록된 펭귄이 없|DB가 연결되지).*/) || [''])[0],
        };`)
      // ⚠️ 이 항목이 어제의 RLS 버그(로그인하면 펭귄이 전부 안 보임)를 잡습니다
      r.check('프로필 정상 로드 (경고 배너 없음)', !s.warn, s.warnText)
      r.check('비로그인 시 우상단 로그인 버튼', s.loginPill)
      r.check('내 펭귄 고르기 버튼', s.picker)

      const modal = await tab.evaluate(`${PAGE_HELPERS}
        byText('내 펭귄 고르고 궁합 보기').click();
        return new Promise(res => setTimeout(() => res({
          open: /내 펭귄은/.test(txt()),
          count: document.querySelectorAll('.grid button').length,
        }), 800));`)
      r.check('펭귄 고르기 모달 열림', modal.open)
      r.check('모달에 펭귄 목록 표시', modal.count > 0, `${modal.count}마리`)

      const picked = await tab.evaluate(`${PAGE_HELPERS}
        document.querySelectorAll('.grid button')[0].click();
        return new Promise(res => setTimeout(() => res({
          chip: /내 펭귄 바꾸기/.test(txt()),
          sparkle: (txt().match(/✨/g) || []).length,
        }), 1300));`)
      r.check('내 펭귄 선택 반영', picked.chip)
      r.check('궁합 계산 동작 (✨ 표시)', picked.sparkle > 0, `✨ ${picked.sparkle}개`)
      r.check('콘솔 오류 없음', tab.logs.length === 0, tab.logs.join(' / ') || '없음')
      tab.close()
    }

    // ── 등록 ──
    r.section('등록')
    {
      const tab = await page('register')
      const s = await tab.evaluate(`${PAGE_HELPERS}
        const pw = document.querySelector('input[type=password]');
        return {
          hasEmail: !!document.querySelector('input[type=email]'),
          pwMax: pw?.maxLength, pwPh: pw?.placeholder,
          copy: /이 이메일 \\+ 위 비밀번호/.test(txt()),
        };`)
      r.check('이메일 입력칸', s.hasEmail)
      r.check('비밀번호 6자리 입력칸', s.pwMax === 6, `placeholder="${s.pwPh}"`)
      r.check('로그인 안내 문구', s.copy)

      // 필수값 미입력 시 저장되지 않고 안내가 뜨는지
      const empty = await tab.evaluate(`${PAGE_HELPERS}
        const f = document.querySelector('form'); if (f) f.noValidate = true;
        byText('등록하기', 'button')?.click();
        return new Promise(res => setTimeout(() => res(txt()), 900));`)
      r.check('필수값 미입력 시 저장 차단', /꼭 입력해 주세요/.test(empty),
        (empty.match(/[^\n]*꼭 입력해 주세요[^\n]*/) || [''])[0])

      // 출생연도·성별을 채운 뒤 비밀번호 자리수 검증까지 도달시킵니다.
      // (여기까지만 확인하고 저장은 하지 않습니다 — DB 에 아무것도 쓰지 않습니다)
      const shortPw = await tab.evaluate(`${PAGE_HELPERS}
        setVal(document.querySelectorAll('input[type=number]')[0], '1995');
        byText('여성', 'button')?.click();
        setVal(document.querySelector('input[type=password]'), '1234');
        setVal(document.querySelector('input[type=email]'), 'nobody@example.com');
        byText('등록하기', 'button')?.click();
        return new Promise(res => setTimeout(() => res(txt()), 1000));`)
      r.check('비밀번호 6자리 미만 차단', /비밀번호는 숫자 6자리/.test(shortPw),
        (shortPw.match(/[^\n]*비밀번호는[^\n]*/) || ['(다른 검증에서 먼저 막힘)'])[0])
      r.check('콘솔 오류 없음', tab.logs.length === 0, tab.logs.join(' / ') || '없음')
      tab.close()
    }

    // ── 콜백 ──
    r.section('auth/callback (토큰 없이 진입)')
    {
      const tab = await page('auth/callback', 4500)
      const body = await tab.evaluate('return document.body.innerText;')
      r.check('멈추지 않고 안내 표시', body.trim().length > 10,
        body.replace(/\n+/g, ' / ').slice(0, 90))
      r.check('재시도 경로 제공', /다시 받기|다시 받아서|로그인/.test(body))
      r.check('콘솔 오류 없음', tab.logs.length === 0, tab.logs.join(' / ') || '없음')
      tab.close()
    }
  } finally {
    chrome.close()
  }

  process.exit(r.finish() ? 0 : 1)
}

main().catch((err) => {
  console.error(`\n스모크 실행 실패: ${err.message}`)
  process.exit(1)
})
