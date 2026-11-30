-- 펭귄팅 마이그레이션 — 버그 신고가 들어오면 관리자에게 이메일 보내기
--
-- 구조: bug_reports 에 행이 들어오면(트리거) pg_net 으로 Resend API 를 불러 메일을 보냅니다.
--   - 정적 배포라 브라우저 쪽(.env.local, NEXT_PUBLIC_*)에 둔 값은 전부 공개됩니다.
--     그래서 API 키와 받는 주소는 env 가 아니라 Supabase Vault 에 둡니다.
--   - 받는 주소도 Vault 에 둬서 저장소에 개인 이메일이 남지 않게 합니다.
--   - pg_net 은 비동기라 메일 발송이 실패해도 신고 저장은 그대로 성공합니다.
--   - Vault 값이 아직 없으면 메일만 건너뜁니다.
--
-- ⚠️ docs/supabase-migration-bug-reports.sql 을 먼저 실행해 두어야 합니다.
--
-- 준비 (한 번만):
--   1) resend.com 가입 → API Keys 에서 키 발급 (re_ 로 시작)
--      도메인 인증 없이 쓰면 "가입한 이메일 주소로만" 보낼 수 있습니다 — 관리자 본인에게 보내는 용도라 충분합니다
--   2) SQL Editor 에서 아래 두 줄을 실제 값으로 바꿔 한 번 실행합니다 (이 파일에는 적지 마세요)
--        select vault.create_secret('re_xxxxxxxx', 'resend_api_key');
--        select vault.create_secret('받을@이메일주소', 'bug_report_email_to');
--      값을 바꿀 때는:
--        select vault.update_secret(
--          (select id from vault.secrets where name = 'resend_api_key'), '새_키');
--   3) 이 파일 전체를 실행합니다
--
-- 발송 결과 확인:
--   select id, status_code, content, created from net._http_response order by created desc limit 5;
--
-- Supabase 대시보드 > SQL Editor 에서 한 번에 실행하세요.

create extension if not exists pg_net;

begin;

create or replace function public.notify_bug_report()
returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  api_key text;
  mail_to text;
  reporter text;
  body text;
begin
  select decrypted_secret into api_key
  from vault.decrypted_secrets where name = 'resend_api_key';
  select decrypted_secret into mail_to
  from vault.decrypted_secrets where name = 'bug_report_email_to';

  -- 설정 전이면 메일만 건너뜁니다 (신고 저장은 막지 않습니다)
  if api_key is null or mail_to is null then
    return new;
  end if;

  select coalesce(
    (select name from profiles where id = new.profile_id),
    case when new.user_id is not null then '로그인 사용자' else '비로그인' end
  ) into reporter;

  body := concat_ws(E'\n',
    new.message,
    '',
    '────────',
    '신고자: ' || reporter,
    '화면: ' || coalesce(new.page_path, '-'),
    case when new.error_message is not null then '에러: ' || new.error_message end,
    '기기: ' || coalesce(new.user_agent, '-'),
    '시각: ' || to_char(new.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'),
    '',
    '관리자 페이지: https://waterrr17.github.io/penguin-date/admin'
  );

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || api_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      'from', '펭귄팅 <onboarding@resend.dev>',
      'to', jsonb_build_array(mail_to),
      'subject', '[펭귄팅] 버그 신고 — ' || left(regexp_replace(new.message, '\s+', ' ', 'g'), 40),
      'text', body
    )
  );

  return new;
exception
  -- 메일 쪽에서 무슨 일이 생겨도 신고 저장은 성공시킵니다
  when others then
    return new;
end $$;

revoke execute on function public.notify_bug_report() from public, anon, authenticated;

drop trigger if exists bug_reports_notify on public.bug_reports;
create trigger bug_reports_notify
  after insert on public.bug_reports
  for each row execute function public.notify_bug_report();

commit;
