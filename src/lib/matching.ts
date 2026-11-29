import { ACCOUNT_SESSION } from '@/lib/editAuth'
import type { Profile } from '@/types'

// 내가 고른 펭귄은 기기에만 저장합니다 (로그인하지 않아도 궁합을 볼 수 있게)
// 궁합(✨)을 보는 데는 신원 확인이 필요 없어서 이 값만으로 충분합니다
export const MY_PROFILE_KEY = 'penguin-my-profile'

// 관심 보내기처럼 실제로 "나"임을 증명해야 하는 동작에는 비밀번호가 필요합니다.
// 매번 묻지 않도록 확인된 비밀번호를 탭을 여는 동안만 sessionStorage 에 둡니다
// (관리자 페이지와 같은 패턴 — 새로고침하면 다시 확인합니다)
const MY_SESSION_KEY = 'penguin-my-session'

interface MySession {
  id: string
  password: string
}

export function getMySession(): MySession | null {
  try {
    const raw = sessionStorage.getItem(MY_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as MySession
    return parsed.id && parsed.password ? parsed : null
  } catch {
    return null
  }
}

export function setMySession(id: string, password: string) {
  sessionStorage.setItem(MY_SESSION_KEY, JSON.stringify({ id, password }))
}

export function clearMySession() {
  sessionStorage.removeItem(MY_SESSION_KEY)
}

// 관심 보내기·목록 조회에 쓸 자격 증명을 고릅니다.
// 로그인해서 계정에 연결해 둔 펭귄이면 비밀번호가 필요 없고(DB 쪽 can_manage() 가
// auth.uid() 로 확인합니다), 아니면 탭에 보관해 둔 비밀번호를 씁니다.
// 둘 다 없으면 null — 그때 비밀번호를 물어봅니다
export function myCredential(
  myId: string,
  ownedId: string | null,
): string | null {
  if (ownedId != null && ownedId === myId) return ACCOUNT_SESSION
  const session = getMySession()
  return session && session.id === myId ? session.password : null
}

export interface Compatibility {
  /** 지정된 조건이 모두 양방향으로 맞는지 */
  isMatch: boolean
  /** 맞은 조건 이름 (예: ['나이', '키']) */
  reasons: string[]
}

// 값이 없으면 판단할 수 없으므로 통과시킵니다 ("상관없음"으로 봅니다)
function inRange(
  value: number | null,
  min: number | null,
  max: number | null,
): boolean {
  if (value == null) return true
  if (min != null && value < min) return false
  if (max != null && value > max) return false
  return true
}

const specified = (...values: (number | null)[]) =>
  values.some((v) => v != null)

/**
 * 두 펭귄의 이상형 조건이 **양방향으로** 맞는지 봅니다.
 * (내 조건에 상대가 맞고, 상대 조건에도 내가 맞아야 합니다)
 *
 * 조건을 아무도 안 적었으면 "잘 맞는다"는 근거가 없으므로 매칭으로 치지 않습니다.
 * 이성끼리만 계산합니다.
 */
export function compatibility(me: Profile, other: Profile): Compatibility {
  const none: Compatibility = { isMatch: false, reasons: [] }

  if (me.id === other.id) return none
  if (me.gender === other.gender) return none
  if (!other.isActive) return none

  const reasons: string[] = []

  // ── 나이 ──
  const yearAsked = specified(
    me.idealBirthYearMin,
    me.idealBirthYearMax,
    other.idealBirthYearMin,
    other.idealBirthYearMax,
  )
  if (yearAsked) {
    const ok =
      inRange(other.birthYear, me.idealBirthYearMin, me.idealBirthYearMax) &&
      inRange(me.birthYear, other.idealBirthYearMin, other.idealBirthYearMax)
    if (!ok) return none
    reasons.push('나이')
  }

  // ── 키 ──
  const heightAsked = specified(
    me.idealHeightMin,
    me.idealHeightMax,
    other.idealHeightMin,
    other.idealHeightMax,
  )
  if (heightAsked) {
    const ok =
      inRange(other.height, me.idealHeightMin, me.idealHeightMax) &&
      inRange(me.height, other.idealHeightMin, other.idealHeightMax)
    if (!ok) return none
    reasons.push('키')
  }

  // 확인할 조건이 하나도 없었으면 근거가 없는 것으로 봅니다
  return reasons.length > 0 ? { isMatch: true, reasons } : none
}
