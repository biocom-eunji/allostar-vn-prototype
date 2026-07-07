import { supabase } from './supabase'
import type { Chapter, Continent, Page, Planet, Stage } from './types'

// Supabase/Postgrest 에러는 Error 인스턴스가 아니라 {message,details,hint,code} 객체다.
// String()하면 "[object Object]"가 되므로 사람이 읽을 수 있게 직렬화한다.
export function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message
  if (e && typeof e === 'object') {
    const o = e as Record<string, unknown>
    const parts = [o.message, o.details, o.hint, o.code ? `(${o.code})` : '']
      .filter(Boolean)
      .map(String)
    if (parts.length) return parts.join(' · ')
    try {
      return JSON.stringify(e)
    } catch {
      return String(e)
    }
  }
  return String(e)
}

// 어드민 쓰기 API — Supabase 필수. 미설정 시 명확히 에러.
function db() {
  if (!supabase) {
    throw new Error('Supabase가 설정되지 않았습니다. .env에 URL/anon key를 넣으세요.')
  }
  return supabase
}

// ── 조회 ──
export async function listPlanets(): Promise<Planet[]> {
  const { data, error } = await db().from('planets').select('*').order('order_index')
  if (error) throw error
  return (data ?? []) as Planet[]
}

export async function listContinents(planetId?: string): Promise<Continent[]> {
  let q = db().from('continents').select('*').order('order_index')
  if (planetId) q = q.eq('planet_id', planetId)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []) as Continent[]
}

export async function listChapters(continentId: string): Promise<Chapter[]> {
  const { data, error } = await db()
    .from('chapters')
    .select('*')
    .eq('continent_id', continentId)
    .order('order_index')
  if (error) throw error
  return (data ?? []) as Chapter[]
}

export async function listStages(chapterId: string): Promise<Stage[]> {
  const { data, error } = await db()
    .from('stages')
    .select('*')
    .eq('chapter_id', chapterId)
    .order('order_index')
  if (error) throw error
  return (data ?? []) as Stage[]
}

export async function listPages(stageId: string): Promise<Page[]> {
  const { data, error } = await db()
    .from('pages')
    .select('*')
    .eq('stage_id', stageId)
    .order('phase')
    .order('order_index')
  if (error) throw error
  return (data ?? []) as Page[]
}

// ── 생성/수정/삭제 ──
export async function upsertPlanet(p: Partial<Planet>): Promise<Planet> {
  const { data, error } = await db().from('planets').upsert(p).select().single()
  if (error) throw error
  return data as Planet
}
export async function deletePlanet(id: string) {
  const { error } = await db().from('planets').delete().eq('id', id)
  if (error) throw error
}

export async function upsertContinent(c: Partial<Continent>): Promise<Continent> {
  const { data, error } = await db().from('continents').upsert(c).select().single()
  if (error) throw error
  return data as Continent
}
export async function deleteContinent(id: string) {
  const { error } = await db().from('continents').delete().eq('id', id)
  if (error) throw error
}

export async function upsertChapter(c: Partial<Chapter>): Promise<Chapter> {
  const { data, error } = await db().from('chapters').upsert(c).select().single()
  if (error) throw error
  return data as Chapter
}

// 일부 컬럼만 업데이트 (순서변경 등 — upsert와 달리 NOT NULL 컬럼 불필요)
export async function updateStage(id: string, patch: Partial<Stage>): Promise<void> {
  const { error } = await db().from('stages').update(patch).eq('id', id)
  if (error) throw error
}
export async function updateChapter(id: string, patch: Partial<Chapter>): Promise<void> {
  const { error } = await db().from('chapters').update(patch).eq('id', id)
  if (error) throw error
}

// 챕터 오프닝(슬라이드 배열)만 업데이트
export async function updateChapterOpening(
  chapterId: string,
  opening: import('./types').OpeningSlide[],
): Promise<void> {
  const { error } = await db().from('chapters').update({ opening }).eq('id', chapterId)
  if (error) throw error
}
export async function deleteChapter(id: string) {
  const { error } = await db().from('chapters').delete().eq('id', id)
  if (error) throw error
}

export async function upsertStage(s: Partial<Stage>): Promise<Stage> {
  const { data, error } = await db().from('stages').upsert(s).select().single()
  if (error) throw error
  return data as Stage
}
export async function deleteStage(id: string) {
  const { error } = await db().from('stages').delete().eq('id', id)
  if (error) throw error
}

// 페이지 전체 교체 (스테이지 편집 저장 시): 기존 삭제 → 재삽입
export async function replacePages(stageId: string, pages: Partial<Page>[]): Promise<void> {
  const client = db()
  const { error: delErr } = await client.from('pages').delete().eq('stage_id', stageId)
  if (delErr) throw delErr
  if (pages.length === 0) return
  // id 는 절대 보내지 않는다(빼야 PK 기본값 gen_random_uuid()가 적용됨).
  const rows = pages.map((p) => ({
    stage_id: stageId,
    phase: p.phase,
    order_index: p.order_index ?? 0,
    background_key: p.background_key ?? '',
    ground_key: p.ground_key ?? '',
    characters: p.characters ?? [],
    speaker: p.speaker ?? null,
    speaker_is_user: p.speaker_is_user ?? false,
    lines: p.lines ?? [],
  }))
  const { error } = await client.from('pages').insert(rows)
  if (error) throw error
}

