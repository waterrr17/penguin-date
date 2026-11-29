'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CLAIM_TARGET_KEY, claimPendingProfile, isLoggedIn } from '@/lib/auth'
import { MY_PROFILE_KEY } from '@/lib/matching'

type State = 'working' | 'expired' | 'error'

// 메일의 로그인 링크를 누르면 이 페이지로 돌아옵니다.
// supabase-js 가 주소에 담겨 온 토큰을 알아서 세션으로 바꿔줍니다
export default function AuthCallbackPage() {
  const router = useRouter()
  const [state, setState] = useState<State>('working')

  useEffect(() => {
    let cancelled = false

    const run = async () => {
      // getSession() 은 주소의 토큰 처리가 끝난 뒤에 돌아옵니다
      const logged = await isLoggedIn()
      if (cancelled) return
      if (!logged) {
        setState('expired')
        return
      }

      // 등록할 때 넣어둔 이메일과 같은 펭귄이 있으면 내 계정에 연결합니다
      const id = await claimPendingProfile()
      if (cancelled) return

      if (id) {
        // 로그인했으니 "내 펭귄"도 이 기기에 기억해 둡니다
        localStorage.setItem(MY_PROFILE_KEY, id)
        localStorage.removeItem(CLAIM_TARGET_KEY)
        router.replace(`/profile?id=${id}`)
        return
      }

      // 등록 때 넣어둔 이메일로 찾을 펭귄이 없는 계정입니다.
      // 연결하려던 펭귄이 있었다면 그 프로필로 돌려보냅니다
      // (이메일 없이 등록했던 사람 — 거기서 비밀번호로 연결합니다)
      const target = localStorage.getItem(CLAIM_TARGET_KEY)
      router.replace(target ? `/profile?id=${target}` : '/browse')
    }

    run().catch(() => {
      // 로그인 자체는 성공했고 펭귄 연결에서 실패한 경우입니다
      if (!cancelled) setState('error')
    })

    return () => {
      cancelled = true
    }
  }, [router])

  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center gap-4 px-6"
      style={{
        background:
          'linear-gradient(to bottom, #F7FBFF 0%, #E6F1FC 45%, #CFE3F7 100%)',
      }}
    >
      {state === 'working' ? (
        <>
          <span className="text-4xl animate-bounce-slow">🐧</span>
          <p className="text-sm text-slate-500">로그인하는 중이에요...</p>
        </>
      ) : state === 'expired' ? (
        <>
          <span className="text-4xl">🐧</span>
          <p className="font-display text-lg text-slate-700">
            로그인 링크가 만료됐어요
          </p>
          <p className="text-xs text-slate-400 text-center leading-relaxed">
            링크는 한 번만 쓸 수 있고 시간이 지나면 만료돼요.
            <br />
            다시 받아서 눌러주세요.
          </p>
          <Link
            href="/login"
            className="mt-2 px-5 py-3 rounded-2xl bg-peri-400 hover:bg-peri-500 text-white text-sm font-semibold transition-colors"
          >
            로그인 링크 다시 받기
          </Link>
        </>
      ) : (
        <>
          <span className="text-4xl">🐧</span>
          <p className="font-display text-lg text-slate-700">
            로그인은 됐는데 펭귄을 연결하지 못했어요
          </p>
          <p className="text-xs text-slate-400 text-center leading-relaxed">
            잠시 후 다시 시도해 주세요.
            <br />
            계속 안 되면 둘러보기에서 내 펭귄을 직접 연결할 수 있어요.
          </p>
          <Link
            href="/browse"
            className="mt-2 px-5 py-3 rounded-2xl bg-peri-400 hover:bg-peri-500 text-white text-sm font-semibold transition-colors"
          >
            펭귄들 둘러보기 🐧
          </Link>
        </>
      )}
    </main>
  )
}
