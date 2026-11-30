"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import MyPenguinPicker from "@/components/MyPenguinPicker";
import MyPenguinLink from "@/components/MyPenguinLink";
import PenguinAvatar from "@/components/PenguinAvatar";
import { profileLook } from "@/lib/profileLook";
import PenguinField from "@/components/PenguinField";
import { SAMPLE_PROFILES } from "@/data/sampleProfiles";
import { MY_PROFILE_KEY, myCredential } from "@/lib/matching";
import { useMyAccount } from "@/lib/useMyAccount";
import {
  fetchLikesSent,
  fetchMyMatches,
  type SendLikeResult,
} from "@/lib/likes";
import { fetchProfiles } from "@/lib/supabase";
import { toast } from "@/components/common/Toast";
import type { Profile } from "@/types";

type GenderFilter = "all" | "male" | "female";

export default function BrowsePage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSample, setIsSample] = useState(false);
  // 샘플을 보여주는 이유가 "DB 미설정"인지 "조회 실패"인지 구분합니다
  const [loadFailed, setLoadFailed] = useState(false);
  const [gender, setGender] = useState<GenderFilter>("all");
  // 궁합을 보려면 "내가 누구인지" 알아야 합니다 (기기에만 저장)
  const [myId, setMyId] = useState<string | null>(null);
  // 내 펭귄 고르기 목록 — 안내 배너에서도 열어야 해서 여기서 들고 있습니다
  const [pickerOpen, setPickerOpen] = useState(false);
  // 로그인 상태 + 내 계정에 연결된 펭귄
  const { loggedIn, ownedId, ready: accountReady } = useMyAccount();

  useEffect(() => {
    setMyId(localStorage.getItem(MY_PROFILE_KEY));
  }, []);

  // 계정에 연결된 펭귄이 있으면 그게 곧 "내 펭귄"입니다 — 고르는 게 아닙니다.
  // (연결된 펭귄과 고른 펭귄이 어긋나면 관심 보내기에서 엉뚱한 비밀번호를 묻게 됩니다)
  useEffect(() => {
    if (!ownedId) return;
    setMyId(ownedId);
    localStorage.setItem(MY_PROFILE_KEY, ownedId);
  }, [ownedId]);

  const selectMe = (id: string | null) => {
    setMyId(id);
    if (id) localStorage.setItem(MY_PROFILE_KEY, id);
    else localStorage.removeItem(MY_PROFILE_KEY);
  };

  // 내가 보낸 관심 / 매칭 성사 목록 (비밀번호로 확인된 경우에만 불러옵니다)
  const [sentLikes, setSentLikes] = useState<Set<string>>(new Set());
  const [matches, setMatches] = useState<Set<string>>(new Set());

  // 로그인한 내 펭귄이거나 이미 비밀번호를 확인한 적 있으면 목록을 미리 불러옵니다.
  // 둘 다 아니면 조용히 넘어가고, 관심 보내기를 처음 누를 때 물어봅니다
  useEffect(() => {
    if (!myId) {
      setSentLikes(new Set());
      setMatches(new Set());
      return;
    }
    const credential = myCredential(myId, ownedId);
    if (!credential) return;

    let cancelled = false;
    Promise.all([
      fetchLikesSent(myId, credential),
      fetchMyMatches(myId, credential),
    ])
      .then(([sent, matched]) => {
        if (cancelled) return;
        if (sent) setSentLikes(new Set(sent));
        if (matched) setMatches(new Set(matched));
      })
      .catch(() => {
        // 비밀번호가 바뀌었거나 문제가 있으면 다음 관심 보내기에서 다시 묻습니다
      });
    return () => {
      cancelled = true;
    };
  }, [myId, ownedId]);

  const handleLikeSent = (toId: string, result: SendLikeResult) => {
    if (result === "wrong-password" || result === "no-db") return;

    setSentLikes((prev) => new Set(prev).add(toId));
    if (result === "matched") {
      setMatches((prev) => new Set(prev).add(toId));
      toast("매칭이 성사됐어요! 🎉 서로 조약돌을 주고받았어요");
    } else if (result === "liked") {
      toast("조약돌을 보냈어요 🪨 상대도 보내면 매칭돼요");
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchProfiles()
      .then((data) => {
        if (cancelled) return;
        // DB 미설정(null) 시 샘플 데이터로 대체
        setProfiles(data ?? SAMPLE_PROFILES);
        setIsSample(data === null);
      })
      .catch(() => {
        if (cancelled) return;
        setProfiles(SAMPLE_PROFILES);
        setIsSample(true);
        setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(
    () => profiles.filter((p) => gender === "all" || p.gender === gender),
    [profiles, gender],
  );

  // 고른 내 펭귄 (목록에서 사라졌으면 null)
  const me = useMemo(
    () => profiles.find((p) => p.id === myId) ?? null,
    [profiles, myId],
  );

  // 인원 수에는 비활성 프로필을 세지 않습니다
  const activeCount = useMemo(
    () => filtered.filter((p) => p.isActive).length,
    [filtered],
  );

  return (
    <main
      className="h-[100dvh] flex flex-col overflow-hidden"
      style={{
        background:
          "linear-gradient(to bottom, #F7FBFF 0%, #E6F1FC 45%, #CFE3F7 100%)",
      }}
    >
      {/* 상단 헤더 */}
      <header className="relative shrink-0 z-30 bg-white/75 backdrop-blur-md border-b border-peri-100 flex items-center gap-3 px-4 h-14">
        <Link
          href="/"
          className="w-8 h-8 flex items-center justify-center rounded-full bg-peri-50 text-peri-500 hover:bg-peri-100 transition-colors text-lg"
        >
          ←
        </Link>
        <h1 className="font-display text-xl text-slate-800">
          프로필 둘러보기 💌
        </h1>
        <MyPenguinLink />
      </header>

      {/* ── 필터 ── */}
      <div className="shrink-0 px-4 pt-3 pb-2 flex flex-col gap-2">
        <div className="flex gap-1.5">
          <FilterChip
            active={gender === "all"}
            onClick={() => setGender("all")}
          >
            전체
          </FilterChip>
          <FilterChip
            active={gender === "male"}
            activeCls="bg-peri-400 text-white shadow-sm"
            onClick={() => setGender("male")}
          >
            남성
          </FilterChip>
          <FilterChip
            active={gender === "female"}
            activeCls="bg-rose-300 text-white shadow-sm"
            onClick={() => setGender("female")}
          >
            여성
          </FilterChip>
        </div>

        {/* 샘플 데이터 안내 */}
        {isSample && !loading && (
          <p className="text-[11px] text-amber-500 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
            {loadFailed
              ? "프로필을 불러오지 못해 샘플 프로필을 보여주고 있어요. 잠시 후 새로고침해 주세요"
              : "아직 DB가 연결되지 않아 샘플 프로필을 보여주고 있어요"}
          </p>
        )}

        {/* 로그인했는데 아직 펭귄을 연결하지 않은 사람에게 길을 알려줍니다.
            내 펭귄을 이미 골라둔 상태면 바로 그 프로필로 보냅니다 */}
        {accountReady && loggedIn && ownedId == null && !isSample && !loading && (
          <div className="text-[11px] text-peri-700 bg-white/85 border border-peri-200 rounded-xl px-3 py-2.5 leading-relaxed">
            🔗 아직 내 펭귄을 계정에 연결하지 않았어요.{" "}
            {me ? (
              <Link
                href={`/profile?id=${me.id}`}
                className="font-semibold underline decoration-peri-300 underline-offset-2"
              >
                {me.name} 프로필로 가서 연결하기 →
              </Link>
            ) : (
              <>
                목록에서 내 펭귄을 고르면 바로 가는 링크가 생겨요.
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="mt-2 w-full min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl bg-peri-400 hover:bg-peri-500 active:scale-[0.98] text-white text-xs font-bold transition-all duration-150"
                >
                  🐧 내 펭귄 고르기
                </button>
              </>
            )}
          </div>
        )}

        {/* 조회는 됐는데 한 마리도 없는 경우 — 조용히 빈 화면을 보여주지 않습니다
            (RLS 정책에서 역할이 빠지면 오류 없이 빈 배열이 옵니다) */}
        {!loading && profiles.length === 0 && (
          <p className="text-[11px] text-amber-600 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
            펭귄을 한 마리도 불러오지 못했어요. 로그인한 뒤부터 이렇다면 DB
            권한 설정(RLS) 문제일 수 있어요 —{" "}
            <code className="font-mono">
              docs/supabase-migration-fix-rls-authenticated.sql
            </code>{" "}
            을 실행해 주세요
          </p>
        )}

        {/* 인원 수 (비활성 프로필 제외) */}
        {!loading && activeCount > 0 && (
          <p className="self-start text-xs text-slate-500 bg-white/70 backdrop-blur-[2px] rounded-full px-3 py-1.5">
            {activeCount}마리의 외로운 펭귄이 돌아다니고 있어요 🐧
          </p>
        )}

        {/* 내 펭귄 고르기 — 고르면 궁합 표시.
            계정에 연결된 사람은 고를 필요가 없으므로 누구인지만 보여줍니다 */}
        {!loading && profiles.length > 0 && ownedId == null && (
          <MyPenguinPicker
            profiles={profiles}
            me={me}
            onSelect={selectMe}
            open={pickerOpen}
            onOpenChange={setPickerOpen}
          />
        )}
        {!loading && ownedId != null && me != null && (
          <p className="self-start min-h-[32px] pl-1.5 pr-3 flex items-center gap-1.5 rounded-full bg-white/80 border border-peri-100 text-xs text-slate-500">
            <PenguinAvatar look={profileLook(me)} size={22} />
            <span className="font-semibold text-peri-600">{me.name}</span>
            <span>· 내 펭귄 기준으로 궁합을 봐요</span>
          </p>
        )}
      </div>

      {/* ── 펭귄들이 돌아다니는 화면 ── */}
      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500">
          <span className="text-4xl animate-bounce">🐧</span>
          <p className="text-sm">펭귄들을 불러오는 중...</p>
        </div>
      ) : (
        <PenguinField
          profiles={filtered}
          me={me}
          sentLikes={sentLikes}
          matches={matches}
          onLikeSent={handleLikeSent}
        />
      )}
    </main>
  );
}

/* ── 내부 컴포넌트 ── */

function FilterChip({
  active,
  activeCls = "bg-slate-700 text-white shadow-sm",
  onClick,
  children,
}: {
  active: boolean;
  activeCls?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[36px] px-3.5 rounded-full text-sm font-medium transition-all duration-150 ${
        active
          ? activeCls
          : "bg-white text-slate-500 border border-peri-100 hover:bg-peri-50"
      }`}
    >
      {children}
    </button>
  );
}
