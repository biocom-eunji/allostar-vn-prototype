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
