# TODO — 펭귄팅 🐧

코드 전체를 훑어보고 정리한 개선 목록입니다. 새 기능은 확인 후 아래 "추가 기능" 섹션에 이어서 적습니다.

## 🔴 긴급 (보안 · 버그) — 모두 완료 ✅

- [x] **비밀번호가 누구에게나 노출됨** — `profiles` 조회 정책이 `using (true)`이고 `fetchProfiles`/`fetchProfileById`가 `select('*')`라서 `password` 컬럼까지 브라우저로 내려옵니다. anon key는 배포 번들에 들어 있어 누구나 전체 비밀번호를 읽을 수 있습니다.
  - [x] `select`를 필요한 컬럼만 명시하도록 변경 (`password` 제외) — `src/lib/supabase.ts`
  - [x] DB에서도 막기: 컬럼 단위 조회 권한 SQL 작성 — `docs/supabase-migration-hide-password.sql`
  - [x] 배포 후 Supabase SQL Editor에서 위 SQL 실행 (⚠️ 코드 배포 → SQL 순서)
  - [x] 비밀번호를 평문 대신 해시로 저장 (`pgcrypto` bcrypt + 트리거 자동 해시) — `docs/supabase-migration-hash-password.sql`
- [x] **닉네임 파싱 버그** — 띄어쓰기가 있는 형용사("호기심 많은" 등)가 잘못 쪼개지던 문제. `splitNickname()`(`src/data/nicknames.ts`)으로 형용사 목록에서 찾아 나누도록 수정
- [x] **작업 중인 변경사항 커밋 안 됨** — `docs/supabase-schema.sql` 수정분, `docs/supabase-migration-fix-update-profile.sql` 신규 파일이 git에 올라가 있지 않음

## 🟠 기존 기능 개선

### 프로필 등록/수정 (`/register`)
- [ ] 필수값 안내 문구가 실제 검사와 다름 — 닉네임도 검사하는데 "출생연도, 성별은 꼭 입력해 주세요"로만 안내
- [ ] 출생연도·키 범위를 클라이언트에서 미리 검사 (지금은 DB check 제약에 걸려 영문 에러 메시지가 그대로 alert로 뜸)
- [ ] MBTI를 자유 입력 대신 16개 선택지 또는 형식 검사(`/^[EI][NS][TF][JP]$/`)
- [ ] 등록 시 비밀번호 확인 입력칸 추가 (오타로 수정 불가 상태 방지)
- [ ] 수정 모드에서 비밀번호 변경 기능
- [ ] 거주지를 자유 입력 대신 시/도 선택으로 (추후 매칭 조건에 활용)
- [ ] 폼 중간 이탈 시 입력값 유실 → 임시 저장 또는 이탈 경고

### 프로필 상세 (`/profile`)
- [x] 삭제/상태 변경 시 RPC 결과(`'wrong-password'`, `'no-db'`)를 확인하지 않고 성공 처리함 → `reportFailure()`로 결과값 체크
- [ ] 조회 실패(네트워크 오류)와 "없는 프로필"이 같은 화면으로 표시됨 → 에러 화면 분리 + 다시 시도 버튼
- [ ] 나이 표시를 연 나이 → 만 나이 기준으로 할지 결정 (`src/lib/age.ts`)

### 둘러보기 (`/browse`)
- [ ] DB 조회 에러 시에도 "DB가 연결되지 않아 샘플을 보여준다"고 안내됨 → 에러와 미설정 상태 구분
- [ ] 필터 확장: 나이대, 거주지, 활성 프로필만 보기
- [ ] 펭귄이 많아지면 화면이 꽉 참 → 인원 많을 때 목록 보기 전환 또는 페이지 나누기
- [ ] 새로 등록된 프로필 표시 (NEW 뱃지 등)

### 랜딩 · 공통 UI/UX
- [x] 홈을 랜딩답게 — 펭귄 일러스트, 이용 방법 3단계, 활성 펭귄 수
- [x] `alert` / `confirm` → 서비스 톤에 맞는 토스트·모달 컴포넌트로 교체 — `toast()`(`src/components/common/Toast.tsx`), `confirmDialog()`(`src/components/common/ConfirmDialog.tsx`), `layout.tsx`에 마운트. register/browse/profile/admin 전체 교체 및 배포 확인 완료
- [ ] 조사 처리: "{주선자}과"가 받침 없는 이름에도 "과"로 나옴 → 받침 여부로 과/와 선택하는 헬퍼 추가 (`ProfileBubble`, `profile` 페이지)
- [ ] 헤더·배경 그라데이션이 페이지마다 중복 → 공통 `PageLayout` 컴포넌트로 정리
- [x] 파비콘, OG 이미지/메타 태그(카톡 공유 미리보기) 추가 — `public/og-image.png`(1200x630), `favicon.svg`, `layout.tsx` 메타데이터
- [x] 상세 페이지 공유하기 버튼 — 모바일은 기본 공유 시트(카카오톡 등), 그 외에는 링크 복사 + 토스트 안내
- [ ] 카카오 JavaScript SDK 연동 검토 — 앱 키 발급 + 도메인 등록 필요 (지금은 공유 시트로 대체)
- [ ] 커스텀 404 페이지

