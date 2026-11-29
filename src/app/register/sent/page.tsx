'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

// 등록 직후 안내 화면. 프로필은 이미 저장된 상태고,
// 메일의 링크를 누르면 계정이 연결됩니다 (안 눌러도 같은 비밀번호로 프로필을 관리할 수 있습니다)
export default function RegisterSentPage() {
  return (
    <Suspense fallback={null}>
      <RegisterSent />
    </Suspense>
  )
}

function RegisterSent() {
  const searchParams = useSearchParams()
  const email = searchParams?.get('email') ?? ''

  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center px-6"
      style={{
        background:
          'linear-gradient(to bottom, #F7FBFF 0%, #E6F1FC 45%, #CFE3F7 100%)',
      }}
    >
      <div className="w-full max-w-sm bg-white rounded-3xl border border-peri-100 p-6 flex flex-col items-center gap-3 text-center">
        <span className="text-4xl">🎉</span>
        <h1 className="font-display text-xl text-slate-800">
          펭귄이 등록됐어요!
        </h1>

        <div className="w-full bg-peri-50 rounded-2xl px-4 py-3.5 mt-1">
          <p className="text-sm text-slate-600 leading-relaxed">
            💌 <span className="font-medium text-slate-700">{email}</span>
            <br />
            으로 확인 메일을 보냈어요
          </p>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed mt-1">
          링크를 누르면 이 펭귄이 내 계정에 연결돼요. 다음부터는 이 주소와
          방금 정한 비밀번호로 바로 로그인할 수 있어요. 관심·매칭 알림도 이
          주소로 갑니다.
          <br />
          <span className="text-slate-300">
            메일이 안 보이면 스팸함도 확인해 주세요
          </span>
        </p>

        <Link
          href="/browse"
          className="w-full mt-3 py-3.5 rounded-2xl bg-peri-400 hover:bg-peri-500 active:scale-[0.98] text-white font-bold text-sm transition-all duration-150 text-center"
        >
          펭귄들 둘러보기 🐧
        </Link>
      </div>
    </main>
  )
}
