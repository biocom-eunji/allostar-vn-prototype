-- 시드 데이터 (§6) — src/lib/seedData.ts 와 동일 콘텐츠.
-- slug 기준 upsert 로 재실행 안전.

-- ── 대륙 ──
insert into continents (slug, title, sense_theme, order_index)
values ('starlight-forest', '별빛 숲', '색', 1)
on conflict (slug) do update
  set title = excluded.title, sense_theme = excluded.sense_theme, order_index = excluded.order_index;

-- ── 챕터 ──
insert into chapters (continent_id, slug, title, order_index, is_free)
select c.id, 'ch1-forest-entrance', 'Ch.1 별빛 숲 입구', 1, true
from continents c where c.slug = 'starlight-forest'
on conflict do nothing;

-- ── 스테이지 1-1 ──
insert into stages (chapter_id, slug, title, order_index, mission)
select ch.id, '1-1-indigo-sleep', '1-1 잠의 남빛', 1,
  '{"type":"sleep_record","color":"남빛","label":"어젯밤의 남빛을 줍자 — 잠을 기록해줘","cta":"기록하기","mock":true}'::jsonb
from chapters ch where ch.slug = 'ch1-forest-entrance'
on conflict (slug) do update set mission = excluded.mission, title = excluded.title;

-- ── 스테이지 1-2 (연결 검증용 placeholder) ──
insert into stages (chapter_id, slug, title, order_index, mission)
select ch.id, '1-2-placeholder', '1-2 (준비 중)', 2,
  '{"type":"content_browse","label":"다음 이야기는 곧 추가됩니다","cta":"둘러보기","mock":true}'::jsonb
from chapters ch where ch.slug = 'ch1-forest-entrance'
on conflict (slug) do update set mission = excluded.mission, title = excluded.title;

-- ── 페이지: 기존 1-1 / 1-2 페이지 정리 후 재삽입 ──
delete from pages where stage_id in (
  select id from stages where slug in ('1-1-indigo-sleep', '1-2-placeholder')
);

-- 1-1 intro (4페이지)
insert into pages (stage_id, phase, order_index, background_key, characters, speaker, lines)
select s.id, 'intro', 1, 'bg/ashen_hill', '[]'::jsonb, null,
  array['알로스타의 아침은 색이 없다.','토리는 언덕 꼭대기에서 거대한 보석을 캐겠다며 땅만 파고 있다.']
from stages s where s.slug = '1-1-indigo-sleep';

insert into pages (stage_id, phase, order_index, background_key, characters, speaker, lines)
select s.id, 'intro', 2, 'bg/ashen_hill',
  '[{"asset_key":"char/tori_normal","position":"left","scale":1.0,"flip":false}]'::jsonb, '토리',
  array['이런 걸 잔뜩 모아야 별이 다시 빛난다고!','그때 여행자의 발끝에, 아주 작고 흐린 무언가가 밟힌다. 손바닥만 한 남빛 조각이다.']
from stages s where s.slug = '1-1-indigo-sleep';

insert into pages (stage_id, phase, order_index, background_key, characters, speaker, lines)
select s.id, 'intro', 3, 'bg/ashen_hill_indigo', '[]'::jsonb, null,
  array['잿빛 세상에서 처음 보는 색.','만지자 어젯밤의 고요함이, 깊이 잠들었던 느낌이 손끝으로 번진다.']
from stages s where s.slug = '1-1-indigo-sleep';

insert into pages (stage_id, phase, order_index, background_key, characters, speaker, lines)
select s.id, 'intro', 4, 'bg/ashen_hill_indigo',
  '[{"asset_key":"char/tori_normal","position":"left","scale":1.0,"flip":false}]'::jsonb, '토리',
  array['그런 쪼끄만 거 주워서 뭐 해. 보석을 찾아야지.','하지만 남빛 조각은 손 안에서 점점 또렷해진다. 알이 그 빛을 향해 아주 살짝 기울어진다.']
from stages s where s.slug = '1-1-indigo-sleep';

-- 1-1 outro (1페이지)
insert into pages (stage_id, phase, order_index, background_key, characters, speaker, lines)
select s.id, 'outro', 1, 'bg/ashen_hill_bloom', '[]'::jsonb, null,
  array[
    '남빛이 손을 떠나 발밑 잿빛 풀에 스민다. 풀 한 포기가 푸르게 물든다.',
    '알이 처음으로 미세하게 진동한다.',
    '그런데 풀이 물든 자리 너머, 무언가 주홍빛이 깜빡이다 사라진다 — 저건 또 무슨 색이지?'
  ]
from stages s where s.slug = '1-1-indigo-sleep';

-- 1-2 placeholder 페이지
insert into pages (stage_id, phase, order_index, background_key, characters, speaker, lines)
select s.id, 'intro', 1, 'bg/ashen_hill_bloom', '[]'::jsonb, null,
  array['다음 색을 찾는 여정은 곧 이어집니다…']
from stages s where s.slug = '1-2-placeholder';

insert into pages (stage_id, phase, order_index, background_key, characters, speaker, lines)
select s.id, 'outro', 1, 'bg/ashen_hill_bloom', '[]'::jsonb, null,
  array['(준비 중)']
from stages s where s.slug = '1-2-placeholder';
