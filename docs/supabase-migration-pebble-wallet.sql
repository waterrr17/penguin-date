-- 펭귄팅 마이그레이션 — 조약돌 지갑 + 관리자 충전
--
-- 지금까지는 남은 조약돌을 "3 - 조약돌로 보낸 개수"로 계산했습니다.
-- 그러면 관리자가 충전해 줄 자리가 없어서, 펭귄마다 남은 개수를 직접 저장합니다.
--   - 보내기: 1개 줄어듭니다 (0개면 못 보냄)
--   - 거두기: 조약돌로 보낸 것이면 1개 돌아옵니다
--   - 관리자 충전: 원하는 만큼 늘립니다
--   - 어떤 경우든 최대 pebble_limit()(3개)를 넘지 않습니다
--   - 지갑이 아직 없는 펭귄(새로 등록 등)은 3개로 시작합니다
--
-- ⚠️ docs/supabase-migration-pebble-cancel.sql, docs/supabase-migration-admin.sql 을 먼저 실행해 두어야 합니다.
-- Supabase 대시보드 > SQL Editor 에서 한 번에 실행하세요.

begin;

-- ── 1) 지갑 테이블 ─────────────────────────────────────
create table if not exists public.pebble_wallets (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  balance integer not null check (balance >= 0),
  updated_at timestamptz not null default now()
);

alter table public.pebble_wallets enable row level security;
-- 정책 없음 → anon/authenticated 는 직접 접근 불가, 아래 RPC 로만 다룹니다
revoke all on public.pebble_wallets from anon, authenticated;

-- 지금 남은 개수(기존 계산식)를 그대로 옮겨 담습니다.
-- 아래에서 pebbles_left 를 바꾸기 전에 해야 합니다. 두 번 실행해도 기존 값은 건드리지 않습니다
insert into public.pebble_wallets (profile_id, balance)
select id, public.pebbles_left(id) from public.profiles
on conflict (profile_id) do nothing;

-- ── 2) 남은 조약돌 / 잔액 바꾸기 ────────────────────────
create or replace function public.pebbles_left(p_id uuid)
returns integer
language sql stable security definer set search_path = public, extensions as $$
  select least(
    public.pebble_limit(),
    coalesce((select balance from pebble_wallets where profile_id = p_id), public.pebble_limit())
  );
$$;
revoke execute on function public.pebbles_left(uuid) from public, anon, authenticated;

-- 잔액을 delta 만큼 바꾸고 0 ~ 최대 개수로 맞춥니다. 바뀐 잔액을 돌려줍니다 (내부용)
create or replace function public.add_pebbles(p_id uuid, p_delta integer)
returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare
  next_balance integer;
begin
  next_balance := least(public.pebble_limit(), greatest(0, public.pebbles_left(p_id) + p_delta));
  insert into pebble_wallets (profile_id, balance, updated_at)
  values (p_id, next_balance, now())
  on conflict (profile_id) do update set balance = excluded.balance, updated_at = now();
  return next_balance;
end $$;
revoke execute on function public.add_pebbles(uuid, integer) from public, anon, authenticated;

-- ── 3) 보내기 — 지갑에서 1개 꺼냅니다 ───────────────────
create or replace function public.send_like(
  p_from_id uuid, p_password text, p_to_id uuid, p_message text default null
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  from_gender text;
  to_gender text;
  reverse_exists boolean;
  msg text;
  a uuid;
  b uuid;
begin
  if not public.can_manage(p_from_id, p_password) then
    return 'wrong-password';
  end if;

  if p_from_id = p_to_id then
    raise exception '본인에게는 조약돌을 보낼 수 없어요' using errcode = '22000';
  end if;

  -- 동시에 여러 번 눌러 잔액이 어긋나지 않도록 보내는 사람 행을 잠급니다
  select gender into from_gender from profiles where id = p_from_id for update;
  select gender into to_gender from profiles where id = p_to_id;
  if to_gender is null then
    raise exception '상대 프로필을 찾을 수 없어요' using errcode = '22000';
  end if;
  if from_gender = to_gender then
    raise exception '이성에게만 조약돌을 보낼 수 있어요' using errcode = '22000';
  end if;

  if exists (select 1 from likes where from_profile_id = p_from_id and to_profile_id = p_to_id) then
    return 'already-liked';
  end if;

  if public.pebbles_left(p_from_id) <= 0 then
    return 'no-pebbles';
  end if;

  msg := nullif(btrim(coalesce(p_message, '')), '');
  if msg is null then
    msg := '만나보고 싶어요';
  end if;
  if char_length(msg) > 200 then
    raise exception '한마디는 200자까지 적을 수 있어요' using errcode = '22000';
  end if;

  insert into likes (from_profile_id, to_profile_id, message, uses_pebble)
  values (p_from_id, p_to_id, msg, true);
  perform public.add_pebbles(p_from_id, -1);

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

grant execute on function public.send_like(uuid, text, uuid, text) to anon, authenticated;

-- ── 4) 거두기 — 조약돌로 보낸 것이면 1개 돌려줍니다 ────────
create or replace function public.cancel_like(
  p_from_id uuid, p_password text, p_to_id uuid
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  refund boolean;
begin
  if not public.can_manage(p_from_id, p_password) then
    return 'wrong-password';
  end if;

  perform 1 from profiles where id = p_from_id for update;

  if exists (
    select 1 from matches
    where profile_a = least(p_from_id, p_to_id) and profile_b = greatest(p_from_id, p_to_id)
  ) then
    return 'matched';
  end if;

  delete from likes where from_profile_id = p_from_id and to_profile_id = p_to_id
  returning uses_pebble into refund;
  if not found then
    return 'not-found';
  end if;

  if refund then
    perform public.add_pebbles(p_from_id, 1);
  end if;

  return 'cancelled';
end $$;

grant execute on function public.cancel_like(uuid, text, uuid) to anon, authenticated;

-- ── 5) 관리자: 잔액 목록 / 충전 ─────────────────────────
create or replace function public.admin_list_pebbles(p_password text)
returns table (profile_id uuid, pebbles_left integer, pebble_limit integer)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);
  return query
    select p.id, public.pebbles_left(p.id), public.pebble_limit()
    from profiles p;
end $$;

-- p_amount 만큼 충전합니다 (최대 개수를 넘으면 최대 개수까지만). 충전 후 잔액을 돌려줍니다
create or replace function public.admin_charge_pebbles(
  p_password text, p_profile_id uuid, p_amount integer
) returns integer
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.assert_admin(p_password);

  if p_amount is null or p_amount <= 0 then
    raise exception '충전할 개수를 1개 이상으로 정해주세요' using errcode = '22000';
  end if;
  if not exists (select 1 from profiles where id = p_profile_id) then
    raise exception '프로필을 찾을 수 없어요' using errcode = '22000';
  end if;

  perform 1 from profiles where id = p_profile_id for update;
  return public.add_pebbles(p_profile_id, p_amount);
end $$;

commit;
