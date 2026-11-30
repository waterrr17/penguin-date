'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { signOut } from '@/lib/auth'
import { useMyAccount } from '@/lib/useMyAccount'
import { clearMySession } from '@/lib/matching'
import { toast } from '@/components/common/Toast'
import { openBugReport } from '@/components/common/BugReportDialog'

const PILL =
  'shrink-0 min-h-[32px] px-3 flex items-center gap-1 rounded-full text-xs font-semibold active:scale-[0.98] transition-all duration-150'

const MENU_ITEM =
  'w-full min-h-[40px] px-4 flex items-center gap-2 text-left text-sm text-slate-600 hover:bg-peri-50 transition-colors'

// 헤더 오른쪽 버튼.
//   비로그인 → 로그인 입구
//   로그인   → 「🐧 내 펭귄」 메뉴 (프로필 / 관심 목록 / 로그아웃 / 버그 신고)
//              아직 펭귄을 연결하지 않았으면 프로필·관심 목록 항목은 빠집니다
//              (연결 방법은 둘러보기 안내가 알려줍니다)
export default function MyPenguinLink() {
  const { loggedIn, ownedId, ready, refresh } = useMyAccount()
  const [open, setOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // 메뉴 바깥을 누르거나 Esc 를 누르면 닫습니다
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const leave = async () => {
    if (leaving) return
    setLeaving(true)
    try {
      await signOut()
      clearMySession()
      refresh()
      setOpen(false)
      toast('로그아웃했어요 🐧')
    } catch (err) {
      toast(err instanceof Error ? err.message : '로그아웃하지 못했어요', 'error', {
        report: true,
      })
    } finally {
      setLeaving(false)
    }
  }

  // 확인이 끝나기 전에는 자리만 잡아둬서 버튼이 깜빡이지 않게 합니다
  if (!ready) return <span className="ml-auto" />

  if (!loggedIn) {
    return (
      <Link
        href="/login"
        className={`${PILL} ml-auto bg-peri-400 hover:bg-peri-500 text-white`}
      >
        로그인
      </Link>
    )
  }

  return (
    <div ref={rootRef} className="relative ml-auto shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`${PILL} bg-peri-50 border border-peri-200 hover:bg-peri-100 text-peri-600`}
      >
        🐧 내 펭귄
        <span className={`text-[10px] transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>

      {open && (
        <div
          role="menu"
          className="animate-toast-in absolute right-0 top-full mt-2 w-40 py-1.5 bg-white rounded-2xl border border-peri-100 shadow-lg overflow-hidden"
        >
          {ownedId && (
            <Link
              role="menuitem"
              href={`/profile?id=${ownedId}`}
              onClick={() => setOpen(false)}
              className={MENU_ITEM}
            >
              🐧 프로필
            </Link>
          )}
          {ownedId && (
            <Link
              role="menuitem"
              href="/pebbles"
              onClick={() => setOpen(false)}
              className={MENU_ITEM}
            >
              🪨 관심 목록
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={leave}
            disabled={leaving}
            className={`${MENU_ITEM} disabled:opacity-60`}
          >
            👋 {leaving ? '로그아웃 중...' : '로그아웃'}
          </button>
          <div className="my-1 border-t border-peri-50" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              openBugReport()
            }}
            className={MENU_ITEM}
          >
            🐞 버그 신고
          </button>
        </div>
      )}
    </div>
  )
}
