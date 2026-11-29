'use client'

import { useState } from 'react'
import Link from 'next/link'
import { signOut } from '@/lib/auth'
import { useMyAccount } from '@/lib/useMyAccount'
import { clearMySession } from '@/lib/matching'
import { toast } from '@/components/common/Toast'

// 랜딩의 로그인 입구.
// 아직 등록 안 한 사람에게는 "로그인"만, 로그인한 사람에게는 내 펭귄으로 가는 길을 줍니다.
// (이메일 계정이 없던 시절에 등록한 사람도 여기서 들어와 펭귄을 연결합니다)
export default function MyPenguinBar() {
  const { loggedIn, ownedId, ready, refresh } = useMyAccount()
  const [leaving, setLeaving] = useState(false)

  const leave = async () => {
    if (leaving) return
    setLeaving(true)
    try {
      await signOut()
      clearMySession()
      refresh()
      toast('로그아웃했어요 🐧')
    } finally {
      setLeaving(false)
    }
  }

  // 확인 전에는 자리만 잡아둬서 글자가 깜빡이지 않게 합니다
  if (!ready) return <div className="h-6" />

  if (!loggedIn) {
    return (
      <p className="h-6 text-xs text-slate-500">
        이미 등록한 펭귄이 있나요?{' '}
        <Link href="/login" className="text-peri-600 font-semibold underline decoration-peri-200 underline-offset-2">
          로그인
        </Link>
      </p>
    )
  }

  return (
    <div className="h-6 flex items-center gap-2 text-xs">
      <Link
        href={ownedId ? `/profile?id=${ownedId}` : '/browse'}
        className="text-peri-600 font-semibold underline decoration-peri-200 underline-offset-2"
      >
        {ownedId ? '내 펭귄 보기 🐧' : '내 펭귄 연결하기 🔗'}
      </Link>
      <span className="text-slate-300">·</span>
      <button
        type="button"
        onClick={leave}
        disabled={leaving}
        className="text-slate-400 hover:text-slate-500 disabled:opacity-60 transition-colors"
      >
        로그아웃
      </button>
    </div>
  )
}
