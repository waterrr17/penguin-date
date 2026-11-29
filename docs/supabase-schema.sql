-- 펭귄팅 DB 스키마
-- Supabase 대시보드 > SQL Editor 에서 실행하세요
--
-- 이전 버전 스키마(age, matchmaker 텍스트 필드)를 이미 적용했다면
-- 아래 주석을 해제해서 기존 테이블을 지운 뒤 실행하세요:
-- drop table if exists public.profiles;

-- ── 주선자 테이블 ──
create table public.matchmakers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- ── 프로필 테이블 ──
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  birth_year integer not null check (birth_year between 1900 and 2100),
  gender text not null check (gender in ('male', 'female')),
  height integer check (height between 100 and 250),
  job text not null default '',
  mbti text not null default '',
  residence text not null default '',
  hobbies text,
  drinking text not null default '',   -- 좋아해요 | 보통 | 싫어해요
  smoking text not null default '',    -- 흡연자 | 비흡연자
  religion text not null default '',   -- 개신교 | 가톨릭 | 불교 | 그 외 종교 | 무교
  -- 이상형
  ideal_birth_year_min integer,
  ideal_birth_year_max integer,
  ideal_height_min integer,
  ideal_height_max integer,
  ideal_appearance text not null default '',  -- 두부상 | 아랍상 | 고양이상 | 강아지상 | 토끼상 | 곰상 | 공룡상 | 직접 입력값
  ideal_must_have text not null default '',   -- 포기할 수 없는 한 가지
  -- 주선자 1 : 프로필 N
  matchmaker_id uuid references public.matchmakers (id),
  relationship text not null default '',
  bio text not null default '',
  -- 프로필 사진 대신 쓰는 '내 펭귄' 조합 {body,hat,glasses,neck,item}
  penguin_look jsonb,
  -- 수정/삭제용 비밀번호 (숫자 4자리, bcrypt 해시로 저장됨) + 활성화 여부
  -- 평문으로 넣어도 아래 트리거가 자동으로 해시합니다
  password text not null default '',
  is_active boolean not null default true,
  -- 계정(이메일 매직링크)에 연결된 프로필이면 소유자. unique 로 1인 1프로필 보장.
  -- null 이면 위 4자리 비밀번호로만 관리됩니다 (아래 can_manage 참고)
  user_id uuid unique references auth.users (id) on delete set null,
  -- 등록 시 입력한 이메일. 매직링크를 눌러 계정이 연결되는 순간 null 로 지워집니다.
  -- ⚠️ 개인정보라 아래 grant select 에 **절대 넣지 않습니다**
  pending_email text,
  created_at timestamptz not null default now()
);

create index if not exists profiles_pending_email_idx
  on public.profiles (pending_email)
  where pending_email is not null;

-- ── RLS 정책 ──
-- 비공개 친구 그룹 서비스이므로 anon 키로는 아래 정책만 허용합니다

alter table public.matchmakers enable row level security;

-- 주선자는 앱에서 조회만 가능. 추가/수정은 대시보드(Table Editor)에서 직접 합니다
-- ⚠️ 로그인하면 역할이 anon → authenticated 로 바뀝니다. 둘 다 적어야
--    로그인한 사람에게도 목록이 보입니다 (빠뜨리면 RLS 가 빈 결과를 돌려줍니다)
create policy "누구나 주선자 조회 가능"
  on public.matchmakers for select
  to anon, authenticated
  using (true);

alter table public.profiles enable row level security;

create policy "누구나 프로필 조회 가능"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "누구나 프로필 등록 가능"
  on public.profiles for insert
  to anon, authenticated
  with check (true);

-- password 컬럼은 anon 이 읽지 못하도록 컬럼 단위로만 조회 권한을 줍니다
-- (새 컬럼을 추가하면 아래 grant 에도 추가해야 합니다)
revoke select on public.profiles from anon, authenticated;
grant select (
  id, name, birth_year, gender, height, job, mbti, residence, hobbies,
  drinking, smoking, religion,
  ideal_birth_year_min, ideal_birth_year_max, ideal_height_min, ideal_height_max,
  ideal_appearance, ideal_must_have,
  matchmaker_id, relationship, bio, penguin_look, is_active, user_id, created_at
) on public.profiles to anon, authenticated;

-- 프로필 수정/삭제/비활성화는 직접 update/delete 대신 아래 RPC 함수로만 가능합니다
-- (비밀번호 검증을 서버에서 수행하기 위함)

-- ── 비밀번호 해시 ──
-- 평문 저장을 막기 위해 bcrypt 로 해시합니다 (pgcrypto)

create extension if not exists pgcrypto;

-- 앱은 PostgREST 로 직접 insert 하므로, 트리거가 저장 직전에 해시합니다
create or replace function public.hash_profile_password()
returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.password is null or new.password = '' then
    return new;
  end if;

  -- 비밀번호가 실제로 바뀐 경우에만 해시합니다
  -- ※ 이 조건이 없으면 프로필 수정 때마다 해시를 또 해시해서 로그인이 막힙니다
  -- ※ INSERT 때는 OLD 가 없으므로 분기를 나눠서 참조합니다
  if tg_op = 'INSERT' then
    if new.password !~ '^\$2[aby]\$' then
      new.password := crypt(new.password, gen_salt('bf'));
    end if;
  elsif new.password is distinct from old.password then
    if new.password !~ '^\$2[aby]\$' then
      new.password := crypt(new.password, gen_salt('bf'));
    end if;
  end if;

  return new;
