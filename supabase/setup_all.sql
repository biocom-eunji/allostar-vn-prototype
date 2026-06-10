-- ===== 통합 셋업: init → storage → seed (Supabase SQL Editor에 통째로 붙여넣기) =====

-- 알로스타 비주얼 노벨 프로토타입 — 스키마 (§3)
-- 계층: 대륙 → 챕터 → 스테이지 → 페이지

create extension if not exists "pgcrypto";

-- ── 대륙 ──
create table if not exists continents (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  sense_theme text not null default '',
  order_index int not null default 0,
  created_at timestamptz not null default now()
);

-- ── 챕터 ──
create table if not exists chapters (
  id uuid primary key default gen_random_uuid(),
  continent_id uuid not null references continents(id) on delete cascade,
  slug text not null,
  title text not null,
  order_index int not null default 0,
  is_free boolean not null default true,
  created_at timestamptz not null default now()
);

-- ── 스테이지 ──
create table if not exists stages (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references chapters(id) on delete cascade,
  slug text unique not null,
  title text not null,
  order_index int not null default 0,
  mission jsonb,
  created_at timestamptz not null default now()
);

-- ── 페이지 (intro/outro 공용) ──
create table if not exists pages (
  id uuid primary key default gen_random_uuid(),
  stage_id uuid not null references stages(id) on delete cascade,
  phase text not null check (phase in ('intro', 'outro')),
  order_index int not null default 0,
  background_key text not null default '',
  characters jsonb not null default '[]'::jsonb,
  speaker text,
  lines text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_chapters_continent on chapters(continent_id);
create index if not exists idx_stages_chapter on stages(chapter_id);
create index if not exists idx_pages_stage on pages(stage_id);

-- ── RLS ──
-- 유저 앱은 anon 으로 읽기만, 쓰기는 인증된 관리자만(어드민 CMS).
alter table continents enable row level security;
alter table chapters   enable row level security;
alter table stages     enable row level security;
alter table pages      enable row level security;

-- 읽기: 모두 허용 (콘텐츠는 공개)
create policy "public read continents" on continents for select using (true);
create policy "public read chapters"   on chapters   for select using (true);
create policy "public read stages"     on stages     for select using (true);
create policy "public read pages"      on pages      for select using (true);

-- 쓰기: 인증된 사용자(관리자)만
create policy "auth write continents" on continents for all to authenticated using (true) with check (true);
create policy "auth write chapters"   on chapters   for all to authenticated using (true) with check (true);
create policy "auth write stages"     on stages     for all to authenticated using (true) with check (true);
create policy "auth write pages"      on pages      for all to authenticated using (true) with check (true);


-- Storage 버킷 생성 (§3.4) — backgrounds / characters (둘 다 public)

insert into storage.buckets (id, name, public)
values ('backgrounds', 'backgrounds', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('characters', 'characters', true)
on conflict (id) do nothing;

-- public 읽기
create policy "public read backgrounds"
  on storage.objects for select
  using (bucket_id = 'backgrounds');

create policy "public read characters"
  on storage.objects for select
  using (bucket_id = 'characters');

-- 인증된 관리자만 업로드/수정/삭제
create policy "auth manage backgrounds"
  on storage.objects for all to authenticated
  using (bucket_id = 'backgrounds')
  with check (bucket_id = 'backgrounds');

create policy "auth manage characters"
  on storage.objects for all to authenticated
  using (bucket_id = 'characters')
  with check (bucket_id = 'characters');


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
