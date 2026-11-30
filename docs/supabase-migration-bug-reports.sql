-- 펭귄팅 마이그레이션 — 버그 신고
--
-- 헤더의 「🐧 내 펭귄」 메뉴와 에러 토스트의 "신고하기" 버튼에서 관리자에게 버그를 알립니다.
-- 로그인 안 한 사람도 에러를 만날 수 있으므로 누구나 신고할 수 있지만,
-- 테이블에는 직접 접근하지 못하게 막고 RPC(security definer) 로만 쓰고 읽습니다
-- (likes·matches 와 같은 패턴입니다). 목록 조회는 관리자 비밀번호가 있어야 합니다.
--
-- ⚠️ docs/supabase-migration-admin.sql (assert_admin) 을 먼저 실행해 두어야 합니다.
-- Supabase 대시보드 > SQL Editor 에서 한 번에 실행하세요.

begin;

-- ── 1) 테이블 ──────────────────────────────────────────
create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  page_path text,            -- 신고한 화면 (예: /profile?id=...)
  error_message text,        -- 토스트에서 신고했다면 그때 뜬 에러 문구
  user_agent text,           -- 기기·브라우저 확인용
  profile_id uuid references public.profiles (id) on delete set null, -- 신고자 펭귄 (있을 때만)
  user_id uuid,              -- 로그인한 상태였다면 auth.uid()
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.bug_reports enable row level security;
-- 정책을 만들지 않습니다 → anon/authenticated 는 직접 접근 불가, 아래 RPC 로만 다룹니다
revoke all on public.bug_reports from anon, authenticated;

-- ── 2) 신고 보내기 (누구나) ─────────────────────────────
create or replace function public.submit_bug_report(
  p_message text,
  p_page_path text,
  p_error_message text,
  p_user_agent text,
  p_profile_id uuid
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  new_id uuid;
  owner_id uuid;
begin
  if p_message is null or btrim(p_message) = '' then
    raise exception '어떤 문제가 있었는지 적어주세요' using errcode = '22000';
  end if;
  if char_length(p_message) > 2000 then
    raise exception '내용은 2000자까지 적을 수 있어요' using errcode = '22000';
  end if;

  -- 화면이 보낸 펭귄 id 는 로그인한 본인 펭귄일 때만 믿습니다 (남의 이름으로 신고 방지)
  if p_profile_id is not null and auth.uid() is not null then
    select id into owner_id from profiles
    where id = p_profile_id and user_id = auth.uid();
  end if;

  insert into bug_reports (message, page_path, error_message, user_agent, profile_id, user_id)
  values (
    btrim(p_message),
    left(p_page_path, 500),
    left(p_error_message, 1000),
    left(p_user_agent, 500),
    owner_id,
    auth.uid()
  )
  returning id into new_id;

  return new_id;
end $$;

grant execute on function public.submit_bug_report(text, text, text, text, uuid)
  to anon, authenticated;

-- ── 3) 관리자: 목록 / 처리 완료 표시 ─────────────────────
create or replace function public.admin_list_bug_reports(p_password text)
returns table (
  id uuid,
  message text,
  page_path text,
  error_message text,
  user_agent text,
  profile_id uuid,
  profile_name text,
  logged_in boolean,
  resolved boolean,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);

  return query
    select
      r.id, r.message, r.page_path, r.error_message, r.user_agent,
      r.profile_id, p.name, r.user_id is not null, r.resolved, r.created_at
    from bug_reports r
    left join profiles p on p.id = r.profile_id
    order by r.resolved asc, r.created_at desc;
end $$;

create or replace function public.admin_set_bug_report_resolved(
  p_password text, p_id uuid, p_resolved boolean
) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);

  update bug_reports set resolved = p_resolved where id = p_id;
  return found;
end $$;

commit;