// ── Storage ──
export async function listStorageKeys(bucket: 'backgrounds' | 'characters'): Promise<string[]> {
  const client = db()
  // 루트 + 한 단계 폴더(bg/, char/) 정도만 평탄 조회
  const acc: string[] = []
  async function walk(prefix: string) {
    const { data, error } = await client.storage.from(bucket).list(prefix, { limit: 1000 })
    if (error) throw error
    for (const item of data ?? []) {
      const path = prefix ? `${prefix}/${item.name}` : item.name
      if (item.id === null) {
        await walk(path) // 폴더
      } else {
        acc.push(path)
      }
    }
  }
  await walk('')
  return acc
}

export async function uploadAsset(
  bucket: 'backgrounds' | 'characters',
  key: string,
  file: File,
): Promise<string> {
  // cacheControl '0' → 같은 키로 덮어써도 새 이미지가 즉시 반영되도록 캐시 최소화
  const { error } = await db()
    .storage.from(bucket)
    .upload(key, file, { upsert: true, cacheControl: '0' })
  if (error) throw error
  return key
}

export async function deleteAsset(
  bucket: 'backgrounds' | 'characters',
  key: string,
): Promise<void> {
  const { error } = await db().storage.from(bucket).remove([key])
  if (error) throw error
}

// 배경 버킷 폴더 평탄화: bg/ch*/<파일> → bg/<파일> 로 이동 + 모든 DB 키 갱신.
// (opening_10~12가 ch2·ch3 중복 → ch3 것을 opening_15~17로 리네임해 충돌 회피)
// 로그인된 어드민 세션 권한으로 스토리지 이동/DB 수정을 수행한다.
export async function flattenBackgrounds(
  onProgress?: (msg: string) => void,
): Promise<{ moved: number; moveFail: number; pages: number; chapters: number }> {
  const client = db()
  const BUCKET = 'backgrounds' as const
  const log = (m: string) => onProgress?.(m)

  const targetKey = (src: string): string => {
    const parts = src.split('/')
    if (parts.length <= 2) return src // bg/gaia.png 등 루트 파일은 유지
    let base = parts[parts.length - 1]
    if (parts[1] === 'ch3') {
      const m = base.match(/^opening_(\d+)\.png$/i)
      if (m && ['10', '11', '12'].includes(m[1])) base = `opening_${Number(m[1]) + 5}.png`
    }
    return `bg/${base}`
  }

  const files = await listStorageKeys(BUCKET)
  const moves = files.map((f) => [f, targetKey(f)] as const).filter(([a, b]) => a !== b)
  const targets = moves.map((m) => m[1])
  const dup = [...new Set(targets.filter((t, i) => targets.indexOf(t) !== i))]
  if (dup.length) throw new Error('타깃 키 충돌 — 중단: ' + dup.join(', '))
  const keymap = new Map<string, string>(moves)

  // 1) 스토리지 이동
  let moved = 0
  let moveFail = 0
  for (const [from, to] of moves) {
    const { error } = await client.storage.from(BUCKET).move(from, to)
    if (error) {
      moveFail++
      log(`⚠ ${from} → ${to}: ${error.message}`)
    } else {
      moved++
      log(`✓ ${from} → ${to}`)
    }
  }

  // 2) pages 키 갱신
  const { data: pages, error: pe } = await client
    .from('pages')
    .select('id,background_key,ground_key')
  if (pe) throw pe
  let pageCount = 0
  for (const p of pages ?? []) {
    const nb = keymap.get(p.background_key as string) ?? (p.background_key as string)
    const ng = keymap.get(p.ground_key as string) ?? (p.ground_key as string)
    if (nb !== p.background_key || ng !== p.ground_key) {
      const { error } = await client
        .from('pages')
        .update({ background_key: nb, ground_key: ng })
        .eq('id', p.id)
      if (error) throw error
      pageCount++
    }
  }

  // 3) chapters.opening 키 갱신
  const { data: chapters, error: ce } = await client.from('chapters').select('id,opening')
  if (ce) throw ce
  let chapterCount = 0
  for (const ch of chapters ?? []) {
    const op = ch.opening as { background_key?: string }[] | null
    if (!Array.isArray(op) || op.length === 0) continue
    let changed = false
    const nop = op.map((s) => {
      const nk = s.background_key ? keymap.get(s.background_key) : undefined
      if (nk && nk !== s.background_key) {
        changed = true
        return { ...s, background_key: nk }
      }
      return s
    })
    if (changed) {
      const { error } = await client.from('chapters').update({ opening: nop }).eq('id', ch.id)
      if (error) throw error
      chapterCount++
    }
  }

  return { moved, moveFail, pages: pageCount, chapters: chapterCount }
}

// 콘텐츠에서 실제 사용 중인 이미지 키 집합 (페이지 배경/캐릭터 + 챕터 오프닝 배경)
export async function getUsedAssetKeys(): Promise<Set<string>> {
  const client = db()
  const [pg, ch] = await Promise.all([
    client.from('pages').select('background_key,ground_key,characters'),
    client.from('chapters').select('opening'),
  ])
  if (pg.error) throw pg.error
  if (ch.error) throw ch.error
  const used = new Set<string>()
  for (const p of pg.data ?? []) {
    if (p.background_key) used.add(p.background_key as string)
    if (p.ground_key) used.add(p.ground_key as string)
    for (const c of (p.characters ?? []) as { asset_key?: string }[]) {
      if (c?.asset_key) used.add(c.asset_key)
    }
  }
  for (const c of ch.data ?? []) {
    for (const s of (c.opening ?? []) as { background_key?: string }[]) {
      if (s?.background_key) used.add(s.background_key)
    }
  }
  return used
}