### 서비스 접근 · 운영
- [ ] "비공개" 서비스인데 주소만 알면 누구나 조회·등록 가능 → 초대 코드/입장 비밀번호 등 최소한의 접근 제한
- [x] 주선자 추가가 Supabase 대시보드에서만 가능 → 관리자 화면(`/admin`) 추가. 주선자 관리 + 사용자 목록/비활성화. 어디에도 링크하지 않고 주소로만 진입, 비밀번호는 DB(RPC)에서 검증
- [ ] 스팸/장난 등록 방지 (주선자 승인 후 노출 등)

### 코드 정리
- [ ] `src/types/index.ts`의 안 쓰는 타입(`UserProfile`, `Match`, `InterestCategory`) 정리 — 매칭 기능 설계 때 새로 정의
- [ ] `doc/`와 `docs/` 폴더가 나뉘어 있음 → `docs/`로 통합 (CLAUDE.md 규칙 기준)
- [ ] `doc/guides/db-recommendation.md` 예시 코드가 CRA 기준(`REACT_APP_*`)이라 현재 구조와 다름
- [ ] 마이그레이션 SQL이 늘어나는 중 → `docs/migrations/`에 날짜순 정리
- [ ] 비어 있는 `design/` 하위 폴더 정리 또는 자료 채우기

## 🟢 추가 기능

### 마이페이지 (Supabase Auth 도입)
- [x] 로그인 방식 결정 — **이메일 매직링크**. 친구 그룹 규모라 카카오/구글 OAuth 심사·설정 비용이 아깝고, 알림을 보낼 주소를 함께 확보할 수 있어서 선택
- [x] Supabase Auth 설정 + 정적 배포(GitHub Pages) 환경에서 로그인 리다이렉트 URL 설정 — `/auth/callback` 페이지 추가, `basePath`(`/penguin-date`)를 포함한 주소를 Redirect URLs에 등록. README "Supabase 설정" 3번 참고
- [x] `profiles.user_id` 컬럼 추가 (`auth.users` 참조, 1인 1프로필 = `unique`) — `docs/supabase-migration-auth.sql`
- [x] 비로그인 사용자는 비밀번호 방식 유지 — `can_manage(p_id, p_password)` 한 함수에서 분기합니다. `user_id`가 있으면 `auth.uid()`만, 없으면 기존 `password_matches()`. 기존 RPC 7개는 권한 확인 한 줄만 이 함수로 교체
- [x] 비밀번호 프로필을 로그인 계정에 연결하는 "내 프로필 가져오기" — 상세 페이지의 "이 펭귄이 나예요 · 내 계정에 연결하기"(`claim_profile()`). 이메일을 미리 아는 경우엔 `docs/supabase-migration-existing-emails.sql`로 `pending_email`을 채워두면 로그인만으로 자동 연결(`claim_pending_profile()`)
- [x] 로그인/로그아웃 UI — 홈 화면 `MyPenguinBar`(비로그인 "로그인" / 로그인 시 "내 펭귄 보기" + 로그아웃). 헤더 진입 버튼은 마이페이지를 만들 때 함께
- [ ] ⚠️ **배포 전 필수** — Supabase에서 `docs/supabase-migration-auth.sql` 실행. 실행 전에는 `user_id` 컬럼이 없어 모든 프로필 조회가 실패합니다
- [x] 계정과 4자리 비밀번호 **병행** — `can_manage()` 를 배타(CASE)에서 병행(OR)으로. 메일을 못 받는 상황(폰 미로그인, 주소 분실)에서도 들어갈 길을 남깁니다 — `docs/supabase-migration-password-and-account.sql`
- [x] 4자리 비밀번호 전수 시도 차단 — 5회 실패 시 10분 잠금 (`password_attempts`), 화면에 남은 시간 안내 — `docs/supabase-migration-password-attempts.sql`
- [x] 헤더에 내 펭귄 진입 버튼 + 로그아웃 — 둘러보기·상세 헤더의 「🐧 내 펭귄」, 로그아웃은 상세의 계정 박스와 홈
- [x] 비밀번호 6자리 통합 — 계정 로그인과 프로필 관리에 같은 숫자 6자리. 기존 4자리는 앞에 `00`(1234 → 001234), 해시라 DB에서 못 고치므로 검증 시 호환 + 자동 승격 — `docs/supabase-migration-six-digit-password.sql`
- [x] 이메일 + 비밀번호 로그인 — `signInWithPassword()`. 매직링크는 비밀번호 미설정·분실 시 경로로 유지(별도 재설정 플로우 불필요)
- [x] 비밀번호 설정·변경 — 내 프로필 계정 박스의 「비밀번호 설정」. 계정(`updateUser`)과 프로필(`set_profile_password()`)을 같은 값으로 함께 바꾸고, RPC가 로그인한 본인만 허용해 어긋남을 DB에서 막습니다 — `docs/supabase-migration-set-password.sql`
- [x] 같은 이메일로 펭귄 두 마리 등록되는 문제 — 등록 순서를 "계정 먼저 → 프로필 나중"으로. 미확인 계정 재등록은 화면에서 안 막히므로 `pending_email` 부분 unique 인덱스로 DB에서 차단, 로그인 상태에서는 이메일 입력칸을 계정 이메일로 고정 — `docs/supabase-migration-pending-email-unique.sql`
- [x] 배포 전 자동 확인 — `npm run smoke`(화면 26항목, 설치된 Chrome 헤드리스 + CDP)와 `npm run check-db`(DB·보안 31항목). 추가 의존성 0개, 실패 시 종료 코드 1. 5회 잠금 테스트는 10분짜리 흔적을 남겨 `--lock` 옵션으로 분리
- [x] 단위 테스트 — Vitest 23개. `compatibility()` 15개(제외 조건, 나이·키 양방향, 경계값, `inRange` null 처리), `ageFromBirthYear`(`vi.setSystemTime` 으로 시간 고정), `PASSWORD_PATTERN`. 뮤테이션 4종(양방향 한쪽 제거, null 처리 반전, 조건 없음 분기 제거, 동성 제외 삭제)으로 테스트가 실제로 잡는지 확인
- [ ] 알림 메일 실제 발송 (관심 받음 / 매칭 성사) — 지금은 계정 확인·로그인 링크만 보냅니다. Edge Function 필요
- [ ] 이메일 변경 — Supabase `updateUser({ email })` 는 기존·새 주소 양쪽에 확인 메일을 보내므로 `/auth/callback` 에서 `type=email_change` 처리와 "확인 대기 중" 표시가 필요합니다. 당장은 대시보드 Authentication > Users 에서 직접 변경
- [ ] 마이페이지 (`/mypage`) — 내 프로필 보기·수정·쉬기·삭제를 한 화면에서
- [ ] 내 펭귄 꾸미기를 마이페이지로 이동 (`/avatar` 정리)
- [ ] 받은 관심 / 보낸 관심 목록
- [ ] 내 매칭 현황 (대기 중 / 성사 / 종료)

