'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import MyPenguinLink from '@/components/MyPenguinLink'
import PenguinAvatar from '@/components/PenguinAvatar'
import { birthYearLabel } from '@/lib/age'
import { ACCOUNT_SESSION } from '@/lib/editAuth'
import { fetchPebbleBox, type PebbleBox, type PebbleEntry } from '@/lib/likes'
import { profileLook } from '@/lib/profileLook'
import { fetchProfiles } from '@/lib/supabase'
import { useMyAccount } from '@/lib/useMyAccount'
import type { Profile } from '@/types'

// 관심 목록 🪨 — 남은 조약돌, 내가 보낸 조약돌, 나에게 온 조약돌.
// 헤더 「🐧 내 펭귄」 메뉴에서 들어옵니다. 계정에 연결된 내 펭귄 기준으로 보여줍니다
export default function PebblesPage() {
  const { loggedIn, ownedId, ready } = useMyAccount()
  const [box, setBox] = useState<PebbleBox | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ownedId) return
    let cancelled = false
    setError(null)
    Promise.all([fetchPebbleBox(ownedId, ACCOUNT_SESSION), fetchProfiles()])
      .then(([pebbles, list]) => {
        if (cancelled) return
        if (!pebbles) {
          setError('아직 DB가 연결되지 않았어요 🐧')
          return
        }
        setBox(pebbles)
        setProfiles(list ?? [])
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '관심 목록을 불러오지 못했어요')
        }
      })
    return () => {
      cancelled = true
    }
  }, [ownedId])

  const byId = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles])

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
          href="/browse"
          className="w-8 h-8 flex items-center justify-center rounded-full bg-peri-50 text-peri-500 hover:bg-peri-100 transition-colors text-lg"
        >
          ←
        </Link>
        <h1 className="font-display text-xl text-slate-800">관심 목록 🪨</h1>
        <MyPenguinLink />
      </header>

      <div className="max-w-sm mx-auto px-4 py-6 flex flex-col gap-6">
        {!ready ? (
          <Loading />
        ) : !loggedIn ? (
          <Notice
            text="로그인하면 주고받은 조약돌을 볼 수 있어요"
            href="/login"
            cta="로그인"
          />
        ) : !ownedId ? (
          <Notice
            text="내 펭귄을 계정에 연결하면 관심 목록이 생겨요"
            href="/browse"
            cta="둘러보기에서 연결하기"
          />
        ) : error ? (
          <p className="text-xs text-rose-500 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
            {error}
          </p>
        ) : !box ? (
          <Loading />
        ) : (
          <>
            <PebbleWallet left={box.left} limit={box.limit} />

            <EntrySection
              title="나에게 온 조약돌"
              empty="아직 받은 조약돌이 없어요. 곧 올 거예요 🐧"
              entries={box.received}
              byId={byId}
              direction="received"
            />

            <EntrySection
              title="내가 보낸 조약돌"
              empty="마음에 드는 펭귄에게 조약돌을 건네 보세요"
              entries={box.sent}
              byId={byId}
              direction="sent"
            />
          </>
        )}
        <div className="h-4" />
      </div>
    </main>
  )
}

/* ── 남은 조약돌 ── */

function PebbleWallet({ left, limit }: { left: number; limit: number }) {
  return (
    <section className="bg-white rounded-3xl border border-peri-100 p-5 flex flex-col items-center gap-3 shadow-sm">
      <p className="text-xs text-slate-500">남은 조약돌</p>
      <div className="flex gap-2" aria-label={`${limit}개 중 ${left}개 남음`}>
        {Array.from({ length: limit }, (_, i) => (
          <span
            key={i}
            className={`w-10 h-8 rounded-[50%] transition-all ${
              i < left
                ? 'bg-gradient-to-br from-slate-300 to-slate-400 shadow-inner'
                : 'border-2 border-dashed border-slate-200'
            }`}
          />
        ))}
      </div>
      <p className="font-display text-2xl text-slate-700">
        {left} <span className="text-base text-slate-400">/ {limit}</span>
      </p>
      <p className="text-[11px] text-slate-400 text-center">
        {left === 0
          ? '조약돌을 모두 건넸어요. 답을 기다려 볼까요?'
          : '조약돌을 보낼 때마다 1개씩 줄어들어요'}
      </p>
    </section>
  )
}

