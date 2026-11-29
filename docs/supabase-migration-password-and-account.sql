-- 펭귄팅 마이그레이션 — 계정과 4자리 비밀번호를 "둘 다" 쓰게 (배타 → 병행)
--
-- ⚠️ docs/supabase-migration-auth.sql 을 실행한 뒤에 실행하세요.
--
-- 바뀌는 것:
--   전: 계정에 연결되면(user_id 있음) 비밀번호 경로가 닫혔습니다.
--       → 로그인 안 된 기기에서는 맞는 4자리를 넣어도 거부됐습니다.
--   후: 둘 중 하나만 맞으면 통과합니다.
--       · 로그인한 본인(user_id = auth.uid())  또는
--       · 등록할 때 정한 4자리 비밀번호
--
-- 왜 바꾸나:
--   친구 그룹용 비공개 서비스라, 메일을 못 받는 상황(폰에 로그인 안 됨, 메일 지연,
--   주소 분실)에서도 들어갈 수 있는 길을 남겨두는 편이 실제로는 더 안전합니다.
--
-- ⚠️ 같이 알아둘 것 — 4자리는 10,000 가지뿐이고 이 RPC 들에는 시도 횟수 제한이 없습니다.
--    anon 키는 정적 번들에 포함되어 공개되므로, 마음먹으면 전수 시도가 가능합니다.
--    (이 성질은 연결 안 된 기존 프로필에도 이미 해당됩니다)
--    뚫렸을 때 범위: 해당 프로필 수정·삭제·활성화 토글, 그 사람 이름으로 관심 보내기,
--    보낸/받은 관심과 매칭 목록 조회. 이메일 계정과 로그인 세션은 영향 없습니다.
--    시도 횟수 제한(실패 N회 시 잠금)을 붙이고 싶으면 따로 요청해 주세요.

begin;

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
        -- ※ 로그인 상태에서 넘어오는 '__account__' 표식은 bcrypt 비교에서 false 가 되므로
        --   위 첫 줄로만 통과합니다
        or public.password_matches(p.password, p_password)
      )
  );
$$;

-- password_matches 와 같이, 바깥에서 직접 호출하지는 못하게 합니다
revoke execute on function public.can_manage(uuid, text) from public, anon, authenticated;

commit;