### 매칭
- [ ] 매칭 DB 설계 — `likes`(보낸 사람, 받는 사람), `matches`(두 프로필, 상태, 생성일) 테이블 + RLS
- [x] 이상형 추천 (1단계) — 내 펭귄을 고르면 이상형 조건(나이·키)이 **양방향으로** 맞는 펭귄에 ✨ 표시. 조건이 비어 있으면 '상관없음'으로 통과, 이성끼리만 계산. DB 변경 없이 공개 데이터로 화면에서 계산 (`src/lib/matching.ts`)
- [x] 매칭 2단계 — 관심 보내기 → 상호 관심 시 성사. `likes`/`matches` 테이블 + RPC(`send_like`/`fetch_likes_sent`/`fetch_likes_received`/`fetch_my_matches`) 추가 — `docs/supabase-migration-likes.sql` 실행 필요.
  관심 보내기를 처음 누를 때만 비밀번호를 물어보고(`LikeButton`), 성공하면 세션에 기억해 둡니다(`src/lib/matching.ts`의 `getMySession`/`setMySession`, sessionStorage). 이성에게만·본인 제외·상대 활동 중일 때만 버튼이 보이고, DB에서도 같은 조건을 다시 검사합니다. 말풍선과 상세 페이지 양쪽에 붙였습니다 (`LikeButton` 공용 컴포넌트)
- [x] 매칭 3단계 — 관리자(`/admin`)의 "매칭 현황" 탭에서 성사된 매칭(양쪽 프로필 + 주선자 이름)을 확인하고, 오프라인으로 연락처를 전달한 뒤 "연결 완료로 표시" 처리. 주선자 로그인은 아직 없어 관리자가 대신 확인 — `docs/supabase-migration-admin-matches.sql` 실행 필요 (`admin_list_matches`/`admin_set_match_status` RPC 추가, `matches.status`를 `'matched'`/`'introduced'`로 정리)
  배포 확인 완료 — 실제 배포 사이트(GitHub Pages)에서 테스트 프로필로 매칭 성사 → 관리자 화면에서 양쪽 주선자 이름 정상 표시 → 연결 완료 표시 → 새로고침 후에도 상태 유지까지 확인. 테스트 데이터는 정리함
- [ ] 이상형에 '찾는 성별' 필드가 없어 현재는 이성끼리로 고정됨 — 필요해지면 추가
- [x] 주선자 연결 — 매칭 3단계로 구현 (위 항목 참고, 앱에 연락처 공개 안 함)
- [ ] 주선자 추천 — 주선자가 두 사람을 골라 제안, 양쪽 수락 시 성사
- [ ] 매칭 후 상태 기록 (만남 예정 / 만남 완료 / 연애 중 🎉) → 연애 중이면 프로필 자동 비활성화
- [ ] 이미 매칭됐거나 거절한 상대는 추천에서 제외
- [ ] 알림 — 1단계: 주선자가 화면에서 직접 확인 / 2단계: Supabase Edge Function으로 알림 검토