/* ── 주고받은 목록 ── */

function EntrySection({
  title,
  empty,
  entries,
  byId,
  direction,
}: {
  title: string
  empty: string
  entries: PebbleEntry[]
  byId: Map<string, Profile>
  direction: 'sent' | 'received'
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-sm text-slate-600 px-1">
        {title} <span className="text-peri-400">{entries.length}</span>
      </h2>
      {entries.length === 0 ? (
        <p className="text-sm text-slate-400 text-center bg-white/60 rounded-2xl py-6 px-4">
          {empty}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {entries.map((entry) => (
            <EntryCard
              key={entry.profileId}
              entry={entry}
              profile={byId.get(entry.profileId) ?? null}
              direction={direction}
            />
          ))}
        </div>
      )}
    </section>
  )
}

function EntryCard({
  entry,
  profile,
  direction,
}: {
  entry: PebbleEntry
  profile: Profile | null
  direction: 'sent' | 'received'
}) {
  const date = new Date(entry.createdAt).toLocaleDateString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
  })

  // 목록에서 사라진(삭제된) 펭귄이면 링크 없이 보여줍니다
  const body = (
    <div className="bg-white rounded-2xl border border-peri-100 p-3 flex gap-3">
      {profile ? (
        <PenguinAvatar look={profileLook(profile)} size={44} />
      ) : (
        <span className="w-11 h-11 shrink-0 rounded-full bg-slate-100 flex items-center justify-center">
          🐧
        </span>
      )}
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-semibold text-slate-700 truncate">
            {profile?.name ?? '떠난 펭귄'}
          </p>
          {entry.matched && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 bg-amber-100 text-amber-600">
              매칭 성사 🎉
            </span>
          )}
          <span className="ml-auto text-[11px] text-slate-400 shrink-0">{date}</span>
        </div>
        {profile && (
          <p className="text-[11px] text-slate-400 truncate">
            {birthYearLabel(profile.birthYear)}
            {profile.job ? ` · ${profile.job}` : ''}
          </p>
        )}
        {entry.message && (
          <p className="text-sm text-slate-600 bg-peri-50 rounded-xl px-3 py-2 whitespace-pre-line break-words">
            {entry.message}
          </p>
        )}
        {direction === 'received' && !entry.matched && profile && (
          <p className="text-[11px] text-rose-400 font-semibold">
            나도 조약돌을 보내면 매칭돼요 →
          </p>
        )}
      </div>
    </div>
  )

  if (!profile) return body
  return (
    <Link href={`/profile?id=${profile.id}`} className="active:scale-[0.99] transition-transform">
      {body}
    </Link>
  )
}

/* ── 공통 ── */

function Loading() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-slate-500">
      <span className="text-4xl animate-bounce">🪨</span>
      <p className="text-sm">관심 목록을 불러오는 중...</p>
    </div>
  )
}

function Notice({ text, href, cta }: { text: string; href: string; cta: string }) {
  return (
    <div className="bg-white rounded-3xl border border-peri-100 p-6 flex flex-col items-center gap-3 text-center shadow-sm">
      <span className="text-4xl">🐧</span>
      <p className="text-sm text-slate-500">{text}</p>
      <Link
        href={href}
        className="min-h-[40px] px-5 flex items-center rounded-2xl bg-peri-400 hover:bg-peri-500 text-white text-sm font-semibold transition-colors"
      >
        {cta}
      </Link>
    </div>
  )
}
