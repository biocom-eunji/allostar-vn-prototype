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
