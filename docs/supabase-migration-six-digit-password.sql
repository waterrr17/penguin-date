-- 펭귄팅 마이그레이션 — 비밀번호를 6자리로 통합 (기존 4자리는 '00' 붙여 호환)
--
-- ⚠️ 이 파일만 실행하면 됩니다. 앞서 실행한 파일을 다시 돌릴 필요는 없습니다.
--    단, password-attempts.sql 을 아직 안 돌렸다면 그것을 **먼저** 돌리세요
--    (password_attempts 테이블과 password_lock_seconds 가 거기서 만들어집니다).
--    이 파일은 can_manage() 하나만 다시 정의하며, 5회 잠금 로직은
--    아래에 그대로 포함돼 있어 사라지지 않습니다.
--
-- 왜 6자리인가:
--   계정 로그인 비밀번호와 프로필 관리 비밀번호를 하나로 합치기 위함입니다.
--   Supabase Auth 의 기본 최소 길이가 6자라 4자리는 계정 비밀번호로 쓸 수 없고,
--   계정 비밀번호는 뚫리면 세션이 생겨 프로필 5회 잠금을 우회하므로
--   4자리(10,000)로는 너무 약합니다. 6자리는 1,000,000 가지입니다.
--
-- ⚠️ 기존 4자리에 '00' 을 "붙여서 저장"하는 것은 불가능합니다.
--    비밀번호가 bcrypt 해시로 저장되어 있어 원문을 알 수 없고,
--    해시 앞에 문자를 붙이는 것은 아무 의미가 없습니다.
--    대신 **검증할 때** 처리합니다:
--      · '00' + 4자리로 들어오면, 뒤 4자리로도 기존 해시와 비교합니다
--      · 맞으면 그 자리에서 6자리 해시로 올려둡니다 (자동 승격)
--      · 승격된 뒤에는 예전 4자리만으로는 통과하지 않습니다
--    즉 비밀번호가 1234 였던 친구는 001234 를 넣으면 그대로 들어오고,
--    한 번 들어온 뒤에는 001234 가 진짜 비밀번호가 됩니다.

begin;

create or replace function public.can_manage(p_id uuid, p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  prof record;
  lock_at timestamptz;
  matched boolean := false;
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
    matched := true;

  -- 예전 4자리 해시 호환 — '00' + 4자리로 들어오면 뒤 4자리로도 비교합니다
  elsif p_password ~ '^00\d{4}$'
        and public.password_matches(prof.password, substring(p_password from 3))
  then
    -- 6자리로 자동 승격. 평문을 넣으면 profiles_hash_password 트리거가 해시합니다
    update profiles set password = p_password where id = p_id;
    matched := true;
  end if;

  if matched then
    delete from password_attempts where profile_id = p_id;
    return true;
  end if;

  -- 틀렸습니다 — 실패 횟수를 올리고 5회가 되면 10분 잠급니다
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

commit;

-- 확인: 아직 4자리 해시로 남아 있는(= 한 번도 로그인 안 한) 프로필 수는
-- 해시만 보고는 알 수 없습니다. 각자 001234 형태로 한 번 들어오면 자동 승격됩니다.
select name, user_id is not null as 계정연결, created_at::date as 등록일
from public.profiles
order by created_at;
