# 펭귄팅 (Penguin Date) 🐧

친구들이 서로를 소개해주는 비공개 소개팅 웹사이트입니다.

## 실행 방법

```bash
npm install
npm run dev       # 로컬 개발 서버 (localhost:3000)
npm run build     # 프로덕션 빌드 (out/ 에 정적 파일 생성)
npm run lint      # ESLint 검사
npm test          # 단위 테스트 (Vitest)
npm run smoke     # 화면 스모크 테스트 (로컬). `-- --prod` 로 배포본 확인
npm run check-db  # DB 마이그레이션·보안 검증
npm run deploy    # GitHub Pages 배포 (빌드 후 gh-pages -d out)
```

배포 주소: https://waterrr17.github.io/penguin-date

## 배포 전 확인

테스트 러너나 추가 의존성 없이, 설치된 Chrome 과 Supabase 에 직접 물어서 확인합니다.

```bash
npm run lint && npx tsc --noEmit && npm test && npm run build   # 정적 검사 + 단위 테스트
npm run smoke                     # 로컬 화면 (개발 서버가 떠 있어야 합니다)
npm run check-db                  # DB·보안
npm run deploy
npm run smoke -- --prod           # 배포본 화면
```

- **`npm test`** — 순수 함수 단위 테스트 23개 (Vitest). 브라우저도 DB도 필요 없어 즉시 끝납니다
  - `compatibility()` 궁합 계산 15개 — 제외 조건(본인·동성·비활성·조건 없음), 나이·키 **양방향** 비교, 경계값, 키를 안 적은 사람을 떨어뜨리지 않는 `inRange` 의 null 처리. 양방향 중 한쪽을 빼거나 null 처리를 뒤집으면 해당 테스트가 정확히 실패하는 것까지 확인했습니다
  - `ageFromBirthYear` 는 `new Date()` 를 쓰므로 `vi.setSystemTime` 으로 시간을 고정합니다 (해가 바뀌어도 안 깨집니다)
  - `PASSWORD_PATTERN` 자리수·앵커 — Supabase Auth 의 최소 길이(6자)와 어긋나지 않게 못 박습니다

- **`npm run smoke`** — 설치된 Chrome 을 헤드리스로 띄워 실제로 클릭·입력합니다. 로그인 화면(비밀번호 6자리, 메일 링크 전환), 둘러보기(프로필 로드·펭귄 고르기·궁합 ✨), 등록(자리수 검증), 콜백(만료 안내)까지 26개 항목. **읽기만 하므로 DB 에 아무것도 쓰지 않습니다.** Chrome 경로가 다르면 `CHROME_PATH` 로 알려주세요
  - "프로필 정상 로드 (경고 배너 없음)" 항목이 RLS 정책 사고(로그인하면 펭귄이 전부 안 보이는 문제)를 잡습니다
- **`npm run check-db`** — 코드가 쓰는 RPC 13개가 실제로 있는지(404 면 마이그레이션 미실행), `password`·`pending_email` 이 anon 에 안 읽히는지, `can_manage`·`password_matches` 직접 호출이 막혔는지, `00`+4자리 승격·중복 이메일 차단이 실제로 동작하는지 31개 항목
  - 쓰기 검증은 일회용 프로필로 하고 **끝나면 지웁니다**. 기본 실행은 흔적을 남기지 않습니다
  - ⚠️ **5회 잠금 테스트는 기본에서 빠져 있습니다** — `npm run check-db -- --lock`. 잠긴 프로필은 10분간 삭제가 거부되고(그게 그 기능입니다), **비활성 프로필은 둘러보기의 왼쪽 아래 이글루 안에 "쉬는 중"으로 남습니다**(삭제되지 않습니다). 배포 전마다 돌리면 친구들 화면에 10분씩 검증용 펭귄이 뜹니다. 비밀번호·잠금 SQL 을 고쳤을 때만 돌리고, 그때는 10분을 기다리거나 `/admin` 에서 지워주세요
  - 삭제 시도도 비밀번호 시도로 집계됩니다. 그래서 지우기 전에 잠금을 먼저 확인하고 잠겨 있으면 시도하지 않습니다 — 재시도를 반복하면 5회를 넘겨 **스스로 잠금을 갱신해 영구히 못 지우는 상태**가 됩니다
