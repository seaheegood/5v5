-- =====================================================================
-- 2026-12 업데이트: 진영 선택 (코인 토스 → 이긴 팀이 블루/레드 선택)
-- 운영 중인 DB 에 이 파일만 실행하면 된다 (Neon SQL Editor). 여러 번 실행해도 안전.
-- 컬럼 추가만 한다. 기존 데이터는 그대로이고, 지금 배포된 앱도 실행 후 그대로 동작한다.
-- (처음 설치하는 DB 는 db/schema.sql 하나로 충분, 이 파일 불필요)
-- =====================================================================

-- 코인 토스에서 이긴 팀(진영 선택권), 블루 진영으로 가는 팀. 값: blue = 1팀, red = 2팀. null 이면 아직
alter table public.match_settings add column if not exists coin_winner text
  check (coin_winner in ('blue', 'red'));
alter table public.match_settings add column if not exists blue_side_team text
  check (blue_side_team in ('blue', 'red'));

-- 확인용
select count(*) as 진영_새컬럼_2개
from information_schema.columns
where table_name = 'match_settings' and column_name in ('coin_winner', 'blue_side_team');
