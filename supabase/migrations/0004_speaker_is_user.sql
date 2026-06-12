-- 화자가 사용자(주인공)인지 표시. true면 유저앱에서 대사를 노란색으로 렌더.
-- (빈 화자=내레이션, 화자 있음=흰색, 사용자=노란색)

alter table pages
  add column if not exists speaker_is_user boolean not null default false;