end $$;

create trigger profiles_hash_password
  before insert or update of password on public.profiles
  for each row execute function public.hash_profile_password();

-- 비밀번호 비교 헬퍼 (저장값이 비었거나 형식이 다르면 예외 없이 false)
create or replace function public.password_matches(p_stored text, p_input text)
returns boolean
language sql immutable security definer set search_path = public, extensions as $$
  select case
    when p_stored is null or p_stored !~ '^\$2[aby]\$' then false
    else p_stored = crypt(p_input, p_stored)
  end;
$$;

revoke execute on function public.password_matches(text, text) from public, anon, authenticated;

-- ── 권한 확인 (비밀번호 방식 / 계정 방식 통합) ──
-- 로그인한 본인이거나, 등록할 때 정한 4자리 비밀번호가 맞으면 통과합니다 (둘 다 유효).
-- 메일을 못 받는 상황에서도 들어갈 길을 남겨두기 위해 비밀번호 경로를 닫지 않습니다.
-- ⚠️ 4자리는 10,000 가지뿐이고 시도 횟수 제한이 없습니다 —
--    docs/supabase-migration-password-and-account.sql 의 설명을 참고하세요.
-- 아래 모든 수정 계열 RPC 가 이 함수 하나로 권한을 확인합니다
create or replace function public.can_manage(p_id uuid, p_password text)
returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from profiles p
    where p.id = p_id
      and (
        -- 로그인한 본인
        (p.user_id is not null and p.user_id = auth.uid())
        -- 또는 4자리 비밀번호 (연결 여부와 무관하게 계속 유효)
        or public.password_matches(p.password, p_password)
      )
  );
$$;

revoke execute on function public.can_manage(uuid, text) from public, anon, authenticated;

-- ── 수정/삭제용 RPC 함수 ──

-- 관리 권한 확인 (비밀번호 또는 로그인)
create or replace function public.verify_profile_password(p_id uuid, p_password text)
returns boolean
language sql security definer set search_path = public, extensions as $$
  select public.can_manage(p_id, p_password);
$$;

-- 프로필 수정 (비밀번호 일치 시에만)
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

-- 프로필 삭제 (비밀번호 일치 시에만)
create or replace function public.delete_profile(p_id uuid, p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from profiles where id = p_id and public.can_manage(p_id, p_password);
  return found;
end $$;

-- 프로필 활성화/비활성화 (비밀번호 일치 시에만)
create or replace function public.set_profile_active(p_id uuid, p_password text, p_active boolean)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  update profiles set is_active = p_active where id = p_id and public.can_manage(p_id, p_password);
  return found;
end $$;

-- ── 계정 연결 (claim) ──────────────────────────────────
-- 이메일 매직링크 로그인으로 프로필을 계정에 묶습니다.
-- 연결되면 can_manage 가 비밀번호 대신 auth.uid() 로 권한을 확인합니다

-- 신규 등록용. 등록 때 넣어둔 pending_email 과 로그인한 계정의 이메일이
-- 같은 프로필을 찾아 연결합니다. 메일을 다른 기기에서 열어도 동작합니다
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

-- 기존 비밀번호 프로필을 내 계정으로 가져오기 (4자리 비밀번호로 본인 확인)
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

-- ── 매칭 (관심 보내기 / 상호 매칭) ──────────────────────
-- 누가 누구를 좋아하는지는 민감한 정보라 anon 은 테이블에 직접 접근하지
-- 못하고, 전부 비밀번호를 같이 받는 아래 RPC 로만 읽고 씁니다

create table public.likes (
  id uuid primary key default gen_random_uuid(),
  from_profile_id uuid not null references public.profiles (id) on delete cascade,
  to_profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (from_profile_id, to_profile_id),
  check (from_profile_id <> to_profile_id)
);

-- profile_a 가 항상 profile_b 보다 작은 uuid 가 되도록 저장해서
-- (A,B) / (B,A) 가 서로 다른 행으로 중복 저장되는 걸 막습니다
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  profile_a uuid not null references public.profiles (id) on delete cascade,
  profile_b uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'matched' check (status in ('matched', 'introduced')),
  created_at timestamptz not null default now(),
  unique (profile_a, profile_b),
  check (profile_a < profile_b)
);

alter table public.likes enable row level security;
alter table public.matches enable row level security;
revoke all on public.likes from anon, authenticated;
revoke all on public.matches from anon, authenticated;

-- 관심 보내기
-- 반환값: 'liked' 좋아요만 기록됨 / 'matched' 상호 매칭 성사
--        'already-liked' 이미 보낸 상태 / 'wrong-password' 비밀번호 불일치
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

-- 조회 (전부 비밀번호 확인 후에만)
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

-- 매칭 성사된 "상대방" id 목록을 돌려줍니다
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

