import { supabase } from '@/lib/supabase'

// 매직링크가 돌아올 주소.
// ⚠️ basePath 는 next.config.ts 와 같아야 합니다 (프로덕션은 /penguin-date)
// ⚠️ 트레일링 슬래시를 붙이면 GitHub Pages 에서 404 가 납니다
const BASE_PATH = process.env.NODE_ENV === 'production' ? '/penguin-date' : ''

export const authCallbackUrl = () =>
  `${window.location.origin}${BASE_PATH}/auth/callback`

// 로그인 전에 "이 펭귄을 연결하려 했다"를 기억해 둡니다.
// 메일 링크가 다른 탭이나 메일 앱에서 열릴 수 있어 sessionStorage 가 아닌 localStorage 를 씁니다
export const CLAIM_TARGET_KEY = 'penguinting-claim-target'

// 계정 로그인 비밀번호와 프로필 관리 비밀번호를 하나로 씁니다 — 숫자 6자리.
// Supabase Auth 의 기본 최소 길이가 6자라 설정을 바꾸지 않고 그대로 통과합니다
export const PASSWORD_PATTERN = /^\d{6}$/
export const PASSWORD_HINT = '숫자 6자리'

export type MagicLinkResult = 'sent' | 'no-db' | 'rate-limited'

// 입력한 이메일로 로그인 링크를 보냅니다 (비밀번호 없는 로그인).
// 계정이 없으면 자동으로 만들어집니다
export async function sendMagicLink(email: string): Promise<MagicLinkResult> {
  if (!supabase) return 'no-db'

  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: authCallbackUrl() },
  })

  if (error) {
    // 같은 주소로 연달아 요청하면 Supabase 가 막습니다
    if (error.status === 429) return 'rate-limited'
    throw new Error(`로그인 링크 발송 실패: ${error.message}`)
  }
  return 'sent'
}

// 이메일 + 6자리 비밀번호로 로그인 (메일을 안 거치는 평소 경로)
export type PasswordLoginResult =
  | 'ok'
  | 'no-db'
  | 'wrong'
  | 'not-confirmed'
  | 'rate-limited'

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<PasswordLoginResult> {
  if (!supabase) return 'no-db'

  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  })
  if (!error) return 'ok'

  if (error.status === 429) return 'rate-limited'
  // 확인 메일의 링크를 아직 안 누른 계정
  if (error.code === 'email_not_confirmed') return 'not-confirmed'
  return 'wrong'
}

// 로그인한 계정에 비밀번호를 정합니다.
// 펭귄을 연결할 때 입력한 6자리를 그대로 계정 비밀번호로 삼아,
// 비밀번호가 두 개로 갈라지지 않게 합니다
export async function setAccountPassword(password: string): Promise<boolean> {
  if (!supabase) return false
  const { error } = await supabase.auth.updateUser({ password })
  return !error
}

// 신규 등록 — 계정을 만들면서 비밀번호까지 함께 정합니다.
// 확인 메일의 링크를 누르면 세션이 생기고 펭귄이 연결됩니다
export type SignUpResult =
  | 'sent'
  | 'logged-in'
  | 'no-db'
  | 'rate-limited'
  | 'already-exists'

export async function signUpWithPassword(
  email: string,
  password: string,
): Promise<SignUpResult> {
  if (!supabase) return 'no-db'

  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { emailRedirectTo: authCallbackUrl() },
  })

  if (error) {
    if (error.status === 429) return 'rate-limited'
    if (error.code === 'user_already_exists') return 'already-exists'
    throw new Error(`계정 만들기 실패: ${error.message}`)
  }

  // 이미 쓰이는 주소면 Supabase 가 계정 존재를 숨기려고 빈 사용자를 돌려줍니다
  if (data.user && data.user.identities?.length === 0) return 'already-exists'
  // 프로젝트에서 "Confirm email" 을 꺼두면 메일 없이 바로 세션이 생깁니다
  if (data.session) return 'logged-in'
  return 'sent'
}

export interface SessionInfo {
  loggedIn: boolean
  /** 로그인한 계정의 이메일 (로그인 전이면 null) */
  email: string | null
}

// 로그인 상태와 이메일을 한 번에. 세션은 저장소에서 읽으므로 추가 호출이 없습니다
export async function currentSession(): Promise<SessionInfo> {
  if (!supabase) return { loggedIn: false, email: null }
  const { data } = await supabase.auth.getSession()
  return {
    loggedIn: data.session != null,
    email: data.session?.user.email ?? null,
  }
}

export async function isLoggedIn(): Promise<boolean> {
  if (!supabase) return false
  const { data } = await supabase.auth.getSession()
  return data.session != null
}

export async function signOut() {
  if (!supabase) return
  await supabase.auth.signOut()
}

// 로그인/로그아웃을 화면이 따라갈 수 있게 구독합니다
export function onAuthChange(callback: (loggedIn: boolean) => void) {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session != null)
  })
  return () => data.subscription.unsubscribe()
}

// 등록할 때 넣어둔 이메일과 로그인한 계정이 같은 펭귄을 찾아 연결합니다.
// 메일을 다른 기기에서 열어도 동작합니다. 연결된(또는 이미 연결돼 있던) id 를 돌려줍니다
export async function claimPendingProfile(): Promise<string | null> {
  if (!supabase) return null

  const { data, error } = await supabase.rpc('claim_pending_profile')
  if (error) throw new Error(`계정 연결 실패: ${error.message}`)
  return (data as string | null) ?? null
}

export type ClaimResult = 'ok' | 'wrong-password' | 'no-db'

// 기존 비밀번호 프로필을 내 계정으로 가져오기 (6자리 비밀번호로 본인 확인)
export async function claimProfileWithPassword(
  id: string,
  password: string,
): Promise<ClaimResult> {
  if (!supabase) return 'no-db'

  const { data, error } = await supabase.rpc('claim_profile', {
    p_id: id,
    p_password: password,
  })

  if (error) throw new Error(error.message)
  return data === true ? 'ok' : 'wrong-password'
}

// 내 계정에 연결된 펭귄 id (로그인 전이거나 없으면 null)
export async function fetchMyProfileId(): Promise<string | null> {
  if (!supabase) return null

  const { data, error } = await supabase.rpc('my_profile_id')
  if (error) throw new Error(error.message)
  return (data as string | null) ?? null
}