- 둘 다 실패가 있으면 **종료 코드 1** 이라 `&&` 로 이어 쓰거나 CI 에 그대로 넣을 수 있습니다
- 계정 로그인 자체(이메일+비밀번호, 메일 링크 왕복)는 실제 자격증명과 메일함이 필요해 자동 확인 대상이 아닙니다 — 손으로 확인해 주세요

## 개발 환경

- Next.js 15 (App Router) + React 19 + TypeScript
- Tailwind CSS
- Supabase (PostgreSQL BaaS) — `@supabase/supabase-js`
- `output: 'export'` 정적 빌드로 GitHub Pages 배포

## 주요 기능

- **홈** (`/`) — 서비스 소개와 등록 / 둘러보기 진입점 (빙산 모양 버튼). 아래쪽에 로그인 입구가 있고, 로그인한 상태면 "내 펭귄 보기"와 로그아웃이 대신 보입니다
- **프로필 등록** (`/register`) — 맨 위에서 **내 펭귄**을 직접 꾸미고(프로필 사진 대체), 이름·출생연도·성별·키·직업·주선자(드롭다운 선택)·관계·자기소개를 입력해 Supabase에 저장. 이상형 **외모**는 칩을 눌러 여러 개 고를 수 있고(다시 누르면 빠짐, '직접 입력'도 함께 가능), DB에는 기존 글자 칸에 `강아지상, 곰상`처럼 쉼표로 이어 저장합니다. 예전에 하나만 저장한 값도 그대로 읽힙니다(`src/lib/appearance.ts`)
- **프로필 둘러보기** (`/browse`) — 네모 카드 목록 대신 **내 펭귄들이 화면을 돌아다니는 화면**입니다. 펭귄 머리 위에는 닉네임만 작게 표시되고, 펭귄을 터치하면 말풍선으로 프로필 요약(년생·키·직업·MBTI, 한마디, 주선자)이 뜹니다. 말풍선 아래 "상세보기" 버튼으로 상세 페이지에 갑니다. 전체 / 남성 / 여성 필터 제공. 비활성(쉬는 중) 프로필은 바깥 공간을 차지하지 않고 왼쪽 아래의 도트 이글루에 모입니다. 이글루를 누르면 내부 배경으로 전환되어 쉬는 펭귄만 💤과 함께 확인할 수 있고, 인원 수에서는 빠집니다. DB 미연결 시 샘플 프로필 표시
- **프로필 상세** (`/profile?id=...`) — 말풍선의 "상세보기"를 누르면 펭귄, 출생연도(나이), 키, 직업, 주선자·관계, 자기소개 전문, 등록일까지 모든 정보를 보여줍니다. 정적 배포 환경이라 동적 라우트 대신 쿼리 파라미터를 사용합니다
- **프로필 수정/삭제/비활성화** — 등록 시 숫자 4자리 비밀번호를 설정하고, 상세 페이지의 수정하기/비활성화/삭제하기 버튼에서 비밀번호 확인 후 실행합니다. 비밀번호 검증은 Supabase RPC 함수(서버)에서 수행하며, 비활성화된 프로필은 둘러보기의 이글루 안에서 흑백으로 표시됩니다. 삭제는 확인 경고를 한 번 더 거칩니다
- **비밀번호 하나로 통합** — 계정 로그인과 프로필 관리에 **같은 숫자 6자리**를 씁니다. Supabase Auth의 기본 최소 길이가 6자라 설정 변경 없이 그대로 맞습니다. 4자리(10,000가지)를 계정 비밀번호로 쓰지 않는 이유는, 계정 비밀번호가 뚫리면 세션이 생겨 아래 5회 잠금을 우회하기 때문입니다 (6자리는 1,000,000가지 → `/token` 기본 제한 150회/5분/IP 기준 단일 IP로 약 23일)
  - 기존 4자리 등록자는 **앞에 `00`을 붙여** 넣습니다 (`1234` → `001234`). 비밀번호가 bcrypt 해시로 저장되어 있어 DB에서 값을 고쳐 붙일 수는 없으므로, `can_manage()`가 **검증할 때** `00` + 4자리를 뒤 4자리로도 비교하고 맞으면 그 자리에서 6자리 해시로 **자동 승격**합니다. 승격 후에는 예전 4자리만으로는 통과하지 않습니다 — `docs/supabase-migration-six-digit-password.sql`
  - 계정 비밀번호와 프로필 비밀번호는 저장소가 다릅니다(`auth.users` / `profiles.password`). 같은 값으로 맞추는 지점은 세 곳입니다 — 신규 등록은 `signUp({ email, password })`로 한 번에, 기존 펭귄 연결은 연결 시 입력한 6자리를 `updateUser({ password })`로 계정에도 설정하고, 그 뒤에는 내 프로필의 계정 박스 **「비밀번호 설정」** 에서 양쪽을 한 번에 바꿉니다. 프로필 쪽 변경은 `set_profile_password()` RPC가 **로그인한 본인만** 허용해, 로그인 없이 한쪽만 바뀌어 어긋나는 일을 DB에서 막습니다
