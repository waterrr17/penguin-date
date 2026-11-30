-- 펭귄팅 마이그레이션 — 관심 보내기를 "조약돌"로 바꾸기
--
-- 펭귄은 마음에 드는 상대에게 조약돌을 건넵니다 🪨
--   - 한 사람당 조약돌 3개. 관심(조약돌)을 보낼 때마다 1개씩 씁니다
--   - 보낼 때 한마디(멘트)를 함께 적고, 받은 사람은 관심 목록(/pebbles)에서 봅니다
--   - 서로 조약돌을 주고받으면 지금처럼 매칭이 성사됩니다
--   - 이 마이그레이션 전에 보낸 관심은 조약돌을 쓰지 않은 것으로 칩니다 (uses_pebble = false)
--   - 조약돌을 받으면 받은 사람에게 메일이 갑니다 (아래 4번, Edge Function 필요)
--
-- ⚠️ docs/supabase-migration-likes.sql, docs/supabase-migration-auth.sql 을 먼저 실행해 두어야 합니다.
-- Supabase 대시보드 > SQL Editor 에서 한 번에 실행하세요.

create extension if not exists pg_net;

begin;

-- ── 1) likes 에 멘트·조약돌 사용 여부 ───────────────────
alter table public.likes add column if not exists message text;
-- 기존 행은 false 로 채워지고, 앞으로 send_like 가 넣는 행만 true 입니다
alter table public.likes add column if not exists uses_pebble boolean not null default false;

-- 조약돌 개수는 여기 한 곳에서만 정합니다
create or replace function public.pebble_limit()
returns integer language sql immutable as $$ select 3 $$;

create or replace function public.pebbles_left(p_id uuid)
returns integer
language sql stable security definer set search_path = public, extensions as $$
  select greatest(
    0,
    public.pebble_limit()
      - (select count(*)::int from likes where from_profile_id = p_id and uses_pebble)
  );
$$;
revoke execute on function public.pebbles_left(uuid) from public, anon, authenticated;

-- ── 2) 조약돌 보내기 ───────────────────────────────────
-- 반환값: 'liked' 보냄 / 'matched' 상호 매칭 성사 / 'already-liked' 이미 보낸 상대
--        'no-pebbles' 조약돌을 다 씀 / 'wrong-password' 비밀번호 불일치
-- p_message 는 기본값이 있어서, 배포 전의 옛 화면(인자 3개)이 불러도 그대로 동작합니다.
-- 옛 3인자 함수는 조약돌을 안 쓰고 보낼 수 있는 길이라 반드시 지웁니다
drop function if exists public.send_like(uuid, text, uuid);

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

  -- 동시에 여러 번 눌러 3개를 넘기지 않도록 보내는 사람 행을 잠급니다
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

-- ── 3) 관심 목록 한 번에 조회 ───────────────────────────
-- { left, limit, sent: [...], received: [...] }
-- 각 항목: profileId, message, createdAt, matched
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
        'matched', exists (
          select 1 from likes r
          where r.from_profile_id = l.to_profile_id and r.to_profile_id = p_id
        )
      ) order by l.created_at desc)
      from likes l where l.from_profile_id = p_id
    ), '[]'::jsonb),
    'received', coalesce((
      select jsonb_agg(jsonb_build_object(
        'profileId', l.from_profile_id,
        'message', l.message,
        'createdAt', l.created_at,
        'matched', exists (
          select 1 from likes r
          where r.from_profile_id = p_id and r.to_profile_id = l.from_profile_id
        )
      ) order by l.created_at desc)
      from likes l where l.to_profile_id = p_id
    ), '[]'::jsonb)
  ) into result;

  return result;
end $$;

grant execute on function public.fetch_pebble_box(uuid, text) to anon, authenticated;

-- ── 4) 조약돌 받으면 메일 보내기 ────────────────────────
-- pg_net 으로 Edge Function(notify-pebble)을 부르고, 함수가 Gmail SMTP 로 보냅니다.
-- DB 에서는 Gmail(SMTP)로 직접 보낼 수 없어서 이렇게 나눕니다.
--
-- 준비 (한 번만, 순서대로):
--   a) supabase/functions/notify-pebble 을 배포합니다 (README "조약돌 메일 알림" 참고)
--   b) SQL Editor 에서 아래 두 줄을 실제 값으로 바꿔 실행합니다 (이 파일에는 적지 마세요)
--        select vault.create_secret('https://<프로젝트ID>.supabase.co/functions/v1/notify-pebble', 'pebble_mail_url');
--        select vault.create_secret('<Edge Function 에 넣은 WEBHOOK_SECRET 과 같은 값>', 'pebble_mail_secret');
--   Vault 값이 없으면 메일만 건너뜁니다. 발송이 실패해도 조약돌은 정상으로 보내집니다.
--
-- 받는 주소: 계정에 연결됐으면 그 계정 이메일, 아니면 등록할 때 적은 이메일(pending_email)
create or replace function public.notify_pebble()
returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  fn_url text;
  fn_secret text;
  mail_to text;
  from_name text;
  is_match boolean;
begin
  if not new.uses_pebble then
    return new;
  end if;

  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'pebble_mail_url';
  select decrypted_secret into fn_secret from vault.decrypted_secrets where name = 'pebble_mail_secret';
  if fn_url is null or fn_secret is null then
    return new;
  end if;

  select coalesce(u.email, p.pending_email) into mail_to
  from profiles p
  left join auth.users u on u.id = p.user_id
  where p.id = new.to_profile_id;
  if mail_to is null then
    return new;
  end if;

  select name into from_name from profiles where id = new.from_profile_id;
  select exists (
    select 1 from likes
    where from_profile_id = new.to_profile_id and to_profile_id = new.from_profile_id
  ) into is_match;

  perform net.http_post(
    url := fn_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', fn_secret
    ),
    body := jsonb_build_object(
      'to', mail_to,
      'fromName', from_name,
      'message', new.message,
      'matched', is_match
    )
  );

  return new;
exception
  -- 메일 쪽에서 무슨 일이 생겨도 조약돌 보내기는 성공시킵니다
  when others then
    return new;
end $$;

revoke execute on function public.notify_pebble() from public, anon, authenticated;

drop trigger if exists likes_notify_pebble on public.likes;
create trigger likes_notify_pebble
  after insert on public.likes
  for each row execute function public.notify_pebble();

commit;

-- 확인: 남은 조약돌 (펭귄별)
-- select name, public.pebbles_left(id) from profiles order by name;
-- 메일 호출 결과:
-- select id, status_code, content, created from net._http_response order by created desc limit 5;
