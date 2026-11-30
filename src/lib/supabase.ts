import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { normalizeLook } from '@/config/penguinLook'
import type { Matchmaker, Profile } from '@/types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

// env 미설정 시 null — 호출하는 쪽에서 샘플 데이터로 대체합니다
export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null

// 화면에서 쓰는 프로필 컬럼 목록.
// password 는 절대 포함하지 않습니다 (DB에서도 anon 에게 password 컬럼 조회 권한이 없어서
// '*' 로 조회하면 권한 오류가 납니다 — docs/supabase-migration-hide-password.sql)
const PROFILE_COLUMNS = [
  'id',
  'name',
  'birth_year',
  'gender',
  'height',
  'job',
  'mbti',
  'residence',
  'hobbies',
  'drinking',
  'smoking',
  'religion',
  'ideal_birth_year_min',
  'ideal_birth_year_max',
  'ideal_height_min',
  'ideal_height_max',
  'ideal_appearance',
  'ideal_must_have',
  'matchmaker_id',
  'relationship',
  'bio',
  'penguin_look',
  'is_active',
  'user_id',
  'created_at',
].join(', ')

// 주선자 이름 조인까지 포함한 조회 구문
const PROFILE_SELECT = `${PROFILE_COLUMNS}, matchmakers(name)`

// profiles 테이블 row (snake_case) ↔ 앱 타입 (camelCase) 변환
interface ProfileRow {
  id: string
  name: string
  birth_year: number
  gender: 'male' | 'female'
  height: number | null
  job: string
  mbti: string
  residence: string
  hobbies: string
  drinking: string
  smoking: string
  religion: string
  ideal_birth_year_min: number | null
  ideal_birth_year_max: number | null
  ideal_height_min: number | null
  ideal_height_max: number | null
  ideal_appearance: string
  ideal_must_have: string
  matchmaker_id: string | null
  relationship: string
  bio: string
  penguin_look: unknown | null
  is_active: boolean
  user_id: string | null
  created_at: string
  matchmakers: { name: string } | null // 주선자 조인 결과
}

// 수정/삭제 폼에서 다루는 프로필 필드 (id, 등록일, 조인 결과, 활성화 여부 제외)
type ProfileInput = Omit<
  Profile,
  'id' | 'createdAt' | 'matchmakerName' | 'isActive' | 'userId'
>

export type MutationResult = 'ok' | 'wrong-password' | 'no-db'

const toProfile = (row: ProfileRow): Profile => ({
  id: row.id,
  name: row.name,
  birthYear: row.birth_year,
  gender: row.gender,
  height: row.height,
  job: row.job,
  mbti: row.mbti,
  residence: row.residence,
  hobbies: row.hobbies ?? null,
  drinking: row.drinking,
  smoking: row.smoking,
  religion: row.religion,
  idealBirthYearMin: row.ideal_birth_year_min,
  idealBirthYearMax: row.ideal_birth_year_max,
  idealHeightMin: row.ideal_height_min,
  idealHeightMax: row.ideal_height_max,
  idealAppearance: row.ideal_appearance,
  idealMustHave: row.ideal_must_have,
  matchmakerId: row.matchmaker_id,
  matchmakerName: row.matchmakers?.name ?? '',
  relationship: row.relationship,
  bio: row.bio,
  penguinLook: row.penguin_look ? normalizeLook(row.penguin_look) : null,
  isActive: row.is_active,
  userId: row.user_id,
  createdAt: row.created_at,
})

// 전체 프로필 목록 조회 (최신 등록 순, 주선자 이름 포함). DB 미설정 시 null 반환
export async function fetchProfiles(): Promise<Profile[] | null> {
  if (!supabase) return null

  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_SELECT)
    .order('is_active', { ascending: false }) // 비활성 프로필은 아래로
    .order('created_at', { ascending: false })

  if (error) throw new Error(`프로필 조회 실패: ${error.message}`)
  return (data as unknown as ProfileRow[]).map(toProfile)
}

// 단일 프로필 조회 (주선자 이름 포함). DB 미설정이거나 없는 id면 null 반환
export async function fetchProfileById(id: string): Promise<Profile | null> {
  if (!supabase) return null

  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_SELECT)
    .eq('id', id)
    .maybeSingle()

  if (error) throw new Error(`프로필 조회 실패: ${error.message}`)
  return data ? toProfile(data as unknown as ProfileRow) : null
}

// 주선자 목록 조회 (이름순). DB 미설정 시 null 반환
export async function fetchMatchmakers(): Promise<Matchmaker[] | null> {
  if (!supabase) return null

  const { data, error } = await supabase
    .from('matchmakers')
    .select('id, name')
    .order('name', { ascending: true })

  if (error) throw new Error(`주선자 목록 조회 실패: ${error.message}`)
  return data as Matchmaker[]
}

// 프로필 등록. DB 미설정 시 false 반환
// pendingEmail: 매직링크를 눌러 계정이 연결될 때까지만 쓰는 임시 이메일
// (anon 은 이 컬럼을 읽지 못합니다 — docs/supabase-migration-auth.sql 참고)
// email-taken: 같은 이메일로 아직 연결 안 된 펭귄이 이미 있습니다
// (profiles_pending_email_uniq 부분 unique 인덱스가 DB 에서 막아줍니다)
export type InsertProfileResult = 'ok' | 'no-db' | 'email-taken'

