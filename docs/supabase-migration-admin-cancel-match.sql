-- 펭귄팅 마이그레이션 — 관리자 매칭 취소
--
-- /admin "매칭 현황"에서 매칭을 취소하면:
--   - 매칭 기록(matches)과 두 사람이 주고받은 조약돌 기록(likes, 양방향)을 함께 지웁니다
--     → 둘 다 관심 목록에서 사라지고, 기록이 남아 저절로 다시 매칭되는 일이 없습니다
--   - 조약돌로 보낸 쪽은 1개씩 돌려받습니다 (최대 3개, 도입 전 관심은 반환 없음)
--   - 당사자에게 메일은 보내지 않습니다 (관리자가 주선자를 통해 전합니다)
--   - "연결 완료"로 표시한 매칭도 취소할 수 있습니다
--
-- ⚠️ docs/supabase-migration-pebble-wallet.sql 을 먼저 실행해 두어야 합니다 (add_pebbles).
-- Supabase 대시보드 > SQL Editor 에서 한 번에 실행하세요.

begin;

-- 반환값: true 취소함 / false 이미 없는 매칭
create or replace function public.admin_cancel_match(p_password text, p_match_id uuid)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  a uuid;
  b uuid;
  refunded record;
begin
  perform public.assert_admin(p_password);

  select profile_a, profile_b into a, b from matches where id = p_match_id;
  if a is null then
    return false;
  end if;

  -- 보내기·거두기와 같은 잠금을 겁니다. 항상 작은 id 부터 잠가 서로 기다리는 일을 막습니다
  -- (matches 는 profile_a < profile_b 로 저장됩니다)
  perform 1 from profiles where id = a for update;
  perform 1 from profiles where id = b for update;

  for refunded in
    delete from likes
    where (from_profile_id = a and to_profile_id = b)
       or (from_profile_id = b and to_profile_id = a)
    returning from_profile_id, uses_pebble
  loop
    if refunded.uses_pebble then
      perform public.add_pebbles(refunded.from_profile_id, 1);
    end if;
  end loop;

  delete from matches where id = p_match_id;
  return true;
end $$;

commit;
