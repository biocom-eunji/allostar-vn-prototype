import { supabase, loadAssetVersions } from './supabase'
import type { Chapter, Continent, Page, Planet, Stage, StageBundle } from './types'
import * as seed from './seedData'

// 읽기 전용 데이터 소스. Supabase가 설정돼 있으면 거기서, 아니면 로컬 시드에서 읽는다.

// PostgREST 기본 1000행 제한 회피 — stages/pages 전량을 페이지네이션으로 가져온다.
// (콘텐츠가 1000행을 넘으면 뒤쪽 페이지가 누락돼 대사·화면이 사라진다)
async function fetchAllRows(table: 'stages' | 'pages'): Promise<Record<string, unknown>[]> {
  if (!supabase) return []
  const size = 1000
  const out: Record<string, unknown>[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order('id')
      .range(from, from + size - 1)
    if (error) throw error
    const batch = (data ?? []) as Record<string, unknown>[]
    out.push(...batch)
    if (batch.length < size) break
  }
  return out
}

async function fetchAll(): Promise<{
  planets: Planet[]
  continents: Continent[]
  chapters: Chapter[]
  stages: Stage[]
  pages: Page[]
}> {
  if (!supabase) {
    return {
      planets: seed.planets,
      continents: seed.continents,
      chapters: seed.chapters,
      stages: seed.stages,
      pages: seed.pages,
    }
  }
  await loadAssetVersions() // 이미지 버전 로드(1회 캐시) → 유저앱도 교체 이미지 반영
  const [pl, c, ch] = await Promise.all([
    supabase.from('planets').select('*').order('order_index'),
    supabase.from('continents').select('*').order('order_index'),
    supabase.from('chapters').select('*').order('order_index'),
  ])
  if (pl.error) throw pl.error
  if (c.error) throw c.error
  if (ch.error) throw ch.error
  // 스테이지/페이지는 1000행 초과 가능 → 전량 페이지네이션
  const [stData, pgData] = await Promise.all([fetchAllRows('stages'), fetchAllRows('pages')])
  return {
    planets: (pl.data ?? []) as Planet[],
    continents: (c.data ?? []) as Continent[],
    // opening 컬럼이 아직 없을 수 있으므로 항상 배열로 정규화
    chapters: (ch.data ?? []).map((x) => ({ ...x, opening: x.opening ?? [] })) as Chapter[],
    stages: stData as unknown as Stage[],
    // speaker_is_user / ground_key 컬럼이 없을 수 있으므로 기본값 보정
    pages: pgData.map((x) => ({
      ...x,
      speaker_is_user: x.speaker_is_user ?? false,
      ground_key: x.ground_key ?? '',
    })) as unknown as Page[],
  }
}

// 전체를 order_index 기준으로 평탄화한 스테이지 시퀀스 (행성→대륙→챕터→스테이지)
function flattenStages(
  planets: Planet[],
  continents: Continent[],
  chapters: Chapter[],
  stages: Stage[],
): Stage[] {
  const result: Stage[] = []
  for (const planet of [...planets].sort((a, b) => a.order_index - b.order_index)) {
    const planetConts = continents
      .filter((c) => c.planet_id === planet.id)
      .sort((a, b) => a.order_index - b.order_index)
    for (const cont of planetConts) {
      const contChapters = chapters
        .filter((ch) => ch.continent_id === cont.id)
        .sort((a, b) => a.order_index - b.order_index)
      for (const ch of contChapters) {
        const chStages = stages
          .filter((s) => s.chapter_id === ch.id)
          .sort((a, b) => a.order_index - b.order_index)
        result.push(...chStages)
      }
    }
  }
  return result
}

export async function getFirstStageSlug(): Promise<string | null> {
  const { planets, continents, chapters, stages } = await fetchAll()
  const flat = flattenStages(planets, continents, chapters, stages)
  return flat[0]?.slug ?? null
}

