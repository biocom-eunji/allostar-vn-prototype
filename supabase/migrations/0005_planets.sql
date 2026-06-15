-- 행성(planet) — 대륙의 상위 분류. 계층: 행성 → 대륙 → 챕터 → 스테이지 → 페이지

create table if not exists planets (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  order_index int not null default 0,
  created_at timestamptz not null default now()
);

alter table planets enable row level security;
create policy "public read planets" on planets for select using (true);
create policy "auth write planets" on planets for all to authenticated using (true) with check (true);

-- 대륙에 행성 FK 추가
alter table continents
  add column if not exists planet_id uuid references planets(id) on delete cascade;
create index if not exists idx_continents_planet on continents(planet_id);

-- 행성 시드: 알로스타 / 버닝 / 글로우
insert into planets (slug, title, order_index) values
  ('allostar', '알로스타', 1),
  ('burning', '버닝', 2),
  ('glow', '글로우', 3)
on conflict (slug) do nothing;

-- 기존 대륙(별빛 숲 등)을 알로스타에 배정
update continents
set planet_id = (select id from planets where slug = 'allostar')
where planet_id is null;
