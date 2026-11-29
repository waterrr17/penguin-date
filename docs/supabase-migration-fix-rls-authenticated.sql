-- 펭귄팅 마이그레이션 — 로그인하면 화면이 텅 비는 문제 수정 (RLS 정책 역할 확장)
--
-- ⚠️ docs/supabase-migration-auth.sql 을 실행했다면 이 파일도 **반드시** 실행하세요.
--
-- 증상:
--   로그인한 사람에게는 둘러보기에 펭귄이 한 마리도 안 보이고,
--   "내 펭귄 고르기" 버튼도 나타나지 않고, 프로필 상세는 "찾을 수 없어요" 가 떴습니다.
--   주선자 드롭다운도 비어 있었습니다.
--
-- 원인:
--   profiles / matchmakers 의 RLS 정책이 `to anon` 역할에만 걸려 있었습니다.
--   로그인하면 JWT 역할이 anon → authenticated 로 바뀌는데, 그 역할에 맞는
--   정책이 없어서 RLS 가 모든 행을 막았습니다.
--   컬럼 권한(grant select)은 authenticated 에도 있었기 때문에 권한 오류가 아니라
--   **빈 결과**가 돌아왔고, 그래서 앱이 오류로 알아차리지 못했습니다.
--
-- 참고: 익명 방문자도 계속 둘러볼 수 있어야 하므로 anon 을 빼지 않고 함께 둡니다.
--       password / pending_email 은 여전히 컬럼 권한에서 제외되어 있어 노출되지 않습니다.

begin;

drop policy if exists "누구나 주선자 조회 가능" on public.matchmakers;
create policy "누구나 주선자 조회 가능"
  on public.matchmakers for select
  to anon, authenticated
  using (true);

drop policy if exists "누구나 프로필 조회 가능" on public.profiles;
create policy "누구나 프로필 조회 가능"
  on public.profiles for select
  to anon, authenticated
  using (true);

-- 로그인한 사람이 새로 등록하는 경우도 있으므로 insert 도 함께 넓힙니다
drop policy if exists "누구나 프로필 등록 가능" on public.profiles;
create policy "누구나 프로필 등록 가능"
  on public.profiles for insert
  to anon, authenticated
  with check (true);

commit;

-- 확인: roles 칸에 {anon,authenticated} 가 보여야 정상입니다
select tablename, policyname, roles, cmd
from pg_policies
where schemaname = 'public' and tablename in ('profiles', 'matchmakers')
order by tablename, policyname;