// 스테이지 선택 화면용 아웃라인 (행성 → 대륙 → 챕터 → 스테이지, 순서 정렬)
export type OutlineStage = { slug: string; title: string; hasMission: boolean }
export type OutlineChapter = {
  id: string
  title: string
  isFree: boolean
  hasOpening: boolean
  firstStageSlug: string | null
  stages: OutlineStage[]
}
export type OutlineContinent = {
  id: string
  title: string
  senseTheme: string
  chapters: OutlineChapter[]
}
export type OutlinePlanet = {
  id: string
  title: string
  continents: OutlineContinent[]
}

export async function getStoryOutline(): Promise<OutlinePlanet[]> {
  const { planets, continents, chapters, stages } = await fetchAll()
  const buildContinent = (cont: Continent): OutlineContinent => ({
    id: cont.id,
    title: cont.title,
    senseTheme: cont.sense_theme,
    chapters: chapters
      .filter((ch) => ch.continent_id === cont.id)
      .sort((a, b) => a.order_index - b.order_index)
      .map((ch) => {
        const chStages = stages
          .filter((s) => s.chapter_id === ch.id)
          .sort((a, b) => a.order_index - b.order_index)
        return {
          id: ch.id,
          title: ch.title,
          isFree: ch.is_free,
          hasOpening: (ch.opening ?? []).length > 0,
          firstStageSlug: chStages[0]?.slug ?? null,
          stages: chStages.map((s) => ({
            slug: s.slug,
            title: s.title,
            hasMission: !!s.mission,
          })),
        }
      }),
  })
  return [...planets]
    .sort((a, b) => a.order_index - b.order_index)
    .map((planet) => ({
      id: planet.id,
      title: planet.title,
      continents: continents
        .filter((c) => c.planet_id === planet.id)
        .sort((a, b) => a.order_index - b.order_index)
        .map(buildContinent),
    }))
}

export async function getStageBundle(stageSlug: string): Promise<StageBundle | null> {
  const { planets, continents, chapters, stages, pages } = await fetchAll()
  const stage = stages.find((s) => s.slug === stageSlug)
  if (!stage) return null
  const chapter = chapters.find((ch) => ch.id === stage.chapter_id)
  if (!chapter) return null
  const continent = continents.find((c) => c.id === chapter.continent_id)
  if (!continent) return null

  const stagePages = pages
    .filter((p) => p.stage_id === stage.id)
    .sort((a, b) => {
      if (a.phase !== b.phase) return a.phase === 'intro' ? -1 : 1
      return a.order_index - b.order_index
    })

  // 다음 스테이지: 전역 평탄 시퀀스에서 현재 다음
  const flat = flattenStages(planets, continents, chapters, stages)
  const idx = flat.findIndex((s) => s.id === stage.id)
  const next = idx >= 0 ? flat[idx + 1] ?? null : null

  // 다음 스테이지가 '다른 챕터'이고 그 챕터에 오프닝이 있으면 → 오프닝 먼저
  let nextChapterOpeningId: string | null = null
  if (next && next.chapter_id !== stage.chapter_id) {
    const nextChapter = chapters.find((ch) => ch.id === next.chapter_id)
    if (nextChapter && (nextChapter.opening ?? []).length > 0) {
      nextChapterOpeningId = nextChapter.id
    }
  }

  return {
    continent,
    chapter,
    stage,
    pages: stagePages,
    nextStageSlug: next?.slug ?? null,
    nextStageTitle: next?.title ?? null,
    nextChapterOpeningId,
  }
}

// 챕터 오프닝 재생용 데이터
export type ChapterOpeningData = {
  chapterId: string
  chapterTitle: string
  continentTitle: string
  opening: { background_key: string; text: string }[]
  firstStageSlug: string | null
}

export async function getChapterOpening(chapterId: string): Promise<ChapterOpeningData | null> {
  const { continents, chapters, stages } = await fetchAll()
  const chapter = chapters.find((ch) => ch.id === chapterId)
  if (!chapter) return null
  const continent = continents.find((c) => c.id === chapter.continent_id)
  const firstStage = stages
    .filter((s) => s.chapter_id === chapter.id)
    .sort((a, b) => a.order_index - b.order_index)[0]
  return {
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    continentTitle: continent?.title ?? '',
    opening: chapter.opening ?? [],
    firstStageSlug: firstStage?.slug ?? null,
  }
}
