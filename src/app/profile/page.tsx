'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { SAMPLE_PROFILES } from '@/data/sampleProfiles'
import {
  deleteProfile,
  fetchProfileById,
  setProfileActive,
  setProfilePassword,
  verifyProfilePassword,
  wrongPasswordMessage,
  type MutationResult,
} from '@/lib/supabase'
import { ACCOUNT_SESSION, EDIT_PASSWORD_KEY } from '@/lib/editAuth'
import {
  CLAIM_TARGET_KEY,
  PASSWORD_HINT,
  PASSWORD_PATTERN,
  claimProfileWithPassword,
  setAccountPassword,
  signOut,
} from '@/lib/auth'
import { useMyAccount } from '@/lib/useMyAccount'
import { birthYearLabel } from '@/lib/age'
import { profileLook } from '@/lib/profileLook'
import {
  MY_PROFILE_KEY,
  clearMySession,
  myCredential,
  compatibility,
} from '@/lib/matching'
import { fetchLikesSent, fetchMyMatches, type SendLikeResult } from '@/lib/likes'
import PenguinAvatar from '@/components/PenguinAvatar'
import LikeButton from '@/components/LikeButton'
import MyPenguinLink from '@/components/MyPenguinLink'
import { toast } from '@/components/common/Toast'
import { confirmDialog } from '@/components/common/ConfirmDialog'
import type { Profile } from '@/types'

type ManageAction = 'edit' | 'delete' | 'toggle' | 'claim'

const ACTION_LABEL: Record<ManageAction, string> = {
  edit: '수정하기',
  delete: '삭제하기',
  toggle: '상태 변경',
  claim: '내 계정에 연결하기',
}

const GENDER_STYLE = {
  male: { badge: 'bg-peri-100 text-peri-500', avatar: 'bg-peri-50' },
  female: { badge: 'bg-rose-100 text-rose-400', avatar: 'bg-rose-50' },
} as const

export default function ProfileDetailPage() {
  return (
    <main
      className="min-h-screen"
      style={{
        background:
          'linear-gradient(to bottom, #F7FBFF 0%, #E6F1FC 45%, #CFE3F7 100%)',
      }}
    >
      {/* 상단 헤더 */}
      <header className="sticky top-0 z-20 bg-white/75 backdrop-blur-md border-b border-peri-100 flex items-center gap-3 px-4 h-14">
        <Link
          href="/browse"
          className="w-8 h-8 flex items-center justify-center rounded-full bg-peri-50 text-peri-500 hover:bg-peri-100 transition-colors text-lg"
        >
          ←
        </Link>
        <h1 className="font-display text-xl text-slate-800">
          프로필 상세 🐧
        </h1>
        <MyPenguinLink />
      </header>

      {/* useSearchParams는 정적 빌드에서 Suspense 경계가 필요합니다 */}
      <Suspense fallback={<LoadingPenguin />}>
        <ProfileDetail />
      </Suspense>
    </main>
  )
}

