'use client'

import Link from 'next/link'
import { useMyAccount } from '@/lib/useMyAccount'

const PILL =
  'ml-auto shrink-0 min-h-[32px] px-3 flex items-center gap-1 rounded-full text-xs font-semibold active:scale-[0.98] transition-all duration-150'

// 헤더 오른쪽 버튼.
//   비로그인        → 로그인 입구
//   연결된 펭귄 있음 → 내 펭귄 바로 가기
//   로그인했지만 연결 전 → 아무것도 (둘러보기 안내가 연결 길을 알려줍니다)
export default function MyPenguinLink() {
  const { loggedIn, ownedId, ready } = useMyAccount()

  // 확인이 끝나기 전에는 자리만 잡아둬서 버튼이 깜빡이지 않게 합니다
  if (!ready) return <span className="ml-auto" />

  if (!loggedIn) {
    return (
      <Link
        href="/login"
        className={`${PILL} bg-peri-400 hover:bg-peri-500 text-white`}
      >
        로그인
      </Link>
    )
  }

  if (!ownedId) return <span className="ml-auto" />

  return (
    <Link
      href={`/profile?id=${ownedId}`}
      className={`${PILL} bg-peri-50 border border-peri-200 hover:bg-peri-100 text-peri-600`}
    >
      🐧 내 펭귄
    </Link>
  )
}
