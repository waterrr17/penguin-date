'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  PASSWORD_HINT,
  PASSWORD_PATTERN,
  fetchMyProfileId,
  isLoggedIn,
  sendMagicLink,
  signInWithPassword,
} from '@/lib/auth'
import { toast } from '@/components/common/Toast'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  // 비밀번호를 아직 안 정한 사람(기존 등록자)은 메일 링크로 들어옵니다
  const [useLink, setUseLink] = useState(false)

  // 이미 로그인돼 있으면 내 펭귄으로 보냅니다
  useEffect(() => {
    let cancelled = false
    isLoggedIn()
      .then(async (logged) => {
        if (!logged || cancelled) return
        const id = await fetchMyProfileId()
        if (cancelled) return
        router.replace(id ? `/profile?id=${id}` : '/browse')
      })
      .catch(() => {
        // 로그인 상태를 못 읽으면 그냥 로그인 화면을 보여줍니다
      })
    return () => {
      cancelled = true
    }
  }, [router])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sending) return

    const value = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast('이메일 주소를 확인해 주세요 🐧', 'error')
      return
    }

    setSending(true)
    try {
      // ── 메일 링크로 받기 ──
      if (useLink) {
        const result = await sendMagicLink(value)
        if (result === 'no-db') {
          toast('아직 DB가 연결되지 않았어요 🐧', 'error')
          return
        }
        if (result === 'rate-limited') {
          toast('방금 보냈어요. 잠시 후 다시 시도해 주세요 🐧', 'error')
          return
        }
        setSent(true)
        return
      }

      // ── 비밀번호로 로그인 ──
      if (!PASSWORD_PATTERN.test(password)) {
        toast(`비밀번호는 ${PASSWORD_HINT}예요 🐧`, 'error')
        return
      }

      const result = await signInWithPassword(value, password)
      if (result === 'no-db') {
        toast('아직 DB가 연결되지 않았어요 🐧', 'error')
        return
      }
      if (result === 'rate-limited') {
        toast('시도가 너무 많아요. 잠시 후 다시 해주세요 🐧', 'error')
        return
      }
      if (result === 'not-confirmed') {
        toast('메일로 보낸 링크를 먼저 눌러주세요 🐧', 'error')
        return
      }
      if (result === 'wrong') {
        toast(
          '이메일이나 비밀번호가 맞지 않아요. 비밀번호를 아직 안 정했다면 메일 링크로 들어와 주세요 🐧',
          'error',
        )
        return
      }
      // 로그인 성공 — 위 useEffect 가 내 펭귄으로 보내줍니다
      const id = await fetchMyProfileId()
      router.replace(id ? `/profile?id=${id}` : '/browse')
    } catch (err) {
      toast(
        err instanceof Error ? err.message : '로그인 중 문제가 생겼어요',
        'error',
        { report: true },
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <main
      className="min-h-screen"
      style={{
        background:
          'linear-gradient(to bottom, #F7FBFF 0%, #E6F1FC 45%, #CFE3F7 100%)',
      }}
    >
      <header className="sticky top-0 z-20 bg-white/75 backdrop-blur-md border-b border-peri-100 flex items-center gap-3 px-4 h-14">
        <Link
          href="/"
          className="w-8 h-8 flex items-center justify-center rounded-full bg-peri-50 text-peri-500 hover:bg-peri-100 transition-colors text-lg"
        >
          ←
        </Link>
        <h1 className="font-display text-xl text-slate-800">로그인 🐧</h1>
      </header>

      <div className="max-w-sm mx-auto px-4 py-10">
        {sent ? (
          <div className="bg-white rounded-3xl border border-peri-100 p-6 flex flex-col items-center gap-3 text-center">
            <span className="text-4xl">💌</span>
            <h2 className="font-display text-lg text-slate-800">
              메일을 보냈어요
            </h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              <span className="text-slate-700 font-medium">{email.trim()}</span>
              <br />
              받은 편지함의 링크를 누르면 로그인돼요.
            </p>
            <p className="text-xs text-slate-400 mt-1">
              메일이 안 보이면 스팸함도 확인해 주세요
            </p>
            <button
              type="button"
              onClick={() => setSent(false)}
              className="mt-2 text-xs text-peri-500 hover:text-peri-600 font-semibold"
            >
              다른 주소로 다시 받기
            </button>
          </div>
        ) : (
          <form
            onSubmit={submit}
            className="bg-white rounded-3xl border border-peri-100 p-6 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg text-slate-800">
                {useLink ? '메일 링크로 로그인' : '이메일로 로그인'}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {useLink
                  ? '비밀번호 없이, 메일로 받은 링크를 누르면 로그인돼요. 비밀번호를 아직 안 정했다면 이쪽으로 들어오세요.'
                  : `등록할 때 정한 ${PASSWORD_HINT} 비밀번호를 넣어주세요. 프로필 수정에 쓰는 것과 같은 비밀번호예요.`}
              </p>
            </div>

            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="me@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-peri-50 rounded-2xl px-4 py-3 text-sm text-slate-700 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-peri-200"
            />

            {!useLink && (
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={6}
                placeholder={PASSWORD_HINT}
                value={password}
                onChange={(e) =>
                  setPassword(e.target.value.replace(/\D/g, ''))
                }
                className="w-full bg-peri-50 rounded-2xl px-4 py-3 text-center text-lg tracking-[0.4em] text-slate-700 placeholder-slate-300 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:ring-2 focus:ring-peri-200"
              />
            )}

            <button
              type="submit"
              disabled={sending}
              className="w-full py-3.5 rounded-2xl bg-peri-400 hover:bg-peri-500 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none text-white font-bold text-sm transition-all duration-150"
            >
              {sending
                ? useLink
                  ? '보내는 중...'
                  : '확인 중...'
                : useLink
                  ? '로그인 링크 받기 💌'
                  : '로그인'}
            </button>

            <button
              type="button"
              onClick={() => setUseLink((v) => !v)}
              className="text-xs text-peri-500 hover:text-peri-600 font-semibold"
            >
              {useLink
                ? '비밀번호로 로그인하기'
                : '비밀번호를 모르겠어요 · 메일 링크로 받기'}
            </button>

            <p className="text-[11px] text-slate-400 text-center leading-relaxed">
              전에 비밀번호로 등록한 펭귄이 있으면, 로그인한 뒤 그 펭귄을 내
              계정에 연결할 수 있어요.
              <br />
              아직 펭귄이 없다면{' '}
              <Link href="/register" className="text-peri-500 font-semibold">
                프로필 등록
              </Link>
              부터 해주세요
            </p>
          </form>
        )}
      </div>
    </main>
  )
}
