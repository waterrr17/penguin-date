import { supabase } from '@/lib/supabase'

// 관심 보내기 = 조약돌 건네기 🪨 (docs/supabase-migration-pebbles.sql)
// 한 사람당 조약돌 개수는 DB(pebble_limit)가 정하고, 화면에는 서버가 알려준 값을 씁니다

// 한마디를 비워 두고 보내면 이 문구로 저장됩니다 (DB 기본값과 같습니다)
export const DEFAULT_PEBBLE_MESSAGE = '만나보고 싶어요'
export const PEBBLE_MESSAGE_MAX = 200

export type SendLikeResult =
  | 'liked'
  | 'matched'
  | 'already-liked'
  | 'no-pebbles'
  | 'wrong-password'
  | 'no-db'

// 조약돌 보내기. 서로 보내면 그 자리에서 매칭이 성사됩니다.
// 서버(RPC)가 비밀번호·이성 여부·남은 조약돌을 확인하므로, 화면에서는 결과만 보여주면 됩니다
export async function sendLike(
  fromId: string,
  password: string,
  toId: string,
  message: string,
): Promise<SendLikeResult> {
  if (!supabase) return 'no-db'

  const { data, error } = await supabase.rpc('send_like', {
    p_from_id: fromId,
    p_password: password,
    p_to_id: toId,
    p_message: message.trim() || null,
  })

  if (error) throw new Error(error.message)
  return data as SendLikeResult
}

export interface PebbleEntry {
  /** 상대 펭귄 id */
  profileId: string
  /** 함께 보낸 한마디 (조약돌 도입 전에 보낸 관심이면 null) */
  message: string | null
  createdAt: string
  /** 조약돌을 써서 보낸 건지 (조약돌 도입 전 관심이면 false — 거둬도 돌아오지 않습니다) */
  usesPebble: boolean
  /** 서로 주고받아 매칭됐는지 */
  matched: boolean
}

export interface PebbleBox {
  /** 남은 조약돌 */
  left: number
  /** 한 사람당 조약돌 개수 */
  limit: number
  /** 내가 조약돌을 보낸 상대 (최신순) */
  sent: PebbleEntry[]
  /** 나에게 조약돌을 보낸 상대 (최신순) */
  received: PebbleEntry[]
}

export type CancelLikeResult =
  | 'cancelled'
  | 'not-found'
  | 'matched'
  | 'wrong-password'
  | 'no-db'

// 보낸 조약돌 거두기. 조약돌이 돌아오지만 최대 개수를 넘지는 않습니다(DB가 맞춥니다).
// 이미 매칭된 상대에게 보낸 조약돌은 거둘 수 없습니다 ('matched')
// (docs/supabase-migration-pebble-cancel.sql)
export async function cancelLike(
  fromId: string,
  password: string,
  toId: string,
): Promise<CancelLikeResult> {
  if (!supabase) return 'no-db'

  const { data, error } = await supabase.rpc('cancel_like', {
    p_from_id: fromId,
    p_password: password,
    p_to_id: toId,
  })

  if (error) throw new Error(error.message)
  return data as CancelLikeResult
}

// 관심 목록 — 남은 조약돌과 주고받은 조약돌을 한 번에 가져옵니다
export async function fetchPebbleBox(
  id: string,
  password: string,
): Promise<PebbleBox | null> {
  if (!supabase) return null

  const { data, error } = await supabase.rpc('fetch_pebble_box', {
    p_id: id,
    p_password: password,
  })

  if (error) throw new Error(error.message)
  return data as PebbleBox
}

// 내가 조약돌(관심)을 보낸 상대 id 목록
export async function fetchLikesSent(
  id: string,
  password: string,
): Promise<string[] | null> {
  if (!supabase) return null

  const { data, error } = await supabase.rpc('fetch_likes_sent', {
    p_id: id,
    p_password: password,
  })

  if (error) throw new Error(error.message)
  return (data as string[]) ?? []
}

// 나에게 조약돌(관심)을 보낸 상대 id 목록
export async function fetchLikesReceived(
  id: string,
  password: string,
): Promise<string[] | null> {
  if (!supabase) return null

  const { data, error } = await supabase.rpc('fetch_likes_received', {
    p_id: id,
    p_password: password,
  })

  if (error) throw new Error(error.message)
  return (data as string[]) ?? []
}

// 매칭 성사된 상대 id 목록
export async function fetchMyMatches(
  id: string,
  password: string,
): Promise<string[] | null> {
  if (!supabase) return null

  const { data, error } = await supabase.rpc('fetch_my_matches', {
    p_id: id,
    p_password: password,
  })

  if (error) throw new Error(error.message)
  return (data as string[]) ?? []
}
