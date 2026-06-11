-- 챕터 오프닝 (웹툰식 이미지 + 나래이션 슬라이드 배열)
-- opening: [{ "background_key": "bg/...", "text": "나래이션" }, ...]

alter table chapters
  add column if not exists opening jsonb not null default '[]'::jsonb;

-- Ch.1 별빛 숲 입구 오프닝 시드 (이미 채워져 있으면 유지하려면 이 update는 건너뛰세요)
update chapters
set opening = '[
  {"background_key":"bg/ashen_hill","text":"오래전, 알로스타의 하늘에서 별이 색을 잃었다."},
  {"background_key":"bg/ashen_hill_indigo","text":"세상은 잿빛으로 잠겼고, 사람들은 색의 이름조차 잊어갔다."},
  {"background_key":"bg/ashen_hill_bloom","text":"그러나 어딘가에, 잃어버린 색을 줍는 여행자가 있다고 했다. — 이제, 그 여정이 시작된다."}
]'::jsonb
where slug = 'ch1-forest-entrance'
  and (opening is null or opening = '[]'::jsonb);
