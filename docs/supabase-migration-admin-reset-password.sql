-- 펭귄팅 마이그레이션 — 관리자 비밀번호 초기화
--
-- 비밀번호를 잊은 친구를 위해 /admin "사용자 목록"에서 임시 비밀번호(숫자 6자리)를 만들어 줍니다.
--   - 프로필 비밀번호(profiles.password)와, 계정이 연결돼 있으면 로그인 비밀번호(auth.users)를
--     같은 임시 값으로 함께 바꿉니다 (둘을 같은 값으로 맞추는 기존 규칙 그대로)
--   - 5회 실패 잠금도 풉니다
--   - 임시 비밀번호는 DB 가 무작위로 만들고, 관리자 화면에 한 번만 보여줍니다
--     → 관리자가 카톡 등으로 전해주고, 본인은 로그인 후 내 프로필 > 「비밀번호 설정」에서 바꿉니다
--
-- ⚠️ docs/supabase-migration-admin.sql, docs/supabase-migration-auth.sql,
--    docs/supabase-migration-password-attempts.sql 을 먼저 실행해 두어야 합니다.
-- Supabase 대시보드 > SQL Editor 에서 한 번에 실행하세요.

begin;

-- 반환값: 새 임시 비밀번호 (숫자 6자리)
create or replace function public.admin_reset_password(p_password text, p_profile_id uuid)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  account_id uuid;
  b bytea;
  temp_pw text;
begin
  perform public.assert_admin(p_password);

  select user_id into account_id from profiles where id = p_profile_id for update;
  if not found then
    raise exception '프로필을 찾을 수 없어요' using errcode = '22000';
  end if;

  -- 암호학적 난수로 6자리를 만듭니다 (24비트 % 1,000,000)
  b := gen_random_bytes(3);
  temp_pw := lpad(
    (((get_byte(b, 0) << 16) | (get_byte(b, 1) << 8) | get_byte(b, 2)) % 1000000)::text,
    6, '0'
  );

  -- 평문을 넣으면 profiles_hash_password 트리거가 bcrypt 로 해시합니다
  update profiles set password = temp_pw where id = p_profile_id;
  delete from password_attempts where profile_id = p_profile_id;

  -- 계정이 연결돼 있으면 로그인 비밀번호도 같은 값으로 (Supabase Auth 도 bcrypt 를 씁니다)
  if account_id is not null then
    update auth.users
    set encrypted_password = crypt(temp_pw, gen_salt('bf')), updated_at = now()
    where id = account_id;
  end if;

  return temp_pw;
end $$;

commit;
