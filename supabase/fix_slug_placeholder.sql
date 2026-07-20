-- planet/continent slug placeholder(item / item-2 / item-3) → 규칙 slug 교정
-- 실행: Supabase 대시보드 > SQL Editor 에 붙여넣고 Run
-- (anon key로는 RLS에 막혀 앱/REST로 직접 수정 불가 → 대시보드 service 권한으로 실행)

update planets    set slug = 'gaia'             where title = '가이아';
update continents set slug = 'starlight-forest' where title = '별빛 숲';
update continents set slug = 'light-stage'      where title = '빛의 무대';
update continents set slug = 'dewdrop-garden'   where title = '이슬 정원';

-- 확인
-- select title, slug from planets order by order_index;
-- select title, slug from continents order by order_index;
