-- 펭귄팅 마이그레이션 — 4자리 비밀번호 전수 시도 막기 (5회 실패 시 10분 잠금)
--
-- ⚠️ docs/supabase-migration-password-and-account.sql 을 먼저 실행하세요.
--    이 파일이 can_manage() 를 다시 정의하므로, 순서가 바뀌면 병행 동작이 사라집니다.
--
-- 왜 필요한가:
--   4자리는 10,000 가지뿐이고 anon 키는 정적 번들에 포함되어 공개됩니다.
--   시도 제한이 없으면 몇 분 만에 전수 시도가 끝납니다.
--
-- 어떻게:
--   can_manage() 안에서 실패를 세고, 5회가 되면 그 프로필을 10분간 잠급니다.
--   · 로그인한 본인은 비밀번호를 보지 않으므로 잠금과 무관합니다 (잠겨도 들어갈 수 있습니다)
--   · 맞는 비밀번호를 넣으면 실패 기록이 지워집니다
--   · 잠긴 동안에는 맞는 비밀번호여도 거부합니다 (전수 시도를 늦추는 것이 목적)
--   10,000 가지를 5회씩 끊어 10분을 기다리면 약 14일이 걸립니다.

begin;

-- ──────────────────────────────────────────────────────────
-- 1) 실패 기록 테이블
-- ──────────────────────────────────────────────────────────
create table if not exists public.password_attempts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  fails integer not null default 0,
  locked_until timestamptz
);

-- 앱에서 직접 읽거나 쓸 일이 없습니다 (security definer 함수로만 접근).
-- 정책을 만들지 않으므로 anon/authenticated 는 아무 행도 보지 못합니다
alter table public.password_attempts enable row level security;

-- ──────────────────────────────────────────────────────────
-- 2) can_manage — 권한 확인 + 실패 횟수 관리
--    (stable sql → volatile plpgsql. 실패를 기록해야 하므로 쓰기가 필요합니다)
-- ──────────────────────────────────────────────────────────
create or replace function public.can_manage(p_id uuid, p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  prof record;
  lock_at timestamptz;
begin
  select id, user_id, password into prof from profiles where id = p_id;
  if prof.id is null then
    return false;
  end if;

  -- 로그인한 본인 — 비밀번호를 보지 않고 통과시키고 실패 기록도 지웁니다
  if prof.user_id is not null and prof.user_id = auth.uid() then
    delete from password_attempts where profile_id = p_id;
    return true;
  end if;

  -- 잠긴 동안에는 맞는 비밀번호여도 거부합니다
  select locked_until into lock_at from password_attempts where profile_id = p_id;
  if lock_at is not null and lock_at > now() then
    return false;
  end if;

  if public.password_matches(prof.password, p_password) then
    delete from password_attempts where profile_id = p_id;
    return true;
  end if;

  -- 틀렸습니다 — 실패 횟수를 올립니다.
  -- 잠금이 막 풀린 뒤의 첫 실패면 1 부터 다시 셉니다
  insert into password_attempts (profile_id, fails, locked_until)
  values (p_id, 1, null)
  on conflict (profile_id) do update
    set fails = case
                  when password_attempts.locked_until is not null
                       and password_attempts.locked_until <= now()
                  then 1
                  else password_attempts.fails + 1
                end,
        locked_until = null;

  update password_attempts
  set locked_until = now() + interval '10 minutes'
  where profile_id = p_id and fails >= 5;

  return false;
end $$;

revoke execute on function public.can_manage(uuid, text) from public, anon, authenticated;

-- ──────────────────────────────────────────────────────────
-- 3) 남은 잠금 시간 (초). 화면에서 "N분 후에 다시" 안내에 씁니다
-- ──────────────────────────────────────────────────────────
create or replace function public.password_lock_seconds(p_id uuid)
returns integer
language sql stable security definer set search_path = public, extensions as $$
  select coalesce((
    select ceil(extract(epoch from (locked_until - now())))::integer
    from password_attempts
    where profile_id = p_id
      and locked_until is not null
      and locked_until > now()
  ), 0);
$$;

grant execute on function public.password_lock_seconds(uuid) to anon, authenticated;

-- ──────────────────────────────────────────────────────────
-- 4) 수정 계열 RPC — can_manage 를 WHERE 절이 아니라 맨 앞에서 한 번만 부릅니다
--    (WHERE 절에 두면 행마다 불릴 수 있어 실패 횟수가 부풀 수 있습니다)
-- ──────────────────────────────────────────────────────────
create or replace function public.update_profile(
  p_id uuid,
  p_password text,
  p_name text,
  p_birth_year integer,
  p_gender text,
  p_height integer,
  p_job text,
  p_mbti text,
  p_residence text,
  p_hobbies text,
  p_drinking text,
  p_smoking text,
  p_religion text,
  p_ideal_birth_year_min integer,
  p_ideal_birth_year_max integer,
  p_ideal_height_min integer,
  p_ideal_height_max integer,
  p_ideal_appearance text,
  p_ideal_must_have text,
  p_matchmaker_id uuid,
  p_relationship text,
  p_bio text,
  p_penguin_look jsonb
) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.can_manage(p_id, p_password) then
    return false;
  end if;

  update profiles set
    name = p_name,
    birth_year = p_birth_year,
    gender = p_gender,
    height = p_height,
    job = p_job,
    mbti = p_mbti,
    residence = p_residence,
    hobbies = p_hobbies,
    drinking = p_drinking,
    smoking = p_smoking,
    religion = p_religion,
    ideal_birth_year_min = p_ideal_birth_year_min,
    ideal_birth_year_max = p_ideal_birth_year_max,
    ideal_height_min = p_ideal_height_min,
    ideal_height_max = p_ideal_height_max,
    ideal_appearance = p_ideal_appearance,
    ideal_must_have = p_ideal_must_have,
    matchmaker_id = p_matchmaker_id,
    relationship = p_relationship,
    bio = p_bio,
    penguin_look = p_penguin_look
  where id = p_id;
  return found;
end $$;

create or replace function public.delete_profile(p_id uuid, p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.can_manage(p_id, p_password) then
    return false;
  end if;
  delete from profiles where id = p_id;
  return found;
end $$;

create or replace function public.set_profile_active(p_id uuid, p_password text, p_active boolean)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.can_manage(p_id, p_password) then
    return false;
  end if;
  update profiles set is_active = p_active where id = p_id;
  return found;
end $$;

commit;

-- 확인: 잠금 상태 들여다보기 (평소에는 비어 있습니다)
select p.name, a.fails, a.locked_until
from public.password_attempts a
join public.profiles p on p.id = a.profile_id
order by a.locked_until desc nulls last;