- **이메일 로그인** (`/login`) — **이메일 + 6자리 비밀번호**로 로그인하고, 비밀번호를 아직 안 정했거나 잊었으면 **매직링크**로 들어옵니다 (별도 재설정 플로우가 필요 없습니다). 이메일을 넣으면 로그인 링크가 가고, 링크를 누르면 `/auth/callback`에서 세션이 만들어집니다. 계정은 처음 로그인할 때 자동으로 생깁니다. 로그인 후에는 둘러보기·프로필 상세 헤더의 **「🐧 내 펭귄」** 메뉴에서 **프로필**(내 펭귄으로 이동)·**로그아웃**·**버그 신고**를 고를 수 있고(펭귄을 아직 연결하지 않았으면 프로필 항목은 빠집니다), 연결된 로그인 주소와 **로그아웃**은 내 프로필의 계정 박스에서 확인·실행합니다
- **계정과 비밀번호 병행** — 프로필은 **로그인한 본인**이거나 **등록할 때 정한 4자리 비밀번호**가 맞으면 관리할 수 있습니다. 둘 중 하나만 맞으면 통과하므로, 메일을 못 받는 상황(폰에 로그인 안 됨, 주소 분실)에서도 들어갈 길이 남습니다. DB의 `can_manage()` 함수 한 곳에서 판단하고, 모든 수정 계열 RPC가 이 함수를 씁니다. 로그인한 본인에게는 수정·삭제·상태 변경·관심 보내기에서 비밀번호를 묻지 않습니다
- **비밀번호 전수 시도 차단** — 4자리는 10,000 가지뿐이고 anon 키는 정적 번들에 포함되어 공개되므로, 제한이 없으면 몇 분 만에 전수 시도가 끝납니다. `can_manage()`가 실패를 세고 **5회 틀리면 그 프로필을 10분간 잠급니다**(`password_attempts` 테이블). 맞는 비밀번호를 넣으면 기록이 지워지고, 로그인한 본인은 비밀번호를 보지 않으므로 잠겨도 들어갈 수 있습니다. 잠긴 동안에는 맞는 비밀번호여도 거부합니다 — 5회씩 10분을 기다리면 전수 시도에 약 14일이 걸립니다. 화면에는 "비밀번호를 5번 틀렸어요. N분 후에 다시 시도해 주세요"로 남은 시간을 알려줍니다(`password_lock_seconds()`)
- **등록 시 이메일 받기** — 신규 등록은 6자리 비밀번호와 이메일을 함께 받습니다. 저장 직후 `signUp()`으로 계정을 만들며 확인 메일이 발송되고(`/register/sent`), 링크를 누르면 `pending_email`이 일치하는 프로필이 계정에 자동 연결됩니다(`claim_pending_profile()`). 링크를 누르지 않아도 같은 비밀번호로 프로필을 관리할 수 있습니다
- **기존 펭귄을 계정에 연결하기** — 이메일 없이 등록했던 프로필은 로그인한 뒤 자기 프로필에서 "이 펭귄이 나예요 · 내 계정에 연결하기"를 눌러 6자리 비밀번호(예전 4자리면 `00` + 4자리)로 한 번만 본인 확인하면 연결됩니다(`claim_profile()`). 이때 입력한 값이 계정 비밀번호로도 설정되어 다음부터는 이메일 + 같은 비밀번호로 로그인됩니다. 한 계정에 한 마리만 연결할 수 있습니다. 버튼은 로그인했고 아직 아무 펭귄도 연결하지 않은 계정에만 보이며, 아직 연결 안 한 사람에게는 둘러보기 화면이 안내를 띄웁니다. 친구들 이메일을 미리 알고 있다면 `docs/supabase-migration-existing-emails.sql`로 `pending_email`을 채워두면 이 과정 없이 로그인만으로 연결됩니다
- **주선자 관리** — 주선자는 `matchmakers` 테이블로 관리(주선자 1 : 프로필 N). 앱에서는 조회만 가능하며, 주선자 추가는 Supabase 대시보드 > Table Editor에서 합니다
- **조약돌 보내기** — 관심 보내기는 펭귄이 마음에 드는 상대에게 조약돌을 건네는 컨셉입니다 🪨. 한 사람당 **조약돌 3개**(DB `pebble_limit()` 한 곳에서 정함)를 가지고, 보낼 때마다 1개씩 씁니다. 말풍선·상세 페이지의 「조약돌 보내기 🪨」를 누르면 아래에서 창이 올라와 남은 개수를 보여주고 **한마디**를 적게 합니다(최대 200자, 비우면 placeholder인 "만나보고 싶어요"로 보내짐). 비밀번호를 아직 확인하지 않았으면 같은 창에서 함께 받습니다. 서로 조약돌을 주고받으면 지금처럼 매칭이 성사됩니다. 남은 개수 확인·차감은 `send_like()` RPC가 보내는 사람 행을 잠그고 처리해 동시에 눌러도 3개를 넘지 않습니다. 조약돌 도입 전에 보낸 관심은 개수에서 빼지 않습니다(`likes.uses_pebble = false`) — `docs/supabase-migration-pebbles.sql`
- **관심 목록** (`/pebbles`) — 헤더 「🐧 내 펭귄」 메뉴의 **🪨 관심 목록**에서 들어갑니다. 남은 조약돌, **나에게 온 조약돌**(보낸 펭귄과 한마디), **내가 보낸 조약돌**을 보여주고, 매칭된 상대에는 "매칭 성사 🎉"가 붙습니다. 카드를 누르면 그 펭귄의 상세 페이지로 가서 조약돌을 돌려줄 수 있습니다. 내가 보낸 조약돌은 **「조약돌 거두기」** 로 취소할 수 있고 조약돌 1개가 돌아옵니다. 돌아와도 최대 3개까지만 가지며(`pebbles_left()`가 상한으로 묶음), 조약돌 도입 전에 보낸 관심은 거둬도 돌아오는 조약돌이 없습니다. 이미 매칭된 상대에게 보낸 조약돌은 거둘 수 없고, 받은 사람에게는 따로 알리지 않습니다(`cancel_like()` RPC — `docs/supabase-migration-pebble-cancel.sql`).
- **비밀번호 초기화** (`/admin` "사용자 목록" 탭) — 비밀번호를 잊은 친구의 카드에서 **비번 초기화**를 누르면 DB가 임시 비밀번호(숫자 6자리, 암호학적 난수)를 만들어 프로필 비밀번호와 로그인 비밀번호(계정이 연결된 경우 `auth.users`)를 같은 값으로 바꾸고 5회 잠금도 풉니다. 임시 비밀번호는 관리자 화면에 한 번만 보이며(복사 버튼), 관리자가 전해주면 본인이 로그인 후 내 프로필의 「비밀번호 설정」에서 바꿉니다 — `docs/supabase-migration-admin-reset-password.sql`
- **조약돌 충전** (`/admin` "사용자 목록" 탭) — 펭귄마다 남은 조약돌이 도트로 보이고, **+1** 또는 **채우기**(최대치까지)로 충전합니다. 충전해도 최대 3개를 넘지 않습니다. 남은 조약돌은 `pebble_wallets` 테이블에 펭귄별로 저장되며(보내기 −1, 거두기 +1, 충전 +N, 항상 0~최대치), anon은 직접 읽거나 쓸 수 없고 RPC로만 바뀝니다. 지갑이 없는 새 펭귄은 3개로 시작합니다 — `docs/supabase-migration-pebble-wallet.sql` 계정에 연결된 내 펭귄 기준이라 로그인이 필요합니다(`fetch_pebble_box()` RPC)
- **조약돌 현황 관리** (`/admin` "조약돌 현황" 탭) — 취소되지 않은 실제 조약돌 발송 기록을 최신순으로 보여줍니다. 보낸 펭귄·받은 펭귄·함께 보낸 한마디·시각을 확인할 수 있고, 관리자 비밀번호를 검증하는 전용 RPC로만 읽습니다. 조약돌 충전은 잔액만 바꾸므로 목록에 추가되지 않고, 조약돌을 거두거나 매칭 취소로 기록이 삭제되면 현황에서도 빠집니다 — `docs/supabase-migration-admin-pebble-history.sql`
- **조약돌 메일 알림** — 조약돌을 받으면 받은 사람에게 메일이 갑니다(보낸 펭귄·한마디·관심 목록 링크, 매칭이면 매칭 안내). `likes` 트리거가 `pg_net`으로 Edge Function `supabase/functions/notify-pebble`을 부르고, 함수가 **Gmail SMTP(465)** 로 보냅니다 — DB에서는 SMTP로 직접 보낼 수 없고, Resend는 도메인 인증 없이는 친구들에게 보낼 수 없어서 이렇게 나눴습니다. 받는 주소는 계정 이메일, 없으면 등록 때 적은 이메일입니다. Gmail 계정·앱 비밀번호는 Edge Function secrets에, 함수 주소와 공유 비밀값은 Vault(`pebble_mail_url`, `pebble_mail_secret`)에 둡니다. 메일이 실패해도 조약돌 보내기는 성공합니다
- **매칭 현황 관리** (`/admin` "매칭 현황" 탭) — 서로 관심을 보내 성사된 매칭을 관리자 화면에서 확인합니다. 양쪽 펭귄과 각자의 주선자 이름이 함께 보이고, 관리자가 오프라인(카톡 등)으로 연락처를 전달한 뒤 "연결 완료로 표시"를 누르면 상태가 바뀝니다. 앱이 직접 연락처를 주고받지는 않습니다. 아직 주선자 개별 로그인이 없어 기존 관리자 비밀번호로 대신 확인합니다 잘못 이어졌거나 한쪽이 원하지 않으면 「매칭 취소」로 되돌립니다. 매칭과 두 사람이 주고받은 조약돌 기록이 함께 지워져 저절로 다시 매칭되지 않고, 조약돌로 보낸 쪽은 1개씩 돌려받습니다(최대 3개). 당사자에게 메일은 가지 않습니다(`admin_cancel_match()` — `docs/supabase-migration-admin-cancel-match.sql`)
- **버그 신고** — 헤더 「🐧 내 펭귄」 메뉴의 **🐞 버그 신고**를 누르면 아래에서 신고 창이 올라옵니다(`openBugReport()`, `src/components/common/BugReportDialog.tsx`). 예상 못 한 에러 토스트에는 **「신고하기」** 버튼이 붙어(`toast(message, 'error', { report: true })`, 6초 노출) 로그인하지 않은 사람도 바로 신고할 수 있고, 이때 뜬 에러 문구가 함께 전달됩니다. 비밀번호 틀림 같은 안내성 에러에는 버튼을 붙이지 않습니다. 신고에는 현재 화면 주소·기기 정보(user agent)가 자동으로 붙고, 로그인한 본인 펭귄이 있으면 DB가 확인한 뒤 함께 기록합니다. 관리자는 `/admin` **「버그 신고」** 탭에서 목록을 보고 "처리 완료로 표시"를 누릅니다. 테이블은 anon이 직접 읽고 쓸 수 없고 RPC로만 다룹니다 — `docs/supabase-migration-bug-reports.sql`
  - **이메일 알림** — 신고가 저장되면 DB 트리거가 `pg_net`으로 Resend API를 불러 관리자에게 메일을 보냅니다(내용·신고자·화면·에러·기기·시각 포함). 정적 배포라 `.env.local`(`NEXT_PUBLIC_*`) 값은 번들에 그대로 공개되므로, API 키와 받는 주소는 env가 아니라 **Supabase Vault**(`resend_api_key`, `bug_report_email_to`)에 둡니다. 발송이 실패하거나 Vault 값이 없어도 신고 저장은 성공합니다 — `docs/supabase-migration-bug-report-email.sql`
