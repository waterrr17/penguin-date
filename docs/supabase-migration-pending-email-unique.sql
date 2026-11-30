-- 펭귄팅 마이그레이션 — 같은 이메일로 펭귄이 두 마리 등록되는 것 막기
--
-- ⚠️ 이 파일만 실행하면 됩니다. 앞서 실행한 파일은 다시 돌리지 않아도 됩니다.
--
-- 왜 필요한가:
--   계정(auth.users)과 펭귄(profiles.user_id unique)의 1:1 은 이미 보장됩니다.
--   그런데 pending_email(등록 시 받아둔 이메일, 연결되면 null 이 됨)에는
--   제약이 없어서, 같은 주소로 두 번 등록하면 프로필이 두 개 생겼습니다.
--   그 중 하나는 claim_pending_profile() 이 가장 최근 것만 연결하므로
--   **계정으로는 영원히 관리할 수 없는 고아 프로필**로 남습니다.
--
-- 화면에서도 등록 순서를 "계정 먼저 → 프로필 나중"으로 바꿔 막았지만,
-- 확인 메일을 안 누른 계정으로 다시 등록하는 경우나 REST 직접 호출은
-- 화면 로직으로 막을 수 없어 DB 에서 못 박습니다.

begin;

-- 혹시 이미 중복이 있으면 인덱스 생성이 실패합니다. 먼저 확인하세요:
--   select lower(pending_email), count(*) from profiles
--   where pending_email is not null group by 1 having count(*) > 1;
-- 중복이 있으면 남길 하나를 고르고 나머지는 pending_email 을 null 로 바꾸거나
-- 프로필을 지운 뒤 다시 실행하세요.

-- 아직 연결되지 않은(user_id is null) 프로필끼리만 이메일 중복을 막습니다.
-- 연결이 끝나면 pending_email 이 null 이 되어 이 인덱스에서 빠집니다
create unique index if not exists profiles_pending_email_uniq
  on public.profiles (lower(pending_email))
  where pending_email is not null and user_id is null;

commit;

-- 확인
select indexname, indexdef from pg_indexes
where tablename = 'profiles' and indexname like 'profiles_pending_email%';