-- ── 관리자 화면(/admin) ──────────────────────────────────
-- 정적 배포라 anon key 가 브라우저 번들에 그대로 들어갑니다.
-- 화면에서 비밀번호를 물어보는 것만으로는 방어가 안 되므로, 실제 방어는
-- 전부 이 섹션의 RPC 안에서 이뤄집니다 (테이블 직접 수정 권한은 주지 않음)

-- 👇👇👇 실행 전에 원하는 비밀번호로 바꾸세요 (한 번 실행하면 해시로만 남아 다시 못 봅니다) 👇👇👇
create table public.admin_config (
  id boolean primary key default true check (id),
  password text not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_config enable row level security;
revoke all on public.admin_config from anon, authenticated;

insert into public.admin_config (id, password)
values (true, crypt('여기에_원하는_관리자_비밀번호', gen_salt('bf')));
-- 👆👆👆 실행 전에 원하는 비밀번호로 바꾸세요 👆👆👆

create or replace function public.verify_admin_password(p_password text)
returns boolean
language sql security definer set search_path = public, extensions as $$
  select exists (
    select 1 from admin_config
    where id = true and password = crypt(p_password, password)
  );
$$;

-- 내부용: 비밀번호가 틀리면 예외를 던져 아래 함수들을 즉시 중단시킵니다
create or replace function public.assert_admin(p_password text)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.verify_admin_password(p_password) then
    raise exception '관리자 비밀번호가 일치하지 않습니다' using errcode = '28000';
  end if;
end $$;

revoke execute on function public.assert_admin(text) from public, anon, authenticated;

-- 주선자 관리
create or replace function public.admin_add_matchmaker(p_password text, p_name text)
returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare new_id uuid;
begin
  perform public.assert_admin(p_password);

  if p_name is null or btrim(p_name) = '' then
    raise exception '주선자 이름을 입력해 주세요' using errcode = '22000';
  end if;

  insert into matchmakers (name) values (btrim(p_name))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.admin_rename_matchmaker(p_password text, p_id uuid, p_name text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);

  if p_name is null or btrim(p_name) = '' then
    raise exception '주선자 이름을 입력해 주세요' using errcode = '22000';
  end if;

  update matchmakers set name = btrim(p_name) where id = p_id;
  return found;
end $$;

create or replace function public.admin_delete_matchmaker(p_password text, p_id uuid)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare in_use integer;
begin
  perform public.assert_admin(p_password);

  -- 이 주선자를 쓰고 있는 프로필이 있으면 지우지 않습니다
  select count(*) into in_use from profiles where matchmaker_id = p_id;
  if in_use > 0 then
    raise exception '이 주선자가 연결된 프로필이 %건 있어 삭제할 수 없어요', in_use
      using errcode = '23503';
  end if;

  delete from matchmakers where id = p_id;
  return found;
end $$;

-- 프로필 활성화/비활성화 (관리자 권한 — 본인 비밀번호 없이)
create or replace function public.admin_set_profile_active(
  p_password text, p_id uuid, p_active boolean
) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);
  update profiles set is_active = p_active where id = p_id;
  return found;
end $$;

-- 주선자별 연결된 프로필 수 (관리 화면 표시용)
create or replace function public.admin_matchmaker_stats(p_password text)
returns table (id uuid, name text, profile_count bigint)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);
  return query
    select m.id, m.name, count(p.id)
    from matchmakers m
    left join profiles p on p.matchmaker_id = m.id
    group by m.id, m.name
    order by m.name;
end $$;

-- 매칭 전체 목록 (관리자용) — 양쪽 프로필 정보 + 각자의 주선자 이름
create or replace function public.admin_list_matches(p_password text)
returns table (
  match_id uuid,
  status text,
  created_at timestamptz,
  a_id uuid,
  a_name text,
  a_gender text,
  a_birth_year integer,
  a_is_active boolean,
  a_penguin_look jsonb,
  a_matchmaker_name text,
  b_id uuid,
  b_name text,
  b_gender text,
  b_birth_year integer,
  b_is_active boolean,
  b_penguin_look jsonb,
  b_matchmaker_name text
)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);

  return query
    select
      m.id, m.status, m.created_at,
      pa.id, pa.name, pa.gender, pa.birth_year, pa.is_active, pa.penguin_look, ma.name,
      pb.id, pb.name, pb.gender, pb.birth_year, pb.is_active, pb.penguin_look, mb.name
    from matches m
    join profiles pa on pa.id = m.profile_a
    join profiles pb on pb.id = m.profile_b
    left join matchmakers ma on ma.id = pa.matchmaker_id
    left join matchmakers mb on mb.id = pb.matchmaker_id
    order by m.created_at desc;
end $$;

-- 매칭 상태 변경 (연결 완료로 표시)
create or replace function public.admin_set_match_status(
  p_password text, p_match_id uuid, p_status text
) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);

  if p_status not in ('matched', 'introduced') then
    raise exception '알 수 없는 상태예요: %', p_status using errcode = '22000';
  end if;

  update matches set status = p_status where id = p_match_id;
  return found;
end $$;