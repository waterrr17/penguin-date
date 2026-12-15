-- 펭귄팅 마이그레이션 — 관리자 조약돌 현황
--
-- /admin 의 "조약돌 현황" 탭에서 현재 likes 테이블에 남아 있는
-- 취소되지 않은 실제 조약돌 발송 기록을 최신순으로 봅니다.
-- 조약돌을 거두거나 매칭을 취소해 likes 행이 삭제된 경우에는 목록에서도 빠집니다.
--
-- ⚠️ docs/supabase-migration-admin.sql 과 docs/supabase-migration-pebbles.sql 을
-- 먼저 실행해 두어야 합니다.

begin;

create or replace function public.admin_list_pebble_history(p_password text)
returns table (
  pebble_id uuid,
  created_at timestamptz,
  message text,
  from_id uuid,
  from_name text,
  from_is_active boolean,
  from_penguin_look jsonb,
  to_id uuid,
  to_name text,
  to_is_active boolean,
  to_penguin_look jsonb
)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);

  return query
    select
      l.id,
      l.created_at,
      l.message,
      sender.id,
      sender.name,
      sender.is_active,
      sender.penguin_look,
      recipient.id,
      recipient.name,
      recipient.is_active,
      recipient.penguin_look
    from likes l
    join profiles sender on sender.id = l.from_profile_id
    join profiles recipient on recipient.id = l.to_profile_id
    where l.uses_pebble = true
    order by l.created_at desc;
end $$;

revoke execute on function public.admin_list_pebble_history(text) from public;
grant execute on function public.admin_list_pebble_history(text) to anon, authenticated;

commit;
