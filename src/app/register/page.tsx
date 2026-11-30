"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import PenguinCustomizer from "@/components/PenguinCustomizer";
import {
  DEFAULT_LOOK,
  randomLook,
  type PenguinLook,
} from "@/config/penguinLook";
import { SAMPLE_MATCHMAKERS } from "@/data/sampleProfiles";
import {
  adjectives,
  nouns,
  generateNickname,
  splitNickname,
} from "@/data/nicknames";
import {
  fetchMatchmakers,
  fetchProfileById,
  insertProfile,
  updateProfile,
  wrongPasswordMessage,
} from "@/lib/supabase";
import { EDIT_PASSWORD_KEY } from "@/lib/editAuth";
import {
  PASSWORD_HINT,
  PASSWORD_PATTERN,
  claimPendingProfile,
  signUpWithPassword,
} from "@/lib/auth";
import { useMyAccount } from "@/lib/useMyAccount";
import { toast } from "@/components/common/Toast";
import { lookFromSeed } from "@/config/penguinLook";
import {
  APPEARANCE_OPTIONS,
  CUSTOM_APPEARANCE,
  joinAppearance,
  parseAppearance,
  splitAppearance,
} from "@/lib/appearance";
import type { Matchmaker } from "@/types";

const RELATIONSHIP_OPTIONS = [
  "고등학교 친구",
  "대학교 친구",
  "직장 동료",
  "지인",
  "모르는 사이",
];
const DRINKING_OPTIONS = ["좋아해요", "보통이에요", "싫어해요"];
const SMOKING_OPTIONS = ["흡연자", "비흡연자"];
const RELIGION_OPTIONS = ["개신교", "가톨릭", "불교", "그 외 종교", "무교"];
type Gender = "male" | "female" | "";

interface FormState {
  name: string;
  birthYear: string;
  gender: Gender;
  height: string;
  job: string;
  hobbies: string;
  mbti: string;
  residence: string;
  drinking: string;
  smoking: string;
  religion: string;
  matchmakerId: string;
  relationship: string;
  idealBirthYearMin: string;
  idealBirthYearMax: string;
  idealHeightMin: string;
  idealHeightMax: string;
  idealAppearance: string; // 고른 칩들을 쉼표로 이은 값 (APPEARANCE_OPTIONS 중에서)
  idealAppearanceCustom: string;
  idealMustHave: string;
  bio: string;
  password: string;
  email: string;
}