- **펭귄 아바타 꾸미기** (`/avatar`) — 32×32 도트(픽셀 아트) 펭귄을 몸 색 8 / 모자 3 / 안경 3 / 목 3 / 소품 7 레이어로 겹쳐 꾸밉니다. 썸네일은 이름 없이 펭귄 모습만 보여주고, '없음'은 ✕ 표식으로 구분합니다. 옵션을 고르면 미리보기에 바로 반영되고, "랜덤" 버튼으로 무작위 조합을 만들 수 있습니다. 고른 조합은 `localStorage('penguin-look')`에 저장되어 새로고침해도 유지됩니다. 같은 커스터마이저를 등록 화면에서도 그대로 써서 프로필용 펭귄을 고릅니다. 홈 화면에 링크는 없고 주소로 직접 들어갑니다
- **펭귄이 프로필 사진을 대체** — 프로필 사진(동물 이미지) 대신 각자의 펭귄이 목록·상세·말풍선에 쓰입니다. 아직 펭귄을 고르지 않은 기존 프로필은 **프로필 id로 항상 같은 펭귄이 자동 배정**됩니다(`src/lib/profileLook.ts`)

### 펭귄 아바타 에셋

- 에셋 경로/네이밍: `public/avatar/{카테고리}-{이름}.svg` (예: `hat-beanie.svg`)
- 모두 같은 32×32 그리드 위에 그린 투명 배경 SVG로, 1픽셀 = `<rect>` 1개 + `shape-rendering="crispEdges"` 입니다
- 겹치는 순서(아래→위): `body` → `neck` → `glasses` → `hat` → `item`
- 소품 좌표는 몸 기준으로 정렬되어 있습니다 — 눈 `x12,13`·`x18,19` (`y9~10`), 부리 `x14~17` (`y11~12`), 목 `y14`, 바닥 `y30`. 새 에셋을 추가할 때 이 기준을 맞추면 겹쳐도 어긋나지 않습니다
- 옵션 목록은 `src/config/penguinLook.ts`의 `CATEGORIES`에 등록합니다 (`label`은 화면에 안 보이고 스크린 리더용으로만 씁니다)
- 표시 전용 컴포넌트 `<PenguinAvatar look={look} size={240} />`는 다른 화면에서도 재사용할 수 있습니다

