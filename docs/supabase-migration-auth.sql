-- 펭귄팅 마이그레이션 — 이메일 매직링크 로그인 (계정 도입 1단계)
--
-- 목표: 알림을 보낼 수 있는 "돌아올 길"을 만드는 것.
-- 지금은 프로필마다 4자리 비밀번호만 있어서 그 사람에게 연락할 방법이 없습니다.
--
-- 핵심 설계 — 비밀번호 방식과 계정 방식이 **동시에** 돌아갑니다:
--   user_id IS NULL     → 기존 4자리 비밀번호로 관리 (기존 9명)
--   user_id IS NOT NULL → 로그인한 본인만 관리 (신규 + 연결한 사람)
-- 아래 can_manage() 한 함수가 이 분기를 담당하고, 기존 RPC들은
-- 권한 확인 한 줄만 이 함수로 바꿉니다.
--
-- ⚠️ 실행 전에 Supabase Dashboard 에서 먼저 설정해야 하는 것:
--   1) Authentication > URL Configuration > Redirect URLs 에 추가
--      https://waterrr17.github.io/penguin-date/auth/callback
--      http://localhost:3000/auth/callback
--   2) Authentication > Emails > SMTP Settings 에 커스텀 SMTP 연결 (필수)
--      Supabase 내장 메일은 시간당 2통이고, 조직 팀 멤버로 등록된 주소로만 갑니다.
--      친구들 주소로는 아예 발송되지 않으므로 커스텀 SMTP 없이는 쓸 수 없습니다.
--      도메인이 없으면 Gmail 앱 비밀번호(smtp.gmail.com, 465)가 가장 간단합니다.
--      붙인 뒤 Authentication > Rate Limits 에서 시간당 한도(기본 30통)와
--      발송 간격(기본 60초)도 올려두세요. README "Supabase 설정" 참고
--
-- Supabase 대시보드 > SQL Editor 에서 한 번에 실행하세요.

begin;

-- ──────────────────────────────────────────────────────────
-- 1) 프로필 ↔ 계정 연결 컬럼
-- ──────────────────────────────────────────────────────────

-- user_id: 계정 소유자. unique 로 "1인 1프로필"을 DB 에서 보장합니다.
--          계정을 지워도 프로필은 남고 비밀번호 방식으로 되돌아갑니다.
alter table public.profiles
  add column if not exists user_id uuid unique references auth.users (id) on delete set null;

-- pending_email: 등록 시 입력한 이메일. 매직링크를 눌러 계정이 연결되는 순간
--                null 로 지워지는 임시 값입니다.
--                다른 기기에서 메일을 열어도 연결되도록 이메일로 찾습니다.
alter table public.profiles
  add column if not exists pending_email text;

-- 같은 이메일로 아직 연결 안 된 프로필을 빠르게 찾기 위한 인덱스
create index if not exists profiles_pending_email_idx
  on public.profiles (pending_email)
  where pending_email is not null;

-- 화면에서 "이 펭귄이 내 계정에 연결됐는지"를 알아야 하므로 user_id 는 조회 허용합니다.
-- ⚠️ pending_email 은 개인정보라 **절대 grant 하지 않습니다** (anon 이 못 읽습니다)
grant select (user_id) on public.profiles to anon, authenticated;

-- ──────────────────────────────────────────────────────────
-- 2) 권한 확인 한 곳으로 모으기
-- ──────────────────────────────────────────────────────────

-- 계정에 연결된 프로필이면 로그인한 본인만, 아니면 기존 비밀번호로 확인합니다.
-- ⚠️ 이 배타 동작은 뒤에 나온 docs/supabase-migration-password-and-account.sql 에서
--    "둘 다 허용"으로 바뀌었습니다. 그 파일을 함께 실행하세요.
create or replace function public.can_manage(p_id uuid, p_password text)
returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from profiles p
    where p.id = p_id
      and case
            when p.user_id is not null then p.user_id = auth.uid()
            else public.password_matches(p.password, p_password)
          end
  );
$$;

-- password_matches 와 같이, 바깥에서 직접 호출하지는 못하게 합니다
revoke execute on function public.can_manage(uuid, text) from public, anon, authenticated;

-- ──────────────────────────────────────────────────────────
-- 3) 기존 RPC 들의 권한 확인을 can_manage 로 교체
--    (본문 로직은 그대로, 권한 한 줄만 바뀝니다)
-- ──────────────────────────────────────────────────────────

create or replace function public.verify_profile_password(p_id uuid, p_password text)
returns boolean
language sql security definer set search_path = public, extensions as $$
  select public.can_manage(p_id, p_password);
$$;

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
  where id = p_id and public.can_manage(p_id, p_password);
  return found;
end $$;