// useSearchParams(수정 모드 판별)는 정적 빌드에서 Suspense 경계가 필요합니다
export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // 수정 모드: /register?edit=<프로필 id>
  const editId = searchParams?.get("edit") ?? null;
  // 로그인 상태면 계정을 새로 만들지 않고 바로 연결합니다
  const { loggedIn, email: accountEmail, ownedId } = useMyAccount();
  const emailLocked = !editId && loggedIn && accountEmail != null;
  const [editPassword, setEditPassword] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [penguinLook, setPenguinLook] = useState<PenguinLook>(DEFAULT_LOOK);
  // 이상형 출생연도를 직접 수정했다면 더 이상 자동으로 채우지 않습니다
  const [idealYearTouched, setIdealYearTouched] = useState(false);
  // 닉네임 = 형용사 + 명사 조합
  const [selectedAdj, setSelectedAdj] = useState("");
  const [selectedNoun, setSelectedNoun] = useState("");
  const [matchmakers, setMatchmakers] = useState<Matchmaker[]>([]);
  const [form, setForm] = useState<FormState>({
    name: "",
    birthYear: "",
    gender: "",
    height: "",
    job: "",
    hobbies: "",
    mbti: "",
    residence: "",
    drinking: "",
    smoking: "",
    religion: "",
    matchmakerId: "",
    relationship: "",
    idealBirthYearMin: "",
    idealBirthYearMax: "",
    idealHeightMin: "150",
    idealHeightMax: "190",
    idealAppearance: "",
    idealAppearanceCustom: "",
    idealMustHave: "",
    bio: "",
    password: "",
    email: "",
  });

  // 첫 진입 시 프로필 사진 + 닉네임 랜덤 선택
  // (초기 state로 하면 프리렌더와 값이 달라져 hydration 오류가 나므로 effect에서 설정)
  // 수정 모드에서는 기존 프로필 값으로 폼을 채웁니다
  useEffect(() => {
    if (!editId) {
      setPenguinLook(randomLook());
      const nickname = generateNickname();
      const [adj, noun] = splitNickname(nickname);
      setSelectedAdj(adj);
      setSelectedNoun(noun);
      set("name", nickname);
      return;
    }

    // 상세 페이지에서 비밀번호 확인을 거치지 않고 들어오면 돌려보냅니다
    const pw = sessionStorage.getItem(EDIT_PASSWORD_KEY);
    if (!pw) {
      router.replace(`/profile?id=${editId}`);
      return;
    }
    setEditPassword(pw);
    setIdealYearTouched(true);

    fetchProfileById(editId)
      .then((p) => {
        if (!p) {
          toast("프로필을 찾을 수 없어요 🐧", "error");
          router.replace("/browse");
          return;
        }
        const [adj, noun] = splitNickname(p.name);
        setSelectedAdj(adj);
        setSelectedNoun(noun);
        setPenguinLook(p.penguinLook ?? lookFromSeed(p.id));
        // 목록에 없는 외모 값은 '직접 입력' 칸에 채웁니다
        const appearance = parseAppearance(p.idealAppearance);
        setForm({
          name: p.name,
          birthYear: String(p.birthYear),
          gender: p.gender,
          height: p.height != null ? String(p.height) : "",
          job: p.job,
          hobbies: p.hobbies ?? "",
          mbti: p.mbti,
          residence: p.residence,
          drinking: p.drinking,
          smoking: p.smoking,
          religion: p.religion,
          matchmakerId: p.matchmakerId ?? "",
          relationship: p.relationship,
          idealBirthYearMin:
            p.idealBirthYearMin != null ? String(p.idealBirthYearMin) : "",
          idealBirthYearMax:
            p.idealBirthYearMax != null ? String(p.idealBirthYearMax) : "",
          idealHeightMin:
            p.idealHeightMin != null ? String(p.idealHeightMin) : "",
          idealHeightMax:
            p.idealHeightMax != null ? String(p.idealHeightMax) : "",
          idealAppearance: appearance.selected.join(","),
          idealAppearanceCustom: appearance.custom,
          idealMustHave: p.idealMustHave,
          bio: p.bio,
          password: "",
          email: "",
        });
      })
      .catch(() => {
        toast("프로필을 불러오지 못했어요. 다시 시도해 주세요.", "error");
        router.replace(`/profile?id=${editId}`);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  // 주선자 목록 로드 (DB 미설정 시 샘플 주선자)
  useEffect(() => {
    let cancelled = false;
    fetchMatchmakers()
      .then((data) => {
        if (!cancelled) setMatchmakers(data ?? SAMPLE_MATCHMAKERS);
      })
      .catch(() => {
        if (!cancelled) setMatchmakers(SAMPLE_MATCHMAKERS);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (field: keyof FormState, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  // 본인 출생연도를 넣으면 이상형 출생연도를 ±1로 미리 채워줍니다
  // (이상형 쪽을 직접 고친 뒤에는 건드리지 않습니다)
  const setBirthYear = (value: string) => {
    const year = Number(value);
    const fillIdeal =
      !idealYearTouched && /^\d{4}$/.test(value) && year >= 1900 && year <= 2100;

    setForm((prev) => ({
      ...prev,
      birthYear: value,
      ...(fillIdeal
        ? {
            idealBirthYearMin: String(year - 1),
            idealBirthYearMax: String(year + 1),
          }
        : {}),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!form.name.trim() || !form.birthYear || !form.gender) {
      toast("출생연도, 성별은 꼭 입력해 주세요 🐧", "error");
      return;
    }

    if (
      (form.idealBirthYearMin &&
        form.idealBirthYearMax &&
        Number(form.idealBirthYearMin) > Number(form.idealBirthYearMax)) ||
      (form.idealHeightMin &&
        form.idealHeightMax &&
        Number(form.idealHeightMin) > Number(form.idealHeightMax))
    ) {
      toast("이상형 범위를 확인해 주세요 (최소값이 최대값보다 커요) 🐧", "error");
      return;
    }

    // 계정 하나에 펭귄 하나입니다 (profiles.user_id unique).
    // 이미 연결된 펭귄이 있는데 또 등록하면 새 프로필이 계정에 붙지 못해
    // 고아가 되므로, 등록 자체를 막고 내 펭귄으로 보냅니다
    if (!editId && loggedIn && ownedId) {
      toast("이미 등록한 펭귄이 있어요. 수정으로 바꿀 수 있어요 🐧", "error");
      router.push(`/profile?id=${ownedId}`);
      return;
    }

    if (!editId && !PASSWORD_PATTERN.test(form.password)) {
      toast(`비밀번호는 ${PASSWORD_HINT}로 입력해 주세요 🐧`, "error");
      return;
    }

    if (
      !editId &&
      !emailLocked &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    ) {
      toast("알림을 받을 이메일 주소를 확인해 주세요 🐧", "error");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        birthYear: Number(form.birthYear),
        gender: form.gender,
        height: form.height ? Number(form.height) : null,
        job: form.job.trim(),
        hobbies: form.hobbies.trim() || null,
        mbti: form.mbti.trim().toUpperCase(),
        residence: form.residence.trim(),
        drinking: form.drinking,
        smoking: form.smoking,
        religion: form.religion,
        idealBirthYearMin: form.idealBirthYearMin
          ? Number(form.idealBirthYearMin)
          : null,
        idealBirthYearMax: form.idealBirthYearMax
          ? Number(form.idealBirthYearMax)
          : null,
        idealHeightMin: form.idealHeightMin
          ? Number(form.idealHeightMin)
          : null,
        idealHeightMax: form.idealHeightMax
          ? Number(form.idealHeightMax)
          : null,
        idealAppearance: joinAppearance(
          splitAppearance(form.idealAppearance),
          form.idealAppearanceCustom,
        ),
        idealMustHave: form.idealMustHave.trim(),
        matchmakerId: form.matchmakerId || null,
        relationship: form.relationship,
        bio: form.bio.trim(),
        penguinLook,
      };

      if (editId && editPassword) {
        // 수정 모드
        const result = await updateProfile(editId, editPassword, payload);
        if (result === "no-db") {
          toast("아직 DB가 연결되지 않았어요. 관리자에게 문의해 주세요 🐧", "error");
          return;
        }
        if (result === "wrong-password") {
          toast(await wrongPasswordMessage(editId), "error");
          return;
        }
        sessionStorage.removeItem(EDIT_PASSWORD_KEY);
        toast("프로필이 수정되었어요! ✨");
        router.push(`/profile?id=${editId}`);
        return;
      }

      // ──────────────────────────────────────────────────────────
      // 1) 계정을 먼저 확보합니다.
      //    프로필보다 먼저 하는 이유: 중복 이메일이면 프로필을 만들지
      //    않고 멈춰야 합니다. 거꾸로 하면 계정에 영원히 연결되지 않는
      //    "고아 프로필"이 둘러보기에 남습니다
      // ──────────────────────────────────────────────────────────
      let accountReady = loggedIn;

      if (!loggedIn) {
        let result;
        try {
          result = await signUpWithPassword(form.email, form.password);
        } catch (err) {
          // 계정도 프로필도 만들어지지 않았습니다 — 그대로 다시 시도하면 됩니다
          toast(
            err instanceof Error ? err.message : "계정 만들기에 실패했어요 🐧",
            "error",
            { report: true },
          );
          return;
        }

        if (result === "no-db") {
          toast("아직 DB가 연결되지 않았어요. 관리자에게 문의해 주세요 🐧", "error");
          return;
        }
        if (result === "already-exists") {
          toast(
            "이 이메일로 이미 등록했어요. 로그인해서 내 펭귄을 확인해 주세요 🐧",
            "error",
          );
          router.push("/login");
          return;
        }
        if (result === "rate-limited") {
          toast(
            "확인 메일을 방금 보냈어요. 잠시 후 다시 시도해 주세요 🐧",
            "error",
          );
          return;
        }
        accountReady = result === "logged-in";
      }

      // ──────────────────────────────────────────────────────────
      // 2) 프로필 저장. 여기서 실패해도 "펭귄 없는 계정"만 남아
      //    로그인 후 다시 등록할 수 있습니다 (고아 프로필과 달리 해롭지 않습니다)
      // ──────────────────────────────────────────────────────────
      // 연결은 계정 이메일 기준(claim_pending_profile)이라, 로그인 상태에서는
      // 입력값이 아니라 계정 이메일을 저장해야 연결이 됩니다
      const pendingEmail = emailLocked ? accountEmail! : form.email;
      const saved = await insertProfile(payload, form.password, pendingEmail);

      if (saved === "no-db") {
        toast("아직 DB가 연결되지 않았어요. 관리자에게 문의해 주세요 🐧", "error");
        return;
      }
      if (saved === "email-taken") {
        toast(
          "이 이메일로 등록 대기 중인 펭귄이 있어요. 메일의 링크를 눌러 연결해 주세요 🐧",
          "error",
        );
        router.push("/login");
        return;
      }

      // ──────────────────────────────────────────────────────────
      // 3) 안내. 이미 로그인한 상태면 방금 만든 펭귄을 바로 연결합니다
      // ──────────────────────────────────────────────────────────
      if (accountReady) {
        let myId: string | null = null;
        try {
          myId = await claimPendingProfile();
        } catch {
          // 연결에 실패해도 프로필은 저장됐습니다. 다음 로그인 때 연결됩니다
        }
        toast("펭귄이 등록됐어요! 🎉");
        router.push(myId ? `/profile?id=${myId}` : "/browse");
        return;
      }

      router.push(`/register/sent?email=${encodeURIComponent(form.email.trim())}`);
      return;
    } catch (err) {
      toast(
        err instanceof Error
          ? err.message
          : "등록 중 문제가 생겼어요. 다시 시도해 주세요.",
        "error",
        { report: true },
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      className="min-h-screen"
      style={{
        background:
          "linear-gradient(to bottom, #F7FBFF 0%, #E6F1FC 45%, #CFE3F7 100%)",
      }}
    >
      {/* 상단 헤더 */}
      <header className="sticky top-0 z-20 bg-white/75 backdrop-blur-md border-b border-peri-100 flex items-center gap-3 px-4 h-14">
        <Link
          href="/"
          className="w-8 h-8 flex items-center justify-center rounded-full bg-peri-50 text-peri-500 hover:bg-peri-100 transition-colors text-lg"
        >
          ←
        </Link>
        <h1 className="font-display text-xl text-slate-800">
          {editId ? "프로필 수정하기 🐧" : "프로필 등록하기 🐧"}
        </h1>
      </header>

      {/* 도트 배경 위에서 글자가 잘 보이도록 반투명 패널을 깔아줍니다 */}
      <form
        onSubmit={handleSubmit}
        className="max-w-sm mx-auto my-4 px-4 py-6 flex flex-col gap-5 bg-white/60 backdrop-blur-[2px] rounded-3xl"
      >
        {/* 필수 항목 안내 */}
        <p className="text-xs text-slate-400 text-right px-1 -mb-3">
          <span className="text-red-500">*</span> 필수 항목
        </p>

        {/* ── 내 펭귄 (프로필 사진 대체) ── */}
        <Section title="내 펭귄">
          <PenguinCustomizer
            value={penguinLook}
            onChange={setPenguinLook}
            previewSize={160}
          />
        </Section>

        {/* ── 기본 정보 ── */}
        <Section title="기본 정보">
          <div className="bg-white rounded-2xl border border-peri-100 divide-y divide-peri-50 overflow-hidden">
            <Row label="닉네임" required>
              <div className="flex items-center justify-end gap-1.5">
                <select
                  value={selectedAdj}
                  onChange={(e) => {
                    setSelectedAdj(e.target.value);
                    set("name", `${e.target.value} ${selectedNoun}`);
                  }}
                  className="w-auto text-sm text-slate-700 text-right bg-transparent focus:outline-none appearance-none"
                >
                  {adjectives.map((adj) => (
                    <option key={adj} value={adj}>
                      {adj}
                    </option>
                  ))}
                </select>
                <span className="text-slate-300 text-[10px] pointer-events-none">
                  ▼
                </span>
                <select
                  value={selectedNoun}
                  onChange={(e) => {
                    setSelectedNoun(e.target.value);
                    set("name", `${selectedAdj} ${e.target.value}`);
                  }}
                  className="w-auto text-sm text-slate-700 text-right bg-transparent focus:outline-none appearance-none"
                >
                  {nouns.map((noun) => (
                    <option key={noun} value={noun}>
                      {noun}
                    </option>
                  ))}
                </select>
                <span className="text-slate-300 text-[10px] pointer-events-none">
                  ▼
                </span>
              </div>
            </Row>

            <Row label="출생연도" required>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={form.birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  className={inputCls}
                />
                <span className="text-slate-300 text-sm shrink-0">년생</span>
              </div>
            </Row>

            <Row label="성별" required>
              <div className="flex gap-1.5">
                {(["male", "female"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => set("gender", g)}
                    className={`flex-1 py-1.5 rounded-full text-sm font-medium transition-all duration-150 ${
                      form.gender === g
                        ? g === "male"
                          ? "bg-peri-400 text-white shadow-sm"
                          : "bg-rose-300 text-white shadow-sm"
                        : "bg-slate-50 text-slate-400 hover:bg-slate-100"
                    }`}
                  >
                    {g === "male" ? "남성" : "여성"}
                  </button>
                ))}
              </div>
            </Row>

            <Row label="키">
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={100}
                  max={250}
                  value={form.height}
                  onChange={(e) => set("height", e.target.value)}
                  className={inputCls}
                />
                <span className="text-slate-300 text-sm shrink-0">cm</span>
              </div>
            </Row>

            <Row label="직업">
              <input
                type="text"
                value={form.job}
                onChange={(e) => set("job", e.target.value)}
                className={inputCls}
              />
            </Row>

            <Row label="취미">
              <input
                type="text"
                placeholder="독서, 요리, 등산 등"
                value={form.hobbies}
                onChange={(e) => set("hobbies", e.target.value)}
                className={inputCls}
              />
            </Row>

            <Row label="MBTI">
              <input
                type="text"
                maxLength={4}
                value={form.mbti}
                onChange={(e) => set("mbti", e.target.value)}
                className={`${inputCls} uppercase`}
              />
            </Row>

            <Row label="거주지">
              <input
                type="text"
                value={form.residence}
                onChange={(e) => set("residence", e.target.value)}
                className={inputCls}
              />
            </Row>

            <Row label="음주">
              <select
                value={form.drinking}
                onChange={(e) => set("drinking", e.target.value)}
                className={`${inputCls} appearance-none`}
              >
                <option value="">선택</option>
                {DRINKING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </Row>

            <Row label="흡연">
              <select
                value={form.smoking}
                onChange={(e) => set("smoking", e.target.value)}
                className={`${inputCls} appearance-none`}
              >
                <option value="">선택</option>
                {SMOKING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </Row>

            <Row label="종교">
              <select
                value={form.religion}
                onChange={(e) => set("religion", e.target.value)}
                className={`${inputCls} appearance-none`}
              >
                <option value="">선택</option>
                {RELIGION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </Row>
          </div>
        </Section>

        {/* ── 주선 정보 ── */}
        <Section title="주선 정보">
          <div className="bg-white rounded-2xl border border-peri-100 divide-y divide-peri-50 overflow-hidden">
            <Row label="주선자">
              <select
                value={form.matchmakerId}
                onChange={(e) => set("matchmakerId", e.target.value)}
                className={`${inputCls} appearance-none`}
              >
                <option value="">주선자 선택</option>
                {matchmakers.map((mm) => (
                  <option key={mm.id} value={mm.id}>
                    {mm.name}
                  </option>
                ))}
              </select>
            </Row>

            <Row label="관계">
              <select
                value={form.relationship}
                onChange={(e) => set("relationship", e.target.value)}
                className={`${inputCls} appearance-none`}
              >
                <option value="">관계 선택</option>
                {RELATIONSHIP_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </Row>
          </div>
        </Section>

        {/* ── 이상형 ── */}
        <Section title="이상형">
          <div className="bg-white rounded-2xl border border-peri-100 divide-y divide-peri-50 overflow-hidden">
            <Row label="출생연도">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={form.idealBirthYearMin}
                  onChange={(e) => {
                    setIdealYearTouched(true);
                    set("idealBirthYearMin", e.target.value);
                  }}
                  className={`${inputCls} text-center`}
                />
                <span className="text-slate-300 text-sm shrink-0">~</span>
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={form.idealBirthYearMax}
                  onChange={(e) => {
                    setIdealYearTouched(true);
                    set("idealBirthYearMax", e.target.value);
                  }}
                  className={`${inputCls} text-center`}
                />
                <span className="text-slate-300 text-sm shrink-0">년생</span>
              </div>
            </Row>

            <Row label="키">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={100}
                  max={250}
                  value={form.idealHeightMin}
                  onChange={(e) => set("idealHeightMin", e.target.value)}
                  className={`${inputCls} text-center`}
                />
                <span className="text-slate-300 text-sm shrink-0">~</span>
                <input
                  type="number"
                  min={100}
                  max={250}
                  value={form.idealHeightMax}
                  onChange={(e) => set("idealHeightMax", e.target.value)}
                  className={`${inputCls} text-center`}
                />
                <span className="text-slate-300 text-sm shrink-0">cm</span>
              </div>
            </Row>

            {/* 칩이 많아서 옆 라벨 대신 위에 라벨을 두고 가로를 넓게 씁니다 */}
            <StackRow label="외모" hint="여러 개 고를 수 있어요">
              <div className="flex flex-wrap gap-2">
                {APPEARANCE_OPTIONS.map((opt) => {
                  const on = splitAppearance(form.idealAppearance).includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        // 빠르게 여러 번 눌러도 빠지지 않게 직전 상태 기준으로 바꿉니다
                        setForm((prev) => {
                          const current = splitAppearance(prev.idealAppearance);
                          const next = current.includes(opt)
                            ? current.filter((v) => v !== opt)
                            : [...current, opt];
                          return { ...prev, idealAppearance: next.join(",") };
                        })
                      }
                      className={`min-h-[36px] px-3.5 rounded-full border text-[13px] whitespace-nowrap active:scale-[0.97] transition-all duration-150 ${
                        on
                          ? "bg-peri-100 border-peri-300 text-peri-600 font-semibold"
                          : "bg-white border-slate-200 text-slate-500 hover:border-peri-200 hover:bg-peri-50"
                      }`}
                    >
                      {on && <span className="mr-1">✓</span>}
                      {opt}
                    </button>
                  );
                })}
              </div>
              {splitAppearance(form.idealAppearance).includes(CUSTOM_APPEARANCE) && (
                <input
                  type="text"
                  placeholder="원하는 상을 적어주세요 (예: 여우상)"
                  value={form.idealAppearanceCustom}
                  onChange={(e) => set("idealAppearanceCustom", e.target.value)}
                  className={stackInputCls}
                />
              )}
            </StackRow>

            <StackRow label="포기할 수 없는 한 가지">
              <input
                type="text"
                placeholder="예: 대화가 잘 통하는 사람"
                value={form.idealMustHave}
                onChange={(e) => set("idealMustHave", e.target.value)}
                className={stackInputCls}
              />
            </StackRow>
          </div>
        </Section>

        {/* ── 한마디 ── */}
        <Section title="한마디">
          <textarea
            placeholder="간단하게 한마디를 남겨주세요 🐧&#10;"
            value={form.bio}
            onChange={(e) => set("bio", e.target.value)}
            rows={4}
            className="w-full bg-white rounded-2xl border border-peri-100 px-4 py-3.5 text-sm text-slate-700 placeholder-slate-300 resize-none focus:outline-none focus:ring-2 focus:ring-peri-200 transition-shadow"
          />
        </Section>

        {/* ── 비밀번호 (등록 시에만) ── */}
        {!editId && (
          <>
            <Section title="비밀번호">
              <div className="bg-white rounded-2xl border border-peri-100 overflow-hidden">
                <Row label="비밀번호" required>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    maxLength={6}
                    placeholder={`${PASSWORD_HINT} · 로그인과 수정에 함께 써요`}
                    value={form.password}
                    onChange={(e) =>
                      set("password", e.target.value.replace(/\D/g, ""))
                    }
                    className={inputCls}
                  />
                </Row>
              </div>
            </Section>

            {/* 알림을 보낼 통로 + 다른 기기에서 돌아올 길 */}
            <Section title="알림 받기">
              <div className="bg-white rounded-2xl border border-peri-100 overflow-hidden">
                <Row label="이메일" required>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="me@example.com"
                    value={emailLocked ? accountEmail! : form.email}
                    onChange={(e) => set("email", e.target.value)}
                    readOnly={emailLocked}
                    className={`${inputCls} ${
                      emailLocked ? "text-slate-400 cursor-not-allowed" : ""
                    }`}
                  />
                </Row>
              </div>
              <p className="text-[11px] text-slate-400 px-1 leading-relaxed">
                {emailLocked
                  ? "로그인한 계정의 이메일로 등록돼요. 저장하면 바로 내 펭귄이 됩니다 🐧"
                  : "조약돌을 받거나 매칭이 되면 메일로 알려드려요. 등록하면 확인 메일을 보내드립니다 🐧"}
                {!emailLocked && (
                  <>
                    <br />
                    링크를 한 번 누르면, 다음부터는{' '}
                    <b className="font-semibold text-slate-500">
                      이 이메일 + 위 비밀번호
                    </b>
                    로 바로 로그인할 수 있어요
                  </>
                )}
              </p>
            </Section>
          </>
        )}

        {/* ── 등록 버튼 ── */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-4 rounded-2xl bg-peri-400 hover:bg-peri-500 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none text-white font-bold text-base tracking-wide transition-all duration-150 shadow-md shadow-peri-200"
        >
          {submitting
            ? editId
              ? "수정 중..."
              : "등록 중..."
            : editId
              ? "수정하기 🐧"
              : "등록하기 🐧"}
        </button>

        <div className="h-6" />
      </form>

    </main>
  );
}

/* ── 내부 컴포넌트 ── */

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-lg text-peri-400 tracking-[0.1em] px-1">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({
  label,
  required = false,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="w-16 text-xs text-slate-400 shrink-0">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </span>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

// 라벨을 위에 두는 줄 — 칩처럼 가로 폭이 필요한 입력에 씁니다
function StackRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="px-4 py-3.5 flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-slate-400">{label}</span>
        {hint && <span className="text-[11px] text-slate-300">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

const stackInputCls =
  "w-full bg-peri-50 rounded-xl px-3.5 py-2.5 text-sm text-slate-700 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-peri-200";

const inputCls =
  "w-full text-sm text-slate-700 placeholder-slate-300 bg-transparent focus:outline-none";