## Supabase 설정

1. [supabase.com](https://supabase.com)에서 무료 프로젝트를 생성합니다.
2. 대시보드 > **SQL Editor**에서 `docs/supabase-schema.sql` 내용을 실행해 `matchmakers`, `profiles` 테이블을 만듭니다.
   - 이미 이전 버전 스키마로 운영 중이라면, 테이블을 다시 만드는 대신 `docs/supabase-migration-penguin-look.sql`을 한 번 실행해 `penguin_look` 컬럼을 추가하세요.
3. 이메일 로그인을 쓰려면 다음을 순서대로 합니다.
   1. **Authentication > URL Configuration > Redirect URLs**에 콜백 주소를 추가합니다 — `https://<사용자>.github.io/penguin-date/auth/callback`, `http://localhost:3000/auth/callback`
   2. **Authentication > Emails > SMTP Settings**에 커스텀 SMTP를 연결합니다 (필수). Supabase 내장 메일은 **시간당 2통**이고 **조직 팀 멤버로 등록된 주소로만** 발송되므로, 친구들에게는 아예 메일이 가지 않습니다. 도메인이 없으면 Gmail 앱 비밀번호(`smtp.gmail.com`, 465 또는 587)가 가장 간단합니다 — Sender email은 앱 비밀번호를 만든 Gmail 주소와 같아야 합니다(Gmail이 다른 주소로의 위장 발송을 막습니다)
   3. **Authentication > Rate Limits**에서 시간당 발송 한도(커스텀 SMTP 기본 30통)와 발송 간격(기본 60초)을 올립니다. 그대로 두면 등록 테스트를 몇 번 못 하고 막힙니다
   4. **SQL Editor**에서 `docs/supabase-migration-auth.sql`을 실행합니다 (`user_id`·`pending_email` 컬럼, `can_manage()`, `claim_*` RPC 추가)
   5. **SQL Editor**에서 `docs/supabase-migration-fix-rls-authenticated.sql`을 실행합니다. RLS 정책이 `anon` 역할에만 걸려 있으면 로그인한 사람에게는 모든 조회가 **빈 결과**로 돌아와 화면이 텅 빕니다 (권한 오류가 아니라 빈 배열이라 앱이 알아차리지 못합니다). 새 정책에 `authenticated`를 추가합니다
   6. **SQL Editor**에서 `docs/supabase-migration-password-and-account.sql`을 실행합니다. 계정과 4자리 비밀번호를 **둘 다** 쓸 수 있게 `can_manage()`를 배타(CASE)에서 병행(OR)으로 바꿉니다
   7. **SQL Editor**에서 `docs/supabase-migration-password-attempts.sql`을 실행합니다 (`password_attempts` 테이블, 5회 실패 시 10분 잠금, `password_lock_seconds()` RPC). ⚠️ 6번보다 **뒤에** 실행해야 합니다 — 이 파일이 `can_manage()`를 다시 정의합니다
   8. **SQL Editor**에서 `docs/supabase-migration-six-digit-password.sql`을 실행합니다 (비밀번호 6자리 통합 + 기존 4자리 `00` 호환/자동 승격). ⚠️ 7번보다 **뒤에** 와야 합니다 (`can_manage()`를 다시 정의하므로). 7번을 이미 실행했다면 다시 돌릴 필요는 없고 이 파일만 실행하면 됩니다
   9. **SQL Editor**에서 `docs/supabase-migration-set-password.sql`을 실행합니다 (`set_profile_password()` RPC — 로그인한 본인이 비밀번호를 정하거나 바꿀 때 씁니다)
   10. **SQL Editor**에서 `docs/supabase-migration-bug-reports.sql`을 실행합니다 (`bug_reports` 테이블, `submit_bug_report()`·관리자용 조회/처리 RPC). 관리자 마이그레이션(`assert_admin`)이 먼저 있어야 합니다
   11. (선택) 버그 신고 메일 알림을 받으려면 resend.com에서 API 키를 발급받고, `docs/supabase-migration-bug-report-email.sql` 맨 위 안내대로 Vault에 `resend_api_key`·`bug_report_email_to`를 넣은 뒤 파일을 실행합니다. 도메인 인증 없이 쓰면 Resend에 가입한 이메일 주소로만 보낼 수 있습니다
   12. **SQL Editor**에서 `docs/supabase-migration-pebbles.sql`을 실행합니다 (조약돌 3개·한마디·관심 목록 RPC·메일 트리거)
   13. **SQL Editor**에서 `docs/supabase-migration-pebble-cancel.sql`을 실행합니다 (보낸 조약돌 거두기, 최대 3개 상한)
   14. **SQL Editor**에서 `docs/supabase-migration-pebble-wallet.sql`을 실행합니다 (펭귄별 조약돌 지갑, 관리자 충전)
   15. **SQL Editor**에서 `docs/supabase-migration-admin-cancel-match.sql`을 실행합니다 (관리자 매칭 취소)
   16. **SQL Editor**에서 `docs/supabase-migration-admin-reset-password.sql`을 실행합니다 (관리자 비밀번호 초기화)
   17. **SQL Editor**에서 `docs/supabase-migration-admin-pebble-history.sql`을 실행합니다 (관리자 조약돌 현황 탭)
   18. (선택) 조약돌 메일 알림을 켜려면 Edge Function을 배포합니다. [Supabase CLI](https://supabase.com/docs/guides/cli)가 필요합니다
       ```bash
       supabase login
       supabase link --project-ref <프로젝트ID>
       supabase secrets set GMAIL_USER=<보내는 Gmail> GMAIL_APP_PASSWORD=<앱 비밀번호 16자리> WEBHOOK_SECRET=<아무 긴 문자열>
       supabase functions deploy notify-pebble --no-verify-jwt
       ```
       그다음 SQL Editor에서 Vault에 함수 주소와 같은 비밀값을 넣습니다 (`docs/supabase-migration-pebbles.sql` 4번 안내). Supabase Edge Functions는 587 포트가 막혀 있어 465(SSL)로 보냅니다
   19. (선택) 기존 등록자의 이메일을 알고 있으면 `docs/supabase-migration-existing-emails.sql`에 주소를 채워 실행합니다
4. 대시보드 > **Table Editor**에서 `matchmakers` 테이블에 주선자 이름을 추가합니다.
5. 대시보드 > **Settings > API**에서 Project URL과 anon key를 확인합니다.
6. `.env.local.example`을 `.env.local`로 복사하고 값을 채웁니다:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

> 정적 빌드 시 env 값이 번들에 포함되므로, 배포(`npm run deploy`) 전에 `.env.local`이 설정되어 있어야 배포본에서도 DB가 동작합니다. env가 없으면 샘플 데이터 모드로 동작합니다.

> ⚠️ 코드가 기대하는 컬럼이 DB에 없으면 모든 프로필 조회가 실패하고 샘플 프로필로 떨어집니다. `docs/` 아래 마이그레이션을 실행하기 전에는 배포하지 마세요.

## 폴더 구조

```
src/
  app/          # 페이지 라우팅 (App Router)
  components/   # 공통 UI 컴포넌트
  config/       # 펭귄 아바타 옵션 등 설정
  data/         # 샘플 데이터
  lib/          # Supabase 클라이언트, 경로 헬퍼
  types/        # 공용 타입
docs/           # 기획 문서, DB 스키마
design/         # 디자인 참고 자료
```
