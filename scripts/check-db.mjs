#!/usr/bin/env node
// 펭귄팅 DB 검증 — 마이그레이션이 실제로 적용됐는지, 보안 설정이 새지 않는지
// Supabase 에 직접 물어서 확인합니다.
//
//   npm run check-db            기본 — 흔적을 남기지 않습니다
//   npm run check-db -- --lock  5회 잠금 테스트까지 (아래 주의 참고)
//
// 공개 anon 키만 씁니다 (친구들 브라우저와 똑같은 권한).
// 쓰기 검증은 일회용 프로필로 하고 끝나면 지웁니다.
//
// ⚠️ 5회 잠금 테스트는 기본에서 빠져 있습니다.
//    잠금이 걸린 프로필은 10분간 삭제가 거부되고(그게 그 기능입니다),
//    비활성 프로필도 둘러보기에서 "쉬는 중"으로 **그대로 보입니다**.
//    즉 배포 전마다 돌리면 친구들 화면에 10분씩 검증용 펭귄이 뜹니다.
//    비밀번호·잠금 관련 SQL 을 고쳤을 때만 --lock 으로 돌리고,
//    그때는 10분을 기다리거나 /admin 에서 지워주세요.
import { createReport, loadEnv } from './lib/report.mjs'

const env = { ...loadEnv(), ...process.env }
const URL_BASE = env.NEXT_PUBLIC_SUPABASE_URL
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!URL_BASE || !ANON) {
  console.error('.env.local 에 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY 가 필요해요')
  process.exit(1)
}

const H = {
  apikey: ANON,
  Authorization: `Bearer ${ANON}`,
  'Content-Type': 'application/json',
}

const rest = (path, init = {}) =>
  fetch(`${URL_BASE}/rest/v1/${path}`, { ...init, headers: { ...H, ...init.headers } })

const rpc = (name, body = {}) =>
  rest(`rpc/${name}`, { method: 'POST', body: JSON.stringify(body) })

const asBool = async (res) => (res.ok ? (await res.json()) === true : false)

const WITH_LOCK_TEST = process.argv.includes('--lock')

const r = createReport('DB 검증')
const ZERO = '00000000-0000-0000-0000-000000000000'
const TEST_PREFIX = '__검증용'
// 비밀번호를 고정해 둡니다 — 이전 실행이 남긴 프로필도 정리할 수 있어야 합니다.
// '002468' 은 4자리 호환 테스트에서 승격된 값, '2468' 은 승격 전 값입니다
const TEST_PW = '135790'
// 후보는 2개까지만 — 삭제 시도도 비밀번호 시도로 집계되므로 5회 한도를 넘기면
// 스스로 잠금을 걸게 됩니다. '002468' 은 4자리 호환 테스트에서 승격된 값입니다
const KNOWN_PW = [TEST_PW, '002468']

