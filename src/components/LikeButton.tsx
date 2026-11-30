'use client'

import { useState } from 'react'
import { myCredential, setMySession } from '@/lib/matching'
import {
  DEFAULT_PEBBLE_MESSAGE,
  PEBBLE_MESSAGE_MAX,
  fetchPebbleBox,
  sendLike,
  type SendLikeResult,
} from '@/lib/likes'
import { wrongPasswordMessage } from '@/lib/supabase'
import { ACCOUNT_SESSION } from '@/lib/editAuth'
import { PASSWORD_HINT } from '@/lib/auth'
import { useMyAccount } from '@/lib/useMyAccount'
import { toast } from '@/components/common/Toast'
import type { Profile } from '@/types'

interface Props {
  me: Profile
  profile: Profile
  liked: boolean
  matched: boolean
  onResult: (result: SendLikeResult) => void
  className?: string
}

// 조약돌 보내기 버튼 + 한마디 작성 모달 🪨
// 말풍선(ProfileBubble)과 상세 페이지에서 함께 씁니다.
// 로그인한 본인이거나 비밀번호를 확인해 둔 경우엔 한마디만 쓰고,
// 아니면 같은 모달에서 비밀번호도 함께 받습니다
export default function LikeButton({
  me,
  profile,
  liked,
  matched,
  onResult,
  className = '',
}: Props) {
  const [open, setOpen] = useState(false)
  const [credential, setCredential] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [password, setPassword] = useState('')
  // 남은 조약돌 — 자격 증명이 있을 때만 미리 알 수 있습니다 (모르면 null)
  const [pebblesLeft, setPebblesLeft] = useState<number | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { ownedId } = useMyAccount()

  const openModal = () => {
    const known = myCredential(me.id, ownedId)
    setCredential(known)
    setMessage('')
    setPassword('')
    setError(null)
    setPebblesLeft(null)
    setOpen(true)

    if (known) {
      fetchPebbleBox(me.id, known)
        .then((box) => {
          if (box) setPebblesLeft(box.left)
        })
        .catch(() => {
          // 개수를 못 불러와도 보내기는 서버가 다시 확인합니다
        })
    }
  }

  const close = () => {
    if (sending) return
    setOpen(false)
  }

  const submit = async () => {
    const pw = credential ?? password
    if (sending || !pw) return
    setSending(true)
    setError(null)
    try {
      const result = await sendLike(me.id, pw, profile.id, message)
      if (result === 'wrong-password') {
        // 계정으로 보내는 중이었다면 비밀번호가 아니라 로그인이 풀린 것입니다
        if (pw === ACCOUNT_SESSION) {
          setError('로그인이 풀렸어요. 다시 로그인해 주세요 🐧')
        } else {
          // 기억해 둔 비밀번호가 틀렸다면 이번엔 직접 입력받습니다
          setCredential(null)
          setError(await wrongPasswordMessage(me.id))
        }
        return
      }
      if (result === 'no-db') {
        setError('아직 DB가 연결되지 않았어요')
        return
      }
      if (result === 'no-pebbles') {
        setPebblesLeft(0)
        setError('조약돌을 다 썼어요 🪨')
        return
      }
      // 비밀번호로 보냈을 때만 기억해 둡니다 (계정 표식은 저장할 값이 없습니다)
      if (pw !== ACCOUNT_SESSION) setMySession(me.id, pw)
      setOpen(false)
      onResult(result)
    } catch (err) {
      setOpen(false)
      toast(err instanceof Error ? err.message : '처리 중 문제가 생겼어요', 'error', {
        report: true,
      })
    } finally {
      setSending(false)
    }
  }

  const outOfPebbles = pebblesLeft === 0
  const canSend = !sending && !outOfPebbles && (credential != null || password.length > 0)

  return (
    <>
      <button
        type="button"
        disabled={matched || liked || sending}
        onClick={openModal}
        className={`disabled:pointer-events-none transition-all duration-150 ${
          matched
            ? 'bg-amber-100 text-amber-600'
            : liked
              ? 'bg-slate-100 text-slate-400'
              : 'bg-rose-400 hover:bg-rose-500 active:scale-[0.98] text-white'
        } ${className}`}
      >
        {matched
          ? '매칭 성사! 🎉'
          : liked
            ? '조약돌 보냈어요 ✓'
            : '조약돌 보내기 🪨'}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          onClick={close}
        >
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
            onClick={(e) => e.stopPropagation()}
            className="animate-toast-in relative w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg text-slate-800">
                조약돌 보내기 🪨
              </h2>
              <p className="text-xs text-slate-500">
                펭귄은 마음에 드는 상대에게 조약돌을 건네요.{' '}
                <b className="font-semibold text-slate-600">{profile.name}</b> 님에게
                한마디와 함께 보내 볼까요?
              </p>
            </div>

            <PebbleCount left={pebblesLeft} />

            <textarea
              autoFocus
              value={message}
              maxLength={PEBBLE_MESSAGE_MAX}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              placeholder={DEFAULT_PEBBLE_MESSAGE}
              disabled={outOfPebbles}
              className="w-full resize-none bg-peri-50 rounded-2xl px-4 py-3 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-peri-200 disabled:opacity-60"
            />
            <p className="-mt-2 text-[11px] text-slate-400 flex justify-between">
              <span>비워 두면 &ldquo;{DEFAULT_PEBBLE_MESSAGE}&rdquo;로 보내져요</span>
              <span>
                {message.length} / {PEBBLE_MESSAGE_MAX}
              </span>
            </p>

            {/* 처음 보낼 때만 — 이후엔 탭을 닫기 전까지 기억해 둡니다 */}
            {credential == null && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-slate-500">
                  내 펭귄({me.name}) 비밀번호
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder={PASSWORD_HINT}
                  value={password}
                  onChange={(e) => setPassword(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-peri-50 rounded-2xl px-4 py-3 text-center text-lg tracking-[0.5em] text-slate-700 placeholder-slate-300 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:ring-2 focus:ring-peri-200"
                />
              </div>
            )}

            {error && <p className="text-xs text-rose-500 text-center">{error}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={close}
                disabled={sending}
                className="flex-1 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-500 text-sm font-semibold transition-colors"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={!canSend}
                className="flex-1 py-3 rounded-2xl bg-rose-400 hover:bg-rose-500 disabled:opacity-60 disabled:pointer-events-none text-white text-sm font-semibold transition-colors"
              >
                {sending ? '보내는 중...' : '조약돌 1개 보내기'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}

function PebbleCount({ left }: { left: number | null }) {
  if (left == null) {
    return (
      <p className="text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-2">
        보내면 조약돌이 1개 줄어들어요
      </p>
    )
  }
  return (
    <p
      className={`text-xs rounded-xl px-3 py-2 ${
        left === 0 ? 'text-rose-500 bg-rose-50' : 'text-slate-600 bg-slate-50'
      }`}
    >
      {left === 0
        ? '남은 조약돌이 없어요 🪨'
        : `남은 조약돌 ${left}개 · 보내면 1개 줄어들어요`}
    </p>
  )
}
