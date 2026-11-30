-- 펭귄팅 마이그레이션 — 보낸 조약돌 거두기(취소)
--
--   - 관심 목록의 "내가 보낸 조약돌"에서 취소하면 그 조약돌이 돌아옵니다
--   - 돌아와도 조약돌은 최대 pebble_limit()(3개)까지만 가집니다
--   - 조약돌 도입 전에 보낸 관심(uses_pebble = false)은 취소해도 돌아오는 조약돌이 없습니다
--   - 이미 매칭이 성사된 상대에게 보낸 조약돌은 거둘 수 없습니다
--     (관리자가 이미 연결을 진행 중일 수 있어서입니다)
--   - 받은 사람에게 따로 알리지 않습니다. 관심 목록에서 조용히 사라집니다
--
-- ⚠️ docs/supabase-migration-pebbles.sql 을 먼저 실행해 두어야 합니다.
-- Supabase 대시보드 > SQL Editor 에서 한 번에 실행하세요.

begin;

-- ── 1) 남은 조약돌 — 최대 개수로 한 번 더 묶어 둡니다 ──
create or replace function public.pebbles_left(p_id uuid)
returns integer
language sql stable security definer set search_path = public, extensions as $$
  select least(
    public.pebble_limit(),
    greatest(
      0,
      public.pebble_limit()
        - (select count(*)::int from likes where from_profile_id = p_id and uses_pebble)
    )
  );
$$;
revoke execute on function public.pebbles_left(uuid) from public, anon, authenticated;

-- ── 2) 조약돌 거두기 ───────────────────────────────────
-- 반환값: 'cancelled' 거둠 / 'not-found' 보낸 적 없음 / 'matched' 이미 매칭돼서 거둘 수 없음
--        'wrong-password' 비밀번호 불일치
create or replace function public.cancel_like(
  p_from_id uuid, p_password text, p_to_id uuid
) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.can_manage(p_from_id, p_password) then
    return 'wrong-password';
  end if;

  -- 보내기와 같은 순서로 잠가서, 동시에 보내기·거두기를 눌러도 개수가 어긋나지 않게 합니다
  perform 1 from profiles where id = p_from_id for update;

  if exists (
    select 1 from matches
    where profile_a = least(p_from_id, p_to_id) and profile_b = greatest(p_from_id, p_to_id)
  ) then
    return 'matched';
  end if;

  delete from likes where from_profile_id = p_from_id and to_profile_id = p_to_id;
  if not found then
    return 'not-found';
  end if;

  return 'cancelled';
end $$;

grant execute on function public.cancel_like(uuid, text, uuid) to anon, authenticated;

-- ── 3) 관심 목록 — 보낸 조약돌에 usesPebble 을 더합니다 ──
-- (도입 전 관심을 거둘 때 "돌아오는 조약돌 없음"을 미리 알려주려고)
-- matched 는 실제 매칭 기록(matches) 기준으로 봅니다
create or replace function public.fetch_pebble_box(p_id uuid, p_password text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  result jsonb;
begin
  if not public.can_manage(p_id, p_password) then
    raise exception '비밀번호가 일치하지 않아요' using errcode = '28000';
  end if;

  select jsonb_build_object(
    'left', public.pebbles_left(p_id),
    'limit', public.pebble_limit(),
    'sent', coalesce((
      select jsonb_agg(jsonb_build_object(
        'profileId', l.to_profile_id,
        'message', l.message,
        'createdAt', l.created_at,
        'usesPebble', l.uses_pebble,
        'matched', exists (
          select 1 from matches m
          where m.profile_a = least(p_id, l.to_profile_id)
            and m.profile_b = greatest(p_id, l.to_profile_id)
        )
      ) order by l.created_at desc)
      from likes l where l.from_profile_id = p_id
    ), '[]'::jsonb),
    'received', coalesce((
      select jsonb_agg(jsonb_build_object(
        'profileId', l.from_profile_id,
        'message', l.message,
        'createdAt', l.created_at,
        'usesPebble', l.uses_pebble,
        'matched', exists (
          select 1 from matches m
          where m.profile_a = least(p_id, l.from_profile_id)
            and m.profile_b = greatest(p_id, l.from_profile_id)
        )
      ) order by l.created_at desc)
      from likes l where l.to_profile_id = p_id
    ), '[]'::jsonb)
  ) into result;

  return result;
end $$;

grant execute on function public.fetch_pebble_box(uuid, text) to anon, authenticated;

commit;