export async function insertProfile(
  profile: ProfileInput,
  password: string,
  pendingEmail: string,
): Promise<InsertProfileResult> {
  if (!supabase) return 'no-db'

  const { error } = await supabase.from('profiles').insert({
    password,
    pending_email: pendingEmail.trim().toLowerCase(),
    name: profile.name,
    birth_year: profile.birthYear,
    gender: profile.gender,
    height: profile.height,
    job: profile.job,
    mbti: profile.mbti,
    residence: profile.residence,
    hobbies: profile.hobbies || null,
    drinking: profile.drinking,
    smoking: profile.smoking,
    religion: profile.religion,
    ideal_birth_year_min: profile.idealBirthYearMin,
    ideal_birth_year_max: profile.idealBirthYearMax,
    ideal_height_min: profile.idealHeightMin,
    ideal_height_max: profile.idealHeightMax,
    ideal_appearance: profile.idealAppearance,
    ideal_must_have: profile.idealMustHave,
    matchmaker_id: profile.matchmakerId,
    relationship: profile.relationship,
    bio: profile.bio,
    penguin_look: profile.penguinLook,
  })

  if (error) {
    // 23505 = unique 위반. 이메일 인덱스 때문이면 중복 등록입니다
    if (error.code === '23505' && error.message.includes('pending_email')) {
      return 'email-taken'
    }
    throw new Error(`프로필 등록 실패: ${error.message}`)
  }
  return 'ok'
}

// 비밀번호 검증 (RPC). DB 미설정 시 null 반환
export async function verifyProfilePassword(
  id: string,
  password: string,
): Promise<boolean | null> {
  if (!supabase) return null

  const { data, error } = await supabase.rpc('verify_profile_password', {
    p_id: id,
    p_password: password,
  })

  if (error) throw new Error(`비밀번호 확인 실패: ${error.message}`)
  return data === true
}

// 비밀번호를 5번 틀려 잠긴 경우 남은 시간(초). 잠기지 않았으면 0
export async function passwordLockSeconds(id: string): Promise<number> {
  if (!supabase) return 0

  const { data, error } = await supabase.rpc('password_lock_seconds', {
    p_id: id,
  })
  // 아직 마이그레이션을 안 돌렸으면 이 함수가 없습니다 — 잠금 없음으로 봅니다
  if (error) return 0
  return Number(data ?? 0)
}

// 비밀번호가 틀렸을 때 보여줄 문구.
// 잠긴 상태면 남은 시간을 알려줘서 "왜 맞는 비번도 안 되지?" 를 없앱니다
export async function wrongPasswordMessage(id: string): Promise<string> {
  const seconds = await passwordLockSeconds(id)
  if (seconds <= 0) return '비밀번호가 일치하지 않아요 🐧'
  return `비밀번호를 5번 틀렸어요. ${Math.ceil(seconds / 60)}분 후에 다시 시도해 주세요 🐧`
}

// 프로필 비밀번호 변경 (RPC, 로그인한 본인만).
// 계정(auth.users) 비밀번호는 호출하는 쪽에서 setAccountPassword 로 함께 맞춥니다
export async function setProfilePassword(
  id: string,
  password: string,
): Promise<boolean> {
  if (!supabase) return false

  const { data, error } = await supabase.rpc('set_profile_password', {
    p_id: id,
    p_new: password,
  })

  if (error) throw new Error(error.message)
  return data === true
}

// 프로필 수정 (RPC, 비밀번호 일치 시에만 서버에서 수정됨)
export async function updateProfile(
  id: string,
  password: string,
  profile: ProfileInput,
): Promise<MutationResult> {
  if (!supabase) return 'no-db'

  const { data, error } = await supabase.rpc('update_profile', {
    p_id: id,
    p_password: password,
    p_name: profile.name,
    p_birth_year: profile.birthYear,
    p_gender: profile.gender,
    p_height: profile.height,
    p_job: profile.job,
    p_mbti: profile.mbti,
    p_residence: profile.residence,
    p_hobbies: profile.hobbies || null,
    p_drinking: profile.drinking,
    p_smoking: profile.smoking,
    p_religion: profile.religion,
    p_ideal_birth_year_min: profile.idealBirthYearMin,
    p_ideal_birth_year_max: profile.idealBirthYearMax,
    p_ideal_height_min: profile.idealHeightMin,
    p_ideal_height_max: profile.idealHeightMax,
    p_ideal_appearance: profile.idealAppearance,
    p_ideal_must_have: profile.idealMustHave,
    p_matchmaker_id: profile.matchmakerId,
    p_relationship: profile.relationship,
    p_bio: profile.bio,
    p_penguin_look: profile.penguinLook,
  })

  if (error) throw new Error(`프로필 수정 실패: ${error.message}`)
  return data === true ? 'ok' : 'wrong-password'
}

// 프로필 삭제 (RPC, 비밀번호 일치 시에만)
export async function deleteProfile(
  id: string,
  password: string,
): Promise<MutationResult> {
  if (!supabase) return 'no-db'

  const { data, error } = await supabase.rpc('delete_profile', {
    p_id: id,
    p_password: password,
  })

  if (error) throw new Error(`프로필 삭제 실패: ${error.message}`)
  return data === true ? 'ok' : 'wrong-password'
}

// 프로필 활성화/비활성화 (RPC, 비밀번호 일치 시에만)
export async function setProfileActive(
  id: string,
  password: string,
  active: boolean,
): Promise<MutationResult> {
  if (!supabase) return 'no-db'

  const { data, error } = await supabase.rpc('set_profile_active', {
    p_id: id,
    p_password: password,
    p_active: active,
  })

  if (error) throw new Error(`상태 변경 실패: ${error.message}`)
  return data === true ? 'ok' : 'wrong-password'
}