create or replace function public.delete_profile(p_id uuid, p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from profiles where id = p_id and public.can_manage(p_id, p_password);
  return found;
end $$;

create or replace function public.set_profile_active(p_id uuid, p_password text, p_active boolean)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  update profiles set is_active = p_active
  where id = p_id and public.can_manage(p_id, p_password);
  return found;
end $$;

create or replace function public.send_like(
  p_from_id uuid, p_password text, p_to_id uuid
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  from_gender text;
  to_gender text;
  reverse_exists boolean;
  a uuid;
  b uuid;
begin
  if not public.can_manage(p_from_id, p_password) then
    return 'wrong-password';
  end if;

  if p_from_id = p_to_id then
    raise exception '본인에게는 관심을 보낼 수 없어요' using errcode = '22000';
  end if;

  select gender into from_gender from profiles where id = p_from_id;
  select gender into to_gender from profiles where id = p_to_id;
  if to_gender is null then
    raise exception '상대 프로필을 찾을 수 없어요' using errcode = '22000';
  end if;
  if from_gender = to_gender then
    raise exception '이성에게만 관심을 보낼 수 있어요' using errcode = '22000';
  end if;

  insert into likes (from_profile_id, to_profile_id)
  values (p_from_id, p_to_id)
  on conflict (from_profile_id, to_profile_id) do nothing;

  if not found then
    return 'already-liked';
  end if;

  select exists (
    select 1 from likes
    where from_profile_id = p_to_id and to_profile_id = p_from_id
  ) into reverse_exists;

  if reverse_exists then
    a := least(p_from_id, p_to_id);
    b := greatest(p_from_id, p_to_id);
    insert into matches (profile_a, profile_b)
    values (a, b)
    on conflict (profile_a, profile_b) do nothing;
    return 'matched';
  end if;

  return 'liked';
end $$;

create or replace function public.fetch_likes_sent(p_id uuid, p_password text)
returns setof uuid
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.can_manage(p_id, p_password) then
    raise exception '비밀번호가 일치하지 않아요' using errcode = '28000';
  end if;
  return query select to_profile_id from likes where from_profile_id = p_id;
end $$;

create or replace function public.fetch_likes_received(p_id uuid, p_password text)
returns setof uuid
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.can_manage(p_id, p_password) then
    raise exception '비밀번호가 일치하지 않아요' using errcode = '28000';
  end if;
  return query select from_profile_id from likes where to_profile_id = p_id;
end $$;

create or replace function public.fetch_my_matches(p_id uuid, p_password text)
returns setof uuid
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.can_manage(p_id, p_password) then
    raise exception '비밀번호가 일치하지 않아요' using errcode = '28000';
  end if;
  return query
    select case when profile_a = p_id then profile_b else profile_a end
    from matches
    where profile_a = p_id or profile_b = p_id;
end $$;

-- ──────────────────────────────────────────────────────────
-- 4) 계정 연결 (claim)
-- ──────────────────────────────────────────────────────────

-- 신규 등록용. 등록 때 넣어둔 pending_email 과 로그인한 계정의 이메일이
-- 같은 프로필을 찾아 연결합니다. 메일을 다른 기기에서 열어도 동작합니다.
-- 반환값: 연결(또는 이미 연결)된 프로필 id, 없으면 null
create or replace function public.claim_pending_profile()
returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  claimed uuid;
  caller_email text;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요' using errcode = '28000';
  end if;

  -- 이미 이 계정에 연결된 펭귄이 있으면 그걸 돌려줍니다 (재로그인)
  select id into claimed from profiles where user_id = auth.uid();
  if claimed is not null then
    return claimed;
  end if;

  caller_email := lower(nullif(auth.jwt() ->> 'email', ''));
  if caller_email is null then
    return null;
  end if;

  -- 같은 이메일로 여러 번 등록했다면 가장 최근 것만 연결합니다
  update profiles set user_id = auth.uid(), pending_email = null
  where id = (
    select id from profiles
    where lower(pending_email) = caller_email and user_id is null
    order by created_at desc
    limit 1
  )
  returning id into claimed;

  return claimed;
end $$;

-- 기존 프로필(비밀번호만 있는 9명)을 내 계정으로 가져오기.
-- 4자리 비밀번호를 아는 사람만 연결할 수 있습니다.
create or replace function public.claim_profile(p_id uuid, p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요' using errcode = '28000';
  end if;

  if exists (select 1 from profiles where user_id = auth.uid() and id <> p_id) then
    raise exception '이 계정에는 이미 다른 펭귄이 연결되어 있어요' using errcode = '22000';
  end if;

  update profiles set user_id = auth.uid(), pending_email = null
  where id = p_id
    and user_id is null
    and public.password_matches(password, p_password);
  return found;
end $$;

-- 내 계정에 연결된 펭귄 id (로그인 후 "내 펭귄"을 자동으로 알기 위해)
create or replace function public.my_profile_id()
returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select id from profiles where user_id = auth.uid();
$$;

grant execute on function public.claim_pending_profile() to authenticated;
grant execute on function public.claim_profile(uuid, text) to authenticated;
grant execute on function public.my_profile_id() to anon, authenticated;

commit;