function ProfileDetail() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams?.get('id') ?? null

  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  // 수정/삭제/비활성화 비밀번호 모달
  const [action, setAction] = useState<ManageAction | null>(null)
  const [password, setPassword] = useState('')
  const [processing, setProcessing] = useState(false)
  // 공유하기 안내 (잠깐 떴다 사라집니다)
  const [shareToast, setShareToast] = useState<string | null>(null)

  // "내 펭귄" — 이 사람에게 관심을 보낼 수 있는지 판단하는 데 씁니다
  const [me, setMe] = useState<Profile | null>(null)
  const [liked, setLiked] = useState(false)
  const [matched, setMatched] = useState(false)

  // 로그인 상태 + 내 계정에 연결된 펭귄 id
  const {
    loggedIn,
    email: myEmail,
    ownedId: myOwnedId,
    ready: accountReady,
    refresh: refreshAccount,
  } = useMyAccount()
  const [claiming, setClaiming] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // 로그인 비밀번호 설정·변경
  const [pwOpen, setPwOpen] = useState(false)
  const [newPw, setNewPw] = useState('')
  const [newPw2, setNewPw2] = useState('')
  const [savingPw, setSavingPw] = useState(false)

  // 이 펭귄이 "로그인한 내 것"이면 비밀번호를 묻지 않습니다
  // (DB 쪽 can_manage() 가 auth.uid() 로 확인합니다)
  const ownedByMe = profile != null && myOwnedId === profile.id
  // "내 계정으로 가져오기" 는 실제로 가져갈 수 있는 사람에게만 띄웁니다.
  // 로그인한, 아직 아무 펭귄도 연결하지 않은 계정 — 그래야 남의 프로필마다
  // 버튼이 붙어 비밀번호를 찔러보게 만드는 일이 없습니다.
  // 로그인 전 사람은 홈의 "로그인" 입구와 둘러보기 안내로 들어옵니다
  const claimable =
    profile != null &&
    profile.userId == null &&
    !ownedByMe &&
    accountReady &&
    loggedIn &&
    myOwnedId == null

  useEffect(() => {
    if (!shareToast) return
    const timer = setTimeout(() => setShareToast(null), 2000)
    return () => clearTimeout(timer)
  }, [shareToast])

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }
    let cancelled = false
    fetchProfileById(id)
      .then(data => {
        if (cancelled) return
        // DB 미설정 시 샘플 데이터에서 조회
        setProfile(data ?? SAMPLE_PROFILES.find(p => p.id === id) ?? null)
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  // 둘러보기에서 고른 "내 펭귄"을 불러와 관심 보내기 버튼을 보여줄지 판단합니다
  useEffect(() => {
    const myId = localStorage.getItem(MY_PROFILE_KEY)
    if (!myId || myId === id) return
    let cancelled = false
    fetchProfileById(myId)
      .then(data => {
        if (!cancelled) setMe(data ?? SAMPLE_PROFILES.find(p => p.id === myId) ?? null)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [id])

  // 이미 관심을 보냈거나 매칭된 상대라면, 버튼이 "관심 보내기"로 잘못 보이지 않도록
  // 로그인한 본인이거나 비밀번호를 확인한 적 있는 경우에 한해 미리 상태를 가져와 둡니다
  useEffect(() => {
    if (!me || !id) return
    const credential = myCredential(me.id, myOwnedId)
    if (!credential) return

    let cancelled = false
    Promise.all([
      fetchLikesSent(me.id, credential),
      fetchMyMatches(me.id, credential),
    ])
      .then(([sent, matches]) => {
        if (cancelled) return
        if (sent?.includes(id)) setLiked(true)
        if (matches?.includes(id)) setMatched(true)
      })
      .catch(() => {
        // 비밀번호가 바뀌었다면 다음 관심 보내기에서 다시 묻습니다
      })
    return () => {
      cancelled = true
    }
  }, [me, id, myOwnedId])

  const closeModal = () => {
    setAction(null)
    setPassword('')
  }

  // 공유하기 — 모바일은 기본 공유 시트(카카오톡 등), 그 외에는 링크 복사
  const handleShare = async () => {
    const url = window.location.href
    const text = `${profile?.name ?? ''} 님의 프로필을 확인해 보세요 🐧`

    if (navigator.share) {
      try {
        await navigator.share({ title: '펭귄팅 🐧', text, url })
        return
      } catch (err) {
        // 사용자가 공유 시트를 닫은 경우는 아무 일도 하지 않습니다
        if (err instanceof Error && err.name === 'AbortError') return
        // 그 외 실패는 아래 링크 복사로 넘어갑니다
      }
    }

    try {
      await navigator.clipboard.writeText(url)
      setShareToast('링크가 복사되었어요 🔗')
    } catch {
      setShareToast('링크 복사에 실패했어요. 주소창에서 복사해 주세요')
    }
  }

  // RPC 결과가 실패면 이유를 알려주고 false를 돌려줍니다
  // (성공하지 않았는데 "처리됐다"고 안내하는 일이 없도록)
  const reportFailure = async (result: MutationResult) => {
    if (result === 'no-db') {
      toast('아직 DB가 연결되지 않았어요 🐧', 'error')
      return false
    }
    if (result === 'wrong-password') {
      toast(
        profile ? await wrongPasswordMessage(profile.id) : '비밀번호가 일치하지 않아요 🐧',
        'error',
      )
      return false
    }
    return true
  }

  // 실제 동작. 로그인한 본인이면 pw 는 표식만 들어있고,
  // DB 쪽 can_manage() 가 auth.uid() 로 권한을 확인합니다
  const runAction = async (which: ManageAction, pw: string) => {
    if (!profile || processing) return

    setProcessing(true)
    try {
      if (which === 'edit') {
        sessionStorage.setItem(EDIT_PASSWORD_KEY, pw)
        closeModal()
        router.push(`/register?edit=${profile.id}`)
        return
      }

      if (which === 'delete') {
        const ok = await confirmDialog('정말 삭제할까요? 삭제하면 되돌릴 수 없어요 🐧', {
          danger: true,
          confirmText: '삭제하기',
        })
        if (!ok) return
        const deleted = await deleteProfile(profile.id, pw)
        if (!(await reportFailure(deleted))) return
        closeModal()
        toast('프로필이 삭제되었어요')
        router.push('/browse')
        return
      }

      // 활성화/비활성화 토글
      const nextActive = !profile.isActive
      const toggled = await setProfileActive(profile.id, pw, nextActive)
      if (!(await reportFailure(toggled))) return
      setProfile({ ...profile, isActive: nextActive })
      closeModal()
      toast(nextActive ? '프로필을 다시 활성화했어요 🎉' : '프로필을 비활성화했어요 💤')
    } catch (err) {
      toast(err instanceof Error ? err.message : '처리 중 문제가 생겼어요. 다시 시도해 주세요.', 'error', { report: true })
    } finally {
      setProcessing(false)
    }
  }

  // 로그아웃. 계정 박스 안에 둡니다 — 계정 이야기가 모여 있는 곳이라 찾기 쉽습니다
  const leave = async () => {
    if (leaving) return
    setLeaving(true)
    try {
      await signOut()
      clearMySession()
      refreshAccount()
      toast('로그아웃했어요. 같은 비밀번호로 다시 로그인할 수 있어요 🐧')
    } finally {
      setLeaving(false)
    }
  }

  // 비밀번호를 계정과 프로필 양쪽에 같은 값으로 정합니다.
  // 계정 쪽을 먼저 하는 이유: Supabase 가 거절할 수 있는 쪽이라,
  // 거기서 막히면 프로필 값을 건드리지 않고 끝낼 수 있습니다
  const savePassword = async () => {
    if (!profile || savingPw) return

    if (!PASSWORD_PATTERN.test(newPw)) {
      toast(`비밀번호는 ${PASSWORD_HINT}예요 🐧`, 'error')
      return
    }
    if (newPw !== newPw2) {
      toast('두 번 입력한 비밀번호가 달라요 🐧', 'error')
      return
    }

    setSavingPw(true)
    try {
      if (!(await setAccountPassword(newPw))) {
        toast('계정 비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요 🐧', 'error')
        return
      }
      if (!(await setProfilePassword(profile.id, newPw))) {
        toast(
          '계정은 바뀌었는데 프로필 비밀번호가 안 바뀌었어요. 한 번만 다시 저장해 주세요 🐧',
          'error',
        )
        return
      }
      setPwOpen(false)
      setNewPw('')
      setNewPw2('')
      toast('비밀번호를 정했어요! 이메일과 이 비밀번호로 로그인하면 돼요 🎉')
    } catch (err) {
      toast(err instanceof Error ? err.message : '저장 중 문제가 생겼어요', 'error', { report: true })
    } finally {
      setSavingPw(false)
    }
  }

  // 관리 버튼을 눌렀을 때 — 로그인한 본인이면 비밀번호를 묻지 않고 바로 실행합니다
  const startAction = (which: ManageAction) => {
    if (ownedByMe) runAction(which, ACCOUNT_SESSION)
    else setAction(which)
  }

  // 비밀번호 확인 후 액션 실행 (계정에 연결되지 않은 프로필)
  const handleConfirm = async () => {
    if (!profile || processing || claiming || !action) return
    if (!PASSWORD_PATTERN.test(password)) {
      toast(`비밀번호는 ${PASSWORD_HINT}예요 🐧`, 'error')
      return
    }

    // 계정 연결은 비밀번호 확인과 연결이 한 번에 일어납니다
    if (action === 'claim') {
      setClaiming(true)
      try {
        const result = await claimProfileWithPassword(profile.id, password)
        if (result === 'no-db') {
          toast('아직 DB가 연결되지 않았어요 🐧', 'error')
          return
        }
        if (result === 'wrong-password') {
          toast(await wrongPasswordMessage(profile.id), 'error')
          return
        }
        closeModal()
        // 연결에 쓴 6자리를 계정 비밀번호로도 정해 둡니다.
        // 그래야 다음부터 이메일 + 같은 비밀번호로 바로 로그인할 수 있고,
        // 비밀번호가 두 개로 갈라지지 않습니다
        await setAccountPassword(password)
        refreshAccount()
        localStorage.setItem(MY_PROFILE_KEY, profile.id)
        localStorage.removeItem(CLAIM_TARGET_KEY)
        toast('연결됐어요! 다음부터는 이메일 + 이 비밀번호로 로그인하면 돼요 🎉')
        // 연결된 user_id 를 실제 값으로 다시 읽어옵니다
        const fresh = await fetchProfileById(profile.id)
        if (fresh) setProfile(fresh)
      } catch (err) {
        toast(err instanceof Error ? err.message : '연결 중 문제가 생겼어요', 'error', { report: true })
      } finally {
        setClaiming(false)
      }
      return
    }

    setProcessing(true)
    try {
      const verified = await verifyProfilePassword(profile.id, password)
      if (verified === null) {
        toast('아직 DB가 연결되지 않았어요 🐧', 'error')
        return
      }
      if (!verified) {
        toast(await wrongPasswordMessage(profile.id), 'error')
        return
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : '확인 중 문제가 생겼어요', 'error', { report: true })
      return
    } finally {
      setProcessing(false)
    }

    await runAction(action, password)
  }

  // 기존 비밀번호 프로필을 내 계정으로 가져오기 (로그인이 먼저 필요합니다)
  const startClaim = () => {
    if (!profile) return
    if (!loggedIn) {
      // 로그인 후 이 펭귄으로 바로 돌아오도록 기억해 둡니다
      localStorage.setItem(CLAIM_TARGET_KEY, profile.id)
      toast('먼저 로그인하면 이 펭귄을 계정에 연결할 수 있어요 🐧')
      router.push('/login')
      return
    }
    setAction('claim')
  }

  if (loading) return <LoadingPenguin />

  if (!profile) {
    return (
      <div className="max-w-sm mx-auto px-4 py-16 flex flex-col items-center gap-3 text-center">
        <span className="text-5xl">🐧</span>
        <p className="text-sm text-slate-500 leading-relaxed">
          프로필을 찾을 수 없어요
          <br />
          삭제되었거나 잘못된 주소일 수 있어요
        </p>
        <Link
          href="/browse"
          className="mt-1 px-5 py-2 rounded-full bg-peri-400 hover:bg-peri-500 text-white text-sm font-semibold transition-colors"
        >
          목록으로 돌아가기
        </Link>
      </div>
    )
  }

  const style = GENDER_STYLE[profile.gender]

  return (
    <div className="max-w-sm mx-auto px-4 py-6 flex flex-col gap-5">

      {/* ── 프로필 요약 카드 ── */}
      <section className="bg-white rounded-3xl border border-peri-100 p-6 flex flex-col items-center gap-3 shadow-sm">
        <div
          className={`w-28 h-28 rounded-3xl flex items-center justify-center ${style.avatar}`}
        >
          <PenguinAvatar look={profileLook(profile)} size={104} />
        </div>

        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold text-slate-800">{profile.name}</h2>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${style.badge}`}>
            {profile.gender === 'male' ? '남성' : '여성'}
          </span>
          {!profile.isActive && (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-200 text-slate-500">
              쉬는 중
            </span>
          )}
        </div>

        <p className="text-sm text-slate-400">
          {birthYearLabel(profile.birthYear)}
        </p>
      </section>

      {/* ── 주선자 표시 ── */}
      {profile.matchmakerName && (
        <div className="flex items-center gap-1.5 text-xs text-slate-400 bg-peri-50/70 rounded-xl px-3 py-2">
          <span>💌</span>
          <span>
            <b className="text-peri-500 font-semibold">{profile.matchmakerName}</b>
            과 {profile.relationship ? `${profile.relationship}` : '...'}
          </span>
        </div>
      )}

      {/* ── 기본 정보 ── */}
      <Section title="기본 정보">
        <div className="bg-white rounded-2xl border border-peri-100 divide-y divide-peri-50 overflow-hidden">
          <InfoRow label="출생연도" value={`${profile.birthYear}년`} />
          <InfoRow label="키" value={profile.height ? `${profile.height}cm` : '미입력'} />
          <InfoRow label="직업" value={profile.job || '미입력'} />
          <InfoRow label="취미" value={profile.hobbies || '미입력'} />
          <InfoRow label="MBTI" value={profile.mbti || '미입력'} />
          <InfoRow label="거주지" value={profile.residence || '미입력'} />
          <InfoRow label="음주" value={profile.drinking || '미입력'} />
          <InfoRow label="흡연" value={profile.smoking || '미입력'} />
          <InfoRow label="종교" value={profile.religion || '미입력'} />
        </div>
      </Section>

      {/* ── 이상형 ── */}
      <Section title="이상형">
        <div className="bg-white rounded-2xl border border-peri-100 divide-y divide-peri-50 overflow-hidden">
          <InfoRow
            label="출생연도"
            value={rangeLabel(profile.idealBirthYearMin, profile.idealBirthYearMax, '년생')}
          />
          <InfoRow
            label="키"
            value={rangeLabel(profile.idealHeightMin, profile.idealHeightMax, 'cm')}
          />
          <InfoRow label="외모" value={profile.idealAppearance || '미입력'} />
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="text-xs text-slate-400 shrink-0 leading-relaxed">
              포기할 수 없는
              <br />한 가지
            </span>
            <span className="flex-1 text-sm text-slate-700">
              {profile.idealMustHave || '미입력'}
            </span>
          </div>
        </div>
      </Section>

      {/* ── 한마디 ── */}
      <Section title="한마디">
        <div className="bg-white rounded-2xl border border-peri-100 px-4 py-3.5">
          <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
            {profile.bio || '아직 한마디가 없어요'}
          </p>
        </div>
      </Section>

      {/* ── 이상형 궁합 (둘러보기에서 내 펭귄을 고른 경우) ── */}
      {me && compatibility(me, profile).isMatch && (
        <div className="flex items-center gap-1.5 text-xs text-peri-600 bg-peri-50 border border-peri-100 rounded-2xl px-3.5 py-3">
          <span>✨</span>
          <span>
            <b className="font-semibold">
              {compatibility(me, profile).reasons.join('·')}
            </b>{' '}
            조건이 서로 맞아요
          </span>
        </div>
      )}

      {/* ── 관심 보내기 — 이성이고 상대가 활동 중일 때만 ── */}
      {me && me.id !== profile.id && me.gender !== profile.gender && profile.isActive && (
        <LikeButton
          me={me}
          profile={profile}
          liked={liked}
          matched={matched}
          onResult={result => {
            if (result === 'wrong-password' || result === 'no-db') return
            setLiked(true)
            if (result === 'matched') {
              setMatched(true)
              toast('매칭이 성사됐어요! 🎉 서로 관심을 보냈어요')
            } else if (result === 'liked') {
              toast('관심을 보냈어요 💌 상대도 관심을 보내면 매칭돼요')
            }
          }}
          className="w-full min-h-[44px] rounded-2xl text-sm font-semibold"
        />
      )}

      {/* ── 공유하기 ── */}
      <button
        type="button"
        onClick={handleShare}
        className="w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-white border border-peri-200 hover:bg-peri-50 active:scale-[0.98] text-peri-600 text-sm font-semibold transition-all duration-150"
      >
        🔗 공유하기
      </button>

      {/* ── 내 계정에 연결하기 (아직 비밀번호로만 관리되는 펭귄) ── */}
      {claimable && (
        <button
          type="button"
          onClick={startClaim}
          className="w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-white border border-dashed border-peri-300 hover:bg-peri-50 active:scale-[0.98] text-peri-600 text-sm font-semibold transition-all duration-150"
        >
          🔗 이 펭귄이 나예요 · 내 계정에 연결하기
        </button>
      )}

      {/* 로그인한 본인이면 비밀번호를 묻지 않습니다.
          어느 주소로 연결됐는지도 알려줍니다 — 다음 로그인에 그 주소가 필요하고,
          주소를 여러 개 쓰는 사람은 기억하지 못하기 때문입니다.
          세션에서 읽으므로 남의 프로필에서는 절대 보이지 않습니다 */}
      {ownedByMe && (
        <div className="rounded-2xl bg-peri-50 border border-peri-100 px-3.5 py-3 flex flex-col gap-2.5">
          <div className="flex flex-col gap-0.5">
            <p className="text-xs text-peri-600 font-semibold">
              로그인 이메일
            </p>
            {myEmail && (
              <p className="text-[11px] text-slate-400 truncate">{myEmail}</p>
            )}
          </div>
          {pwOpen ? (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] text-slate-400 leading-relaxed">
                로그인과 프로필 수정에 함께 쓰는 비밀번호예요. 다른 기기에서는
                다시 로그인이 필요할 수 있어요
              </p>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                placeholder={PASSWORD_HINT}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value.replace(/\D/g, ''))}
                className="w-full bg-white rounded-xl px-3 py-2.5 text-center text-base tracking-[0.4em] text-slate-700 placeholder-slate-300 placeholder:tracking-normal placeholder:text-xs border border-peri-100 focus:outline-none focus:ring-2 focus:ring-peri-200"
              />
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                placeholder="한 번 더"
                value={newPw2}
                onChange={(e) => setNewPw2(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') savePassword()
                }}
                className="w-full bg-white rounded-xl px-3 py-2.5 text-center text-base tracking-[0.4em] text-slate-700 placeholder-slate-300 placeholder:tracking-normal placeholder:text-xs border border-peri-100 focus:outline-none focus:ring-2 focus:ring-peri-200"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPwOpen(false)
                    setNewPw('')
                    setNewPw2('')
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-500 text-xs font-bold transition-colors"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={savePassword}
                  disabled={savingPw}
                  className="flex-1 min-h-[40px] rounded-xl bg-peri-400 hover:bg-peri-500 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none text-white text-xs font-bold transition-all duration-150"
                >
                  {savingPw ? '저장 중...' : '저장'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPwOpen(true)}
                className="flex-1 min-h-[40px] rounded-xl bg-white border border-peri-200 hover:bg-peri-50 hover:border-peri-300 active:scale-[0.98] text-peri-600 text-xs font-bold transition-all duration-150"
              >
                비밀번호 설정
              </button>
              <button
                type="button"
                onClick={leave}
                disabled={leaving}
                className="flex-1 min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none text-slate-500 text-xs font-bold transition-all duration-150"
              >
                {leaving ? '로그아웃 중...' : '로그아웃'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── 관리 버튼 ── */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => startAction('edit')}
          className="flex-1 py-3 rounded-2xl bg-peri-400 hover:bg-peri-500 active:scale-[0.98] text-white text-sm font-semibold transition-all duration-150"
        >
          수정하기
        </button>
        <button
          type="button"
          onClick={() => startAction('toggle')}
          className="flex-1 py-3 rounded-2xl bg-slate-400 hover:bg-slate-500 active:scale-[0.98] text-white text-sm font-semibold transition-all duration-150"
        >
          {profile.isActive ? '비활성화' : '활성화'}
        </button>
        <button
          type="button"
          onClick={() => startAction('delete')}
          className="flex-1 py-3 rounded-2xl bg-rose-400 hover:bg-rose-500 active:scale-[0.98] text-white text-sm font-semibold transition-all duration-150"
        >
          삭제하기
        </button>
      </div>

      {/* ── 등록일 ── */}
      <p className="text-center text-xs text-slate-500">
        {new Date(profile.createdAt).toLocaleDateString('ko-KR', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })}{' '}
        등록
      </p>

      <div className="h-6" />

      {/* ── 공유하기 안내 토스트 ── */}
      {shareToast && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-8 z-40 px-4 py-2.5 rounded-full bg-slate-800/90 text-white text-sm font-medium shadow-lg backdrop-blur-sm"
        >
          {shareToast}
        </div>
      )}

      {/* ── 비밀번호 확인 모달 ── */}
      {action && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center px-6"
          onClick={closeModal}
        >
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
          <div
            className="relative w-full max-w-xs bg-white rounded-3xl p-5 shadow-xl flex flex-col gap-4"
            onClick={e => e.stopPropagation()}
          >
            <h2 className="font-display text-lg text-slate-800">
              비밀번호 확인 🔒
            </h2>
            <p className="text-xs text-slate-400 -mt-2">
              {action === 'claim'
                ? '등록할 때 정한 비밀번호를 넣어주세요. 예전에 4자리로 정했다면 앞에 00을 붙여 6자리로 넣으면 돼요 (1234 → 001234)'
                : `${ACTION_LABEL[action]}에는 등록할 때 입력한 비밀번호가 필요해요`}
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              placeholder={PASSWORD_HINT}
              value={password}
              onChange={e => setPassword(e.target.value.replace(/\D/g, ''))}
              onKeyDown={e => {
                if (e.key === 'Enter') handleConfirm()
              }}
              className="w-full bg-peri-50 rounded-2xl px-4 py-3 text-center text-lg tracking-[0.5em] text-slate-700 placeholder-slate-300 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:ring-2 focus:ring-peri-200"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="flex-1 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-500 text-sm font-semibold transition-colors"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={processing}
                className="flex-1 py-3 rounded-2xl bg-peri-400 hover:bg-peri-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {processing ? '확인 중...' : '확인'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// 이상형 범위 표시: 둘 다 있으면 "A ~ B", 한쪽만 있으면 "이상/이하"
function rangeLabel(min: number | null, max: number | null, unit: string) {
  if (min === null && max === null) return '미입력'
  if (min !== null && max !== null) return `${min}${unit} ~ ${max}${unit}`
  if (min !== null) return `${min}${unit} 이상`
  return `${max}${unit} 이하`
}

/* ── 내부 컴포넌트 ── */

function LoadingPenguin() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-slate-500">
      <span className="text-4xl animate-bounce">🐧</span>
      <p className="text-sm">프로필을 불러오는 중...</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-xs text-peri-400 tracking-[0.15em] uppercase px-1">
        {title}
      </h2>
      {children}
    </section>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="w-14 text-xs text-slate-400 shrink-0">{label}</span>
      <span className="flex-1 text-sm text-slate-700">{value}</span>
    </div>
  )
}
