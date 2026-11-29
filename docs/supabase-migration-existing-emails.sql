-- 펭귄팅 마이그레이션 — 기존 등록자에게 이메일 붙여주기 (계정 도입 2단계)
--
-- ⚠️ docs/supabase-migration-auth.sql 을 **먼저** 실행한 뒤에 이 파일을 실행하세요.
--    (pending_email 컬럼이 그 파일에서 만들어집니다)
--
-- 왜 필요한가:
--   이메일 없이 등록한 기존 펭귄들은 4자리 비밀번호로 계속 쓸 수 있지만,
--   관심·매칭 알림을 보낼 주소가 없습니다.
--   여기서 pending_email 을 미리 채워두면, 친구는 /login 에서 자기 이메일로
--   링크를 받아 누르는 것만으로 끝입니다 — claim_pending_profile() 이 알아서
--   프로필을 계정에 연결합니다 (비밀번호를 다시 물어보지 않습니다).
--
-- 이메일을 모르는 친구는 이 파일에서 그냥 비워두세요.
--   그 친구는 /login 으로 로그인한 뒤 자기 프로필에서
--   "이 펭귄이 나예요 · 내 계정에 연결하기" → 비밀번호로 직접 연결합니다.
--   (둘러보기 화면이 그 안내를 띄워줍니다)
--
-- ⚠️ 비밀번호는 6자리로 통합됐습니다. 예전에 4자리로 등록한 친구는
--    앞에 00 을 붙여서 넣으면 됩니다 (1234 → 001234).
--    한 번 넣으면 그 값이 진짜 비밀번호로 자동 승격됩니다 —
--    docs/supabase-migration-six-digit-password.sql 참고
--
-- 아래는 2026-11-29 기준 등록된 펭귄 10마리입니다.
-- 아는 주소만 채우고, 모르는 줄은 `--` 로 주석 처리한 채 두세요.

begin;

-- 조용한 AI (여 · 2026-07-05 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = 'ac9cd984-aa53-4ec6-9e8a-d6bb1287cf6d';

-- 귀여운 사람 (남 · 2026-07-08 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = '5c0be46b-8e1a-4e25-bff2-c810d41e910a';

-- 야행성 영화광 (남 · 2026-07-22 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = '23ce1f72-f3c7-4c4e-95db-f307b483d056';

-- 미래에서 온 공룡 (남 · 2026-07-22 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = '9791ddea-4869-4fb1-a607-9649c8d1d210';

-- 행복한 고양이 (여 · 2026-07-23 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = '10085f3a-b5db-4fc7-990f-360aa4f974ab';

-- 야생의 킹 (여 · 2026-07-24 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = 'f7aaefd4-c7d0-44ab-926b-514705f37919';

-- 낭만적인 강아지 (여 · 2026-08-08 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = 'c8e4e29e-dc32-46b2-bbd0-feb3c201ab40';

-- 미래에서 온 여우 (여 · 2026-08-10 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = 'be9ac309-e586-480f-961c-f3b469abfe60';

-- 조용한 영혼 (남 · 2026-09-16 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = '40ecbbf5-b2f6-4ef4-aea2-279da5dd0af4';

-- 미래에서 온 닌자 (여 · 2026-11-15 등록)
update public.profiles set pending_email = '' -- ← 여기에 이메일
  where id = '5cc0f1f6-6485-446e-a492-02e110d599ec';

-- 빈 문자열로 남은 줄은 되돌립니다 (실수로 '' 가 들어가면 아무도 못 찾으니까요)
update public.profiles set pending_email = null where pending_email = '';

-- 확인: 이메일이 붙은 펭귄과 아직 안 붙은 펭귄
--   아직 안 붙은 쪽은 프로필 화면에서 직접 연결하면 됩니다
select name,
       case when pending_email is not null then '메일 대기' else '직접 연결 필요' end as 상태,
       case when user_id is not null then '계정 연결됨' else '비밀번호' end as 관리방식
from public.profiles
order by created_at;

commit;
