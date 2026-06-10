import { supabase } from './supabase'
import type { Chapter, Continent, Page, Stage, StageBundle } from './types'
import * as seed from './seedData'

// 읽기 전용 데이터 소스. Supabase가 설정돼 있으면 거기서, 아니면 로컬 시드에서 읽는다.

async function fetchAll(): Promise<{
  continents: Continent[]
  chapters: Chapter[]
  stages: Stage[]
  pages: Page[]
}> {
  if (!supabase) {
    return {
      continents: seed.continents,
      chapters: seed.chapters,
      stages: seed.stages,
      pages: seed.pages,
    }
  }
  const [c, ch, st, pg] = await Promise.all([
    supabase.from('continents').select('*').order('order_index'),
    supabase.from('chapters').select('*').order('order_index'),
    supabase.from('stages').select('*').order('order_index'),
    supabase.from('pages').select('*').order('phase').order('order_index'),
  ])
  if (c.error) throw c.error
  if (ch.error) throw ch.error
  if (st.error) throw st.error
  if (pg.error) throw pg.error
  return {
    continents: (c.data ?? []) as Continent[],
    chapters: (ch.data ?? []) as Chapter[],
    stages: (st.data ?? []) as Stage[],
    pages: (pg.data ?? []) as Page[],
  }
}

// 전체를 order_index 기준으로 평탄화한 스테이지 시퀀스 (대륙→챕터→스테이지)
function flattenStages(
  continents: Continent[],
  chapters: Chapter[],
  stages: Stage[],
): Stage[] {
  const result: Stage[] = []
  for (const cont of [...continents].sort((a, b) => a.order_index - b.order_index)) {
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
  return result
}

export async function getFirstStageSlug(): Promise<string | null> {
  const { continents, chapters, stages } = await fetchAll()
  const flat = flattenStages(continents, chapters, stages)
  return flat[0]?.slug ?? null
}

export async function getStageBundle(stageSlug: string): Promise<StageBundle | null> {
  const { continents, chapters, stages, pages } = await fetchAll()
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
  const flat = flattenStages(continents, chapters, stages)
  const idx = flat.findIndex((s) => s.id === stage.id)
  const next = idx >= 0 ? flat[idx + 1] ?? null : null

  return {
    continent,
    chapter,
    stage,
    pages: stagePages,
    nextStageSlug: next?.slug ?? null,
    nextStageTitle: next?.title ?? null,
  }
}
