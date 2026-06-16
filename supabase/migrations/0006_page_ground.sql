-- 페이지 대지(바닥) 이미지 키. backgrounds 버킷의 키를 참조(빈값이면 대지 없음).
alter table pages
  add column if not exists ground_key text not null default '';
