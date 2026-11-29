'use client'

import { useEffect, useState } from 'react'
import { currentSession, fetchMyProfileId, onAuthChange } from '@/lib/auth'

export interface MyAccount {
  /** 이메일 계정으로 로그인한 상태인지 */
  loggedIn: boolean
  /** 로그인한 계정의 이메일 (로그인 전이면 null) */
  email: string | null
  /** 내 계정에 연결된 펭귄 id (연결 안 했으면 null) */
  ownedId: string | null
  /** 첫 확인이 끝났는지 — 끝나기 전에는 버튼을 깜빡이지 않도록 숨깁니다 */
  ready: boolean
}

const SIGNED_OUT: MyAccount = {
  loggedIn: false,
  email: null,
  ownedId: null,
  ready: true,
}

// 로그인 상태와 "내 계정에 연결된 펭귄"을 함께 봅니다.
// 홈·둘러보기·상세가 같은 판단을 쓰므로 한곳에 모았습니다.
// DB 미설정이거나 조회가 실패하면 비로그인으로 다룹니다
export function useMyAccount(): MyAccount & { refresh: () => void } {
  const [state, setState] = useState<MyAccount>({
    loggedIn: false,
    email: null,
    ownedId: null,
    ready: false,
  })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false

    const sync = () => {
      currentSession()
        .then(async ({ loggedIn, email }) => {
          if (!loggedIn) {
            if (!cancelled) setState(SIGNED_OUT)
            return
          }
          // 연결된 펭귄 조회가 실패해도(마이그레이션 전 등) 로그인 상태는 유지합니다.
          // 그래야 로그아웃 버튼이 사라지지 않습니다
          let ownedId: string | null = null
          try {
            ownedId = await fetchMyProfileId()
          } catch {
            ownedId = null
          }
          if (!cancelled) {
            setState({ loggedIn: true, email, ownedId, ready: true })
          }
        })
        .catch(() => {
          if (!cancelled) setState(SIGNED_OUT)
        })
    }

    sync()
    const unsubscribe = onAuthChange(sync)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [nonce])

  return { ...state, refresh: () => setNonce((n) => n + 1) }
}
