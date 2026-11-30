import { existsSync, readFileSync } from 'node:fs'

// 확인 결과를 모아 한 번에 보고합니다
export function createReport(title) {
  const rows = []
  let section = ''

  return {
    section(name) {
      section = name
      console.log(`\n[${name}]`)
    },
    check(name, pass, detail = '') {
      rows.push({ section, name, pass, detail })
      console.log(`  ${pass ? '✓' : '✗'} ${name}${detail ? `  — ${detail}` : ''}`)
      return pass
    },
    note(message) {
      console.log(`  · ${message}`)
    },
    // 실패가 있으면 종료 코드 1 — CI 나 배포 전 확인에 그대로 쓸 수 있습니다
    finish() {
      const failed = rows.filter((r) => !r.pass)
      console.log(`\n${'='.repeat(56)}`)
      console.log(`${title} — 통과 ${rows.length - failed.length}/${rows.length}`)
      if (failed.length) {
        console.log('\n실패:')
        for (const f of failed) {
          console.log(`  ✗ [${f.section}] ${f.name}${f.detail ? `  — ${f.detail}` : ''}`)
        }
      }
      return failed.length === 0
    },
  }
}

// .env.local 을 읽습니다 (dotenv 없이)
export function loadEnv(path = '.env.local') {
  if (!existsSync(path)) return {}
  const out = {}
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return out
}
