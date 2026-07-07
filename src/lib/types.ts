// 데이터 모델 — Postgres 스키마와 1:1 대응 (§3)

export type CharacterLayer = {
  asset_key: string // 'char/tori_normal'
  position: 'left' | 'center' | 'right'
  scale: number
  flip: boolean
}

export type Mission = {
  type: string // 'sleep_record' | 'activity_check' | 'boss_challenge' | ... (자유 문자열)
  color?: string
  label: string
  cta: string
  mock: boolean
  // ── 보스전(type='boss_challenge') 전용 (선택) ──
  clearRate?: number // 클리어 확률 0~100 (고정 %). 미지정 시 100
  successText?: string // 클리어 시 문구
  failText?: string // 실패 시 문구
}

export type Page = {
  id: string
  stage_id: string
  phase: 'intro' | 'outro'
  order_index: number
  background_key: string
  ground_key: string // 대지(바닥) 이미지 키. 빈값이면 대지 없음 (backgrounds 버킷 공용)
  characters: CharacterLayer[]
  speaker: string | null // null/빈값이면 내레이션
  speaker_is_user: boolean // 화자가 사용자(주인공)면 true → 대사 노란색
  lines: string[]
}

export type Stage = {
  id: string
  chapter_id: string
  slug: string
  title: string
  order_index: number
  mission: Mission | null
}

// 챕터 오프닝 슬라이드 (웹툰식 — 이미지 1장 + 나래이션, 탭으로 전환)
export type OpeningSlide = {
  background_key: string
  text: string
}

export type Chapter = {
  id: string
  continent_id: string
  slug: string
  title: string
  order_index: number
  is_free: boolean
  opening: OpeningSlide[] // 빈 배열이면 오프닝 없음
}

// 행성 — 대륙의 상위 분류 (알로스타 / 버닝 / 글로우 ...)
export type Planet = {
  id: string
  slug: string
  title: string
  order_index: number
}

export type Continent = {
  id: string
  planet_id: string
  slug: string
  title: string
  sense_theme: string
  order_index: number
}

// 엔진이 한 스테이지를 재생할 때 필요한 모든 것
export type StageBundle = {
  continent: Continent
  chapter: Chapter
  stage: Stage
  pages: Page[] // phase + order_index 정렬됨
  nextStageSlug: string | null // 다음 스테이지 slug (없으면 대륙/스토리 끝)
  nextStageTitle: string | null
  // 다음 스테이지가 '다른 챕터의 첫 스테이지'이고 그 챕터에 오프닝이 있으면 그 챕터 id
  nextChapterOpeningId: string | null
}
