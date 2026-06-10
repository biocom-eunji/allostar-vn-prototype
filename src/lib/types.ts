// 데이터 모델 — Postgres 스키마와 1:1 대응 (§3)

export type CharacterLayer = {
  asset_key: string // 'char/tori_normal'
  position: 'left' | 'center' | 'right'
  scale: number
  flip: boolean
}

export type Mission = {
  type: string // 'sleep_record' | 'activity_check' | ... (자유 문자열)
  color?: string
  label: string
  cta: string
  mock: boolean
}

export type Page = {
  id: string
  stage_id: string
  phase: 'intro' | 'outro'
  order_index: number
  background_key: string
  characters: CharacterLayer[]
  speaker: string | null // null이면 내레이션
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

export type Chapter = {
  id: string
  continent_id: string
  slug: string
  title: string
  order_index: number
  is_free: boolean
}

export type Continent = {
  id: string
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
}
