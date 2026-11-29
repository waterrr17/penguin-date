-- 펭귄팅 마이그레이션 — 로그인한 본인이 비밀번호를 바꾸는 RPC
--
-- ⚠️ 이 파일만 실행하면 됩니다. 앞서 실행한 파일은 다시 돌리지 않아도 됩니다.
--    (can_manage() 를 건드리지 않으므로 5회 잠금과 6자리 통합은 그대로입니다)
--
-- 왜 필요한가:
--   신규 등록은 signUp() 으로, 기존 펭귄 연결은 연결할 때 입력한 값으로
--   계정 비밀번호가 함께 정해집니다. 그런데 **이미 연결을 마친 사람**은
--   그 단계를 지나버려서 계정 비밀번호를 정할 방법이 없었습니다.
--   (메일 링크로만 로그인 가능한 상태로 남습니다)
--
-- 왜 로그인 상태만 허용하나:
--   비밀번호는 두 곳에 저장됩니다 — auth.users(계정)와 profiles.password(프로필).
--   계정 쪽은 세션이 있어야 updateUser() 로 바꿀 수 있으므로,
--   로그인 없이 프로필 쪽만 바꾸면 두 값이 어긋납니다.
--   그래서 "로그인한 본인" 조건을 DB 에서 못 박습니다.

begin;

-- 프로필 비밀번호 변경. 평문을 넣으면 profiles_hash_password 트리거가 해시합니다.
-- 계정(auth.users) 쪽은 화면에서 updateUser({ password }) 로 같은 값으로 맞춥니다
create or replace function public.set_profile_password(p_id uuid, p_new text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  changed boolean;
begin
  if p_new !~ '^\d{6}$' then
    raise exception '비밀번호는 숫자 6자리예요' using errcode = '22000';
  end if;

  -- 로그인한 본인(= 이 프로필에 연결된 계정)만 바꿀 수 있습니다
  if auth.uid() is null
     or not exists (
       select 1 from profiles where id = p_id and user_id = auth.uid()
     )
  then
    raise exception '로그인한 본인만 비밀번호를 바꿀 수 있어요' using errcode = '28000';
  end if;

  update profiles set password = p_new where id = p_id;
  -- ⚠️ found 는 "가장 최근 SQL 문"의 결과입니다. 아래 delete 를 거치면
  --    값이 그 delete 기준으로 덮어써지므로, update 직후에 받아둡니다
  --    (실패 기록이 없으면 delete 가 0건이라 found 가 false 가 됩니다)
  changed := found;

  -- 비밀번호를 새로 정했으니 쌓인 실패 기록도 비웁니다
  delete from password_attempts where profile_id = p_id;

  return changed;
end $$;

grant execute on function public.set_profile_password(uuid, text) to authenticated;

commit;