// ── 일회용 프로필 ────────────────────────────────────────────
// ⚠️ Prefer: return=representation 은 쓸 수 없습니다 — PostgREST 가 모든 컬럼에
//    SELECT 권한을 요구하는데 password 등은 일부러 막혀 있습니다.
//    그래서 이름을 직접 만들어 넘기고, 그 이름으로 다시 찾습니다
async function createTestProfile({ password, pendingEmail } = {}) {
  const name = `${TEST_PREFIX}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const res = await rest('profiles', {
    method: 'POST',
    body: JSON.stringify({
      name,
      birth_year: 1995,
      gender: 'female',
      height: 165,
      job: '검증',
      mbti: 'INTJ',
      residence: '서울',
      drinking: '보통이에요',
      smoking: '비흡연자',
      religion: '무교',
      ideal_appearance: '-',
      ideal_must_have: '-',
      relationship: '지인',
      bio: '자동 검증용 임시 프로필',
      penguin_look: {},
      // 비활성으로 둬도 둘러보기에서 "쉬는 중"으로 보입니다 (숨겨지지 않습니다).
      // 그래도 관심 보내기 대상에서는 빠지므로 비활성으로 만듭니다
      is_active: false,
      password: password ?? TEST_PW,
      ...(pendingEmail ? { pending_email: pendingEmail } : {}),
    }),
  })

  if (!res.ok) return { ok: false, name, status: res.status, body: await res.text() }

  const found = await rest(`profiles?select=id&name=eq.${encodeURIComponent(name)}`)
  const rows = found.ok ? await found.json() : []
  if (rows.length !== 1) return { ok: false, name, status: 0, body: '생성 후 조회 실패' }
  return { ok: true, name, id: rows[0].id }
}

async function findTestProfiles() {
  const res = await rest(
    `profiles?select=id,name&name=like.${encodeURIComponent(TEST_PREFIX + '%')}`,
  )
  return res.ok ? res.json() : []
}

// 검증용 프로필을 지웁니다.
//
// ⚠️ 삭제 시도 자체가 비밀번호 시도로 집계됩니다. 틀린 비밀번호를 여러 개
//    돌려보거나 재시도를 반복하면 5회를 넘겨 **스스로 10분 잠금을 걸고,
//    매번 갱신해 영구히 못 지우는 상태**가 됩니다. 그래서:
//      1) 지우기 전에 잠금 상태를 먼저 확인하고, 잠겨 있으면 **시도하지 않습니다**
//      2) 후보 비밀번호는 2개까지만 (5회 한도 안쪽)
//      3) 실패해도 재시도하지 않고 보고만 합니다 — 다음 실행 때 지워집니다
async function cleanup() {
  const rows = await findTestProfiles()
  const skipped = []

  for (const row of rows) {
    // 잠긴 프로필은 건드리지 않습니다 (시도하면 잠금이 갱신됩니다)
    const secs = Number(await (await rpc('password_lock_seconds', { p_id: row.id })).json())
    if (secs > 0) {
      skipped.push({ name: row.name, seconds: secs, reason: 'locked' })
      continue
    }

    let gone = false
    for (const pw of KNOWN_PW) {
      if (await asBool(await rpc('delete_profile', { p_id: row.id, p_password: pw }))) {
        gone = true
        break
      }
    }
    if (!gone) skipped.push({ name: row.name, seconds: 0, reason: 'password' })
  }

  const left = await findTestProfiles()
  return { removed: rows.length - left.length, left, skipped }
}

async function main() {
  console.log(`대상: ${URL_BASE}`)

  // 이전 실행이 남긴 검증용 프로필을 먼저 치웁니다 (잠금이 풀렸으면 삭제됩니다)
  const before = await cleanup()
  if (before.removed > 0) console.log(`이전 검증용 프로필 ${before.removed}개 정리`)

  // ── 1) 코드가 쓰는 RPC 가 모두 있는지 ──
  // 404 = 그 이름·시그니처의 함수가 없음 → 마이그레이션 미실행.
  // 그래서 각 함수를 **실제 시그니처대로** 불러야 의미가 있습니다
  r.section('RPC 존재 확인')
  const RPCS = [
    ['my_profile_id', {}],
    ['password_lock_seconds', { p_id: ZERO }],
    ['verify_profile_password', { p_id: ZERO, p_password: TEST_PW }],
    [
      'update_profile',
      {
        p_id: ZERO, p_password: TEST_PW, p_name: 'x', p_birth_year: 1995,
        p_gender: 'female', p_height: 165, p_job: 'x', p_mbti: 'INTJ',
        p_residence: '서울', p_hobbies: null, p_drinking: '보통이에요',
        p_smoking: '비흡연자', p_religion: '무교',
        p_ideal_birth_year_min: null, p_ideal_birth_year_max: null,
        p_ideal_height_min: null, p_ideal_height_max: null,
        p_ideal_appearance: '-', p_ideal_must_have: '-', p_matchmaker_id: null,
        p_relationship: '지인', p_bio: 'x', p_penguin_look: {},
      },
    ],
    ['delete_profile', { p_id: ZERO, p_password: TEST_PW }],
    ['set_profile_active', { p_id: ZERO, p_password: TEST_PW, p_active: true }],
    ['send_like', { p_from_id: ZERO, p_password: TEST_PW, p_to_id: ZERO, p_message: null }],
    ['fetch_pebble_box', { p_id: ZERO, p_password: TEST_PW }],
    ['cancel_like', { p_from_id: ZERO, p_password: TEST_PW, p_to_id: ZERO }],
    ['admin_list_pebbles', { p_password: TEST_PW }],
    ['admin_cancel_match', { p_password: TEST_PW, p_match_id: ZERO }],
    ['admin_reset_password', { p_password: TEST_PW, p_profile_id: ZERO }],
    ['set_profile_password', { p_id: ZERO, p_new: TEST_PW }],
    ['claim_pending_profile', {}],
    ['claim_profile', { p_id: ZERO, p_password: TEST_PW }],
    ['fetch_likes_sent', { p_id: ZERO, p_password: TEST_PW }],
    ['fetch_likes_received', { p_id: ZERO, p_password: TEST_PW }],
    ['fetch_my_matches', { p_id: ZERO, p_password: TEST_PW }],
    // submit_bug_report 는 부르면 실제 행이 생기므로 관리자 조회로 마이그레이션 여부만 봅니다
    ['admin_list_bug_reports', { p_password: TEST_PW }],
  ]
  for (const [name, body] of RPCS) {
    const res = await rpc(name, body)
    r.check(
      name,
      res.status !== 404,
      res.status === 404 ? '함수 없음 — 마이그레이션 미실행' : `HTTP ${res.status}`,
    )
  }

  // ── 2) 조회 권한 ──
  // 어제의 버그: 정책이 `to anon` 에만 걸려 있어 로그인하면 전부 안 보였습니다.
  // anon 으로는 재현되지 않아, 정책에 authenticated 가 포함됐는지는
  // 스모크(둘러보기 경고 배너)와 실제 로그인 확인이 맡습니다
  r.section('조회 권한')
  {
    const res = await rest('profiles?select=id,name,user_id,is_active&limit=50')
    const rows = res.ok ? await res.json() : []
    r.check('프로필 조회 가능', res.ok, `HTTP ${res.status}`)
    r.check('프로필이 비어 있지 않음', rows.length > 0, `${rows.length}개`)
    const mm = await rest('matchmakers?select=id,name')
    r.check('주선자 조회 가능', mm.ok, `HTTP ${mm.status}`)
  }

  // ── 3) 보안: 민감 컬럼·함수가 새지 않아야 합니다 ──
  r.section('보안 — 민감 정보 비공개')
  for (const col of ['password', 'pending_email']) {
    const res = await rest(`profiles?select=${col}&limit=1`)
    r.check(
      `${col} 가 anon 에 노출되지 않음`,
      !res.ok,
      res.ok ? '⚠️ 읽힙니다!' : `거부됨 (HTTP ${res.status})`,
    )
  }
  {
    const res = await rest('pebble_wallets?select=profile_id&limit=1')
    r.check(
      'pebble_wallets 가 anon 에 노출되지 않음',
      !res.ok,
      res.ok ? '⚠️ 읽힙니다!' : `거부됨 (HTTP ${res.status})`,
    )
  }
  {
    const res = await rest('bug_reports?select=id&limit=1')
    r.check(
      'bug_reports 가 anon 에 노출되지 않음',
      !res.ok,
      res.ok ? '⚠️ 읽힙니다!' : `거부됨 (HTTP ${res.status})`,
    )
  }
  // 실제 시그니처로 불러야 "권한 없음(401/403)"과 "시그니처 불일치(404)"가 구분됩니다
  for (const [fn, body] of [
    ['can_manage', { p_id: ZERO, p_password: TEST_PW }],
    ['password_matches', { p_stored: 'x', p_input: 'y' }],
  ]) {
    const res = await rpc(fn, body)
    r.check(
      `${fn} 직접 호출 차단`,
      [401, 403, 404].includes(res.status),
      res.ok ? '⚠️ 호출됩니다!' : `거부됨 (HTTP ${res.status})`,
    )
  }

  // ── 4) 비밀번호 검증 ──
  r.section('비밀번호')
  {
    const p = await createTestProfile()
    if (r.check('검증용 프로필 생성', p.ok, p.ok ? p.name : `HTTP ${p.status} ${p.body?.slice(0, 100)}`)) {
      r.check('맞는 비밀번호 통과',
        await asBool(await rpc('verify_profile_password', { p_id: p.id, p_password: TEST_PW })))
      // 실패 1회만 — 5회를 넘기면 잠금이 걸려 이 프로필을 못 지웁니다
      r.check('틀린 비밀번호 거부',
        !(await asBool(await rpc('verify_profile_password', { p_id: p.id, p_password: '000001' }))))
      r.check('1회 실패로는 잠기지 않음',
        Number(await (await rpc('password_lock_seconds', { p_id: p.id })).json()) === 0)
    }
  }

  // ── 4-b) 5회 잠금 (--lock 일 때만) ──
  // 잠긴 프로필은 10분간 못 지우고, 그동안 둘러보기에 "쉬는 중"으로 보입니다.
  // 그래서 기본 실행에서는 건너뜁니다
  if (WITH_LOCK_TEST) {
    r.section('5회 잠금 (--lock)')
    const p = await createTestProfile()
    if (r.check('검증용 프로필 생성', p.ok, p.ok ? p.name : `HTTP ${p.status}`)) {
      for (let i = 0; i < 5; i++) {
        await rpc('verify_profile_password', { p_id: p.id, p_password: '000001' })
      }
      const secs = Number(await (await rpc('password_lock_seconds', { p_id: p.id })).json())
      r.check('5회 실패 시 잠금', secs > 0, `${secs}초 남음`)
      r.check('잠금 중에는 맞는 비밀번호도 거부',
        !(await asBool(await rpc('verify_profile_password', { p_id: p.id, p_password: TEST_PW }))))
      r.note(`${p.name} — 10분간 지울 수 없습니다. 둘러보기에 "쉬는 중"으로 보이니`)
      r.note('  급하면 /admin 에서 지우고, 아니면 10분 뒤 npm run check-db 를 한 번 더 돌리세요')
    }
  } else {
    r.section('5회 잠금')
    r.note('건너뜀 — 잠긴 프로필이 10분간 지워지지 않고 둘러보기에 보입니다')
    r.note('  비밀번호·잠금 SQL 을 고쳤다면: npm run check-db -- --lock')
  }

  // ── 5) 기존 4자리 → 00 + 4자리 호환 및 자동 승격 ──
  r.section('4자리 호환 (앞에 00)')
  {
    const p = await createTestProfile({ password: '2468' }) // 예전 방식으로 저장된 프로필
    if (r.check('4자리 프로필 생성', p.ok, p.ok ? p.name : `HTTP ${p.status} ${p.body?.slice(0, 100)}`)) {
      r.check('00 + 기존 4자리로 통과',
        await asBool(await rpc('verify_profile_password', { p_id: p.id, p_password: '002468' })))
      // 통과하는 순간 6자리로 승격되므로, 예전 4자리는 더 이상 안 됩니다
      r.check('승격 후 예전 4자리는 거부',
        !(await asBool(await rpc('verify_profile_password', { p_id: p.id, p_password: '2468' }))))
      r.check('승격된 6자리로 계속 통과',
        await asBool(await rpc('verify_profile_password', { p_id: p.id, p_password: '002468' })))
    }
  }

  // ── 6) 중복 이메일 차단 (부분 unique 인덱스) ──
  r.section('중복 이메일 차단')
  {
    const email = `__verify-${Date.now()}@example.invalid`
    const first = await createTestProfile({ pendingEmail: email })
    if (r.check('같은 이메일 1번째 등록', first.ok,
      first.ok ? '' : `HTTP ${first.status} ${first.body?.slice(0, 100)}`)) {
      const second = await createTestProfile({ pendingEmail: email })
      const blocked = !second.ok && /23505|duplicate key|pending_email/i.test(second.body ?? '')
      r.check('같은 이메일 2번째 등록 차단', blocked,
        second.ok
          ? '⚠️ 두 번째도 생성됐습니다 — profiles_pending_email_uniq 인덱스 미적용'
          : `거부됨 (HTTP ${second.status})`)
    }
  }

  // ── 정리 ──
  r.section('정리')
  const c = await cleanup()
  // 잠금 테스트를 한 프로필은 10분간 삭제가 거부됩니다 (정상 동작).
  // is_active: false 로 만들었으므로 둘러보기에는 보이지 않고,
  // 다음 실행 시작 때 정리됩니다
  const lockedOnly = c.skipped.every((x) => x.reason === 'locked')
  r.check('검증용 프로필 정리', c.left.length === 0 || lockedOnly,
    c.left.length === 0 ? `${c.removed}개 삭제` : `${c.removed}개 삭제, ${c.skipped.length}개 보류`)
  for (const x of c.skipped) {
    r.note(
      x.reason === 'locked'
        ? `${x.name} — 잠금 ${Math.ceil(x.seconds / 60)}분 남음, 시도하지 않고 넘깁니다 (비활성, 다음 실행 때 정리)`
        : `${x.name} — 비밀번호를 몰라 지우지 못했습니다. 관리자 화면(/admin)에서 지워주세요`,
    )
  }

  process.exit(r.finish() ? 0 : 1)
}

main().catch(async (err) => {
  console.error(`\n검증 실행 실패: ${err.message}`)
  try {
    const c = await cleanup()
    console.error(`정리: ${c.removed}개 삭제, 남음 ${c.left.length}개`)
  } catch {}
  process.exit(1)
})
