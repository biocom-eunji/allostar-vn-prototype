import * as XLSX from 'xlsx-js-style'
import { supabase } from '../lib/supabase'
import type { CharacterLayer, Mission, Page } from '../lib/types'
import {
  replacePages,
  updateChapter,
  updateChapterOpening,
  upsertChapter,
  upsertContinent,
  upsertPlanet,
  upsertStage,
} from '../lib/adminApi'


type ParsedPage = {
  phase: 'intro' | 'outro'
  order_index: number
  background_key: string
  ground_key: string
  characters: CharacterLayer[]
  speaker: string | null
  speaker_is_user: boolean
  lines: string[]
}
export type ParsedStage = {
  planetTitle: string
  continentTitle: string
  chapterTitle: string
  stageTitle: string
  slug: string
  stageOrder: number
  mission: Mission | null
  pages: ParsedPage[]
}
export type ParsedOpening = {
  planetTitle: string
  continentTitle: string
  chapterTitle: string
  slides: { background_key: string; text: string }[]
}
export type ImportSummary = {
  planetsCreated: number
  continentsCreated: number
  chaptersCreated: number
  stagesCreated: number
  stagesUpdated: number
  pagesWritten: number
  openingsUpdated: number
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}
function num(v: unknown, fallback: number): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}
function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  )
}
// 제목 매칭 정규화 — 앞뒤/중복 공백·대소문자 차이로 중복 생성되지 않도록
function norm(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase()
}

// 미션 type 정규화 — 콤보 구분자를 줄바꿈으로 통일.
// Notion은 쉼표로 쓴다("meal_record, diet_survey"). 앱/DB는 줄바꿈 기준으로 콤보를 쪼개므로
// 쉼표를 그대로 넣으면 정의되지 않은 단일 미션이 되어 표시·판정이 깨진다.
function normMissionType(raw: string): string {
  return raw
    .split(/[\n,]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .join('\n')
}

// 체크박스 참값 — 엑셀('Y'/'Yes'), Notion CSV('Yes'), Notion API/MCP('__YES__') 모두 수용
const TRUTHY = ['y', 'yes', 'true', 'o', '1', '__yes__', '사용자', '주인공']

// 챕터 제목의 'Ch.N' 숫자를 순서로 사용 (예: 'Ch.1 첫 무대' → 1). 없으면 null(뒤에 붙임).
// → 챕터를 나중에 올려도 order_index가 제목 번호와 자동 정렬되게 한다.
function chapterOrderFromTitle(title: string): number | null {
  const m = title.match(/ch\.?\s*(\d+)/i)
  return m ? Number(m[1]) : null
}

// PostgREST 기본 1000행 제한 회피 — stages 전량을 페이지네이션으로 조회.
// (스테이지가 1000을 넘으면 매칭 누락 → 기존 스테이지가 중복 생성되는 사고 방지)
async function fetchAllStageRows(cols: string): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = []
  const size = 1000
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase!
      .from('stages')
      .select(cols)
      .order('id')
      .range(from, from + size - 1)
    if (error) throw error
    const batch = (data ?? []) as unknown as Record<string, unknown>[]
    out.push(...batch)
    if (batch.length < size) break
  }
  return out
}

// ── 파싱: 엑셀 → ParsedStage[] + ParsedOpening[] (DB 쓰기 없음) ──
export async function parseStoryExcel(
  file: File,
): Promise<{
  stages: ParsedStage[]
  openings: ParsedOpening[]
  totalPages: number
  totalSlides: number
}> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const wsName = wb.SheetNames[0]
  const ws = wb.Sheets[wsName]
  if (!ws) throw new Error('시트를 찾을 수 없습니다.')

  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' })
  if (aoa.length < 2) throw new Error('데이터 행이 없습니다(헤더만 있거나 빈 파일).')
  return parseAoa(aoa)
}

// Notion 「대사 스크립트(스테이지별)」 행(속성명→값) → 공통 파서 입력으로 변환.
// 헤더가 Notion 컬럼명이라도 parseAoa의 별칭 매핑이 그대로 처리한다.
export function parseNotionRows(rows: Record<string, unknown>[]): ReturnType<typeof parseAoa> {
  if (!rows.length) throw new Error('Notion에서 가져온 행이 없습니다.')
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))))
  const aoa: unknown[][] = [cols, ...rows.map((r) => cols.map((c) => r[c] ?? ''))]
  return parseAoa(aoa)
}

// 행 배열(0행=헤더) → ParsedStage/ParsedOpening. 엑셀·Notion 공통 파서.
export function parseAoa(aoa: unknown[][]): {
  stages: ParsedStage[]
  openings: ParsedOpening[]
  totalPages: number
  totalSlides: number
} {
  // 헤더를 '컬럼명'으로 인식.
  // Notion 「대사 스크립트(스테이지별)」 컬럼명이 정본이고, 구(舊) 엑셀 양식도 별칭으로 계속 허용한다.
  // (앞 이름부터 순서대로 찾아 첫 매칭 사용 → Notion CSV / 기존 엑셀 둘 다 그대로 업로드 가능)
  const header = aoa[0].map((c) => str(c))
  const at = (...names: string[]) => {
    for (const n of names) {
      const i = header.indexOf(n)
      if (i >= 0) return i
    }
    return -1
  }
  const C = {
    planet: at('행성'),
    continent: at('대륙'),
    chapter: at('챕터'),
    stageTitle: at('스테이지명', '스테이지 한글명'),
    slug: at('slug', '스테이지 영어명'),
    stageOrder: at('순서'),
    phase: at('구간'),
    pageOrder: at('페이지순서', '페이지 순서'),
    speaker: at('화자'),
    lines: at('대사'),
    bg: at('배경이미지', '배경 이미지명'),
    left: at('좌이미지', '왼쪽 이미지명'),
    center: at('중이미지', '가운데 이미지명'),
    right: at('우이미지', '오른쪽 이미지명'),
    mType: at('미션type', '미션 type'),
    mColor: at('미션color', '미션 color'),
    mLabel: at('미션label', '미션 label'),
    mCta: at('미션cta', '미션 cta'),
    userLine: at('사용자대사'),
    ground: at('대지이미지', '대지 이미지명'),
    mClearRate: at('보스클리어확률', '보스 클리어확률'),
    mSuccess: at('보스성공문구', '보스 성공문구'),
    mFail: at('보스실패문구', '보스 실패문구'),
  }
  // 필수 컬럼만 있으면 OK (대륙/챕터/slug/구간/대사)
  if (C.continent < 0 || C.chapter < 0 || C.slug < 0 || C.phase < 0 || C.lines < 0) {
    throw new Error(
      '양식이 올바르지 않습니다. 대륙/챕터/slug(스테이지 영어명)/구간/대사 컬럼이 필요합니다.',
    )
  }

  // 비어있지 않은 데이터 행만
  const body = aoa.slice(1).filter((r) => r.some((c) => str(c) !== ''))

  // 오프닝 행(구간='오프닝')과 스테이지 행 분리
  const stageRows = body.filter((r) => str(r[C.phase]) !== '오프닝')

  // 오프닝 소속 챕터 = 파일에서 바로 뒤따르는 스테이지 행의 (행성/대륙/챕터).
  // 내보내기는 각 챕터의 [오프닝 행들] 다음에 [그 챕터 스테이지 행들]을 놓으므로,
  // 오프닝 행의 '챕터' 칸이 스테이지와 달라도 정확히 그 챕터에 귀속된다.
  function owningChapter(fromIdx: number) {
    for (let i = fromIdx + 1; i < body.length; i++) {
      if (str(body[i][C.phase]) !== '오프닝') {
        return {
          planet: str(body[i][C.planet]) || '알로스타',
          continent: str(body[i][C.continent]),
          chapter: str(body[i][C.chapter]),
        }
      }
    }
    const r = body[fromIdx]
    return {
      planet: str(r[C.planet]) || '알로스타',
      continent: str(r[C.continent]),
      chapter: str(r[C.chapter]),
    }
  }
  const openOrder: string[] = []
  const openGroups = new Map<
    string,
    { planet: string; continent: string; chapter: string; rows: unknown[][] }
  >()
  body.forEach((r, idx) => {
    if (str(r[C.phase]) !== '오프닝') return
    const own = owningChapter(idx)
    const key = `${own.planet} ${own.continent} ${own.chapter}`
    if (!openGroups.has(key)) {
      openGroups.set(key, { ...own, rows: [] })
      openOrder.push(key)
    }
    openGroups.get(key)!.rows.push(r)
  })
  const openings: ParsedOpening[] = []
  let totalSlides = 0
  for (const key of openOrder) {
    const g = openGroups.get(key)!
    if (!g.continent || !g.chapter) {
      throw new Error('오프닝의 소속 대륙/챕터를 결정할 수 없습니다.')
    }
    const slides = g.rows
      .slice()
      .sort((a, b) => num(a[C.pageOrder], 0) - num(b[C.pageOrder], 0))
      .map((r) => ({ background_key: str(r[C.bg]), text: str(r[C.lines]) }))
      .filter((s) => s.background_key || s.text)
    totalSlides += slides.length
    openings.push({
      planetTitle: g.planet,
      continentTitle: g.continent,
      chapterTitle: g.chapter,
      slides,
    })
  }

  // 스테이지: slug 기준 그룹핑 (등장 순서 유지)
  const order: string[] = []
  const groups = new Map<string, unknown[][]>()
  for (const r of stageRows) {
    const slug = str(r[C.slug])
    if (!slug) {
      throw new Error(
        'slug 빈 행이 있습니다(오프닝 외 모든 행엔 스테이지 영어명이 필요).',
      )
    }
    if (!groups.has(slug)) {
      groups.set(slug, [])
      order.push(slug)
    }
    groups.get(slug)!.push(r)
  }

  const stages: ParsedStage[] = []
  let totalPages = 0
  for (const slug of order) {
    const rows = groups.get(slug)!
    const first = rows[0]
    const planetTitle = str(first[C.planet]) || '알로스타'
    const continentTitle = str(first[C.continent])
    const chapterTitle = str(first[C.chapter])
    if (!planetTitle || !continentTitle || !chapterTitle) {
      throw new Error(`'${slug}' 행에 행성/대륙/챕터 이름이 비어있습니다.`)
    }

    // 미션: 그 스테이지 행들 중 미션 값이 하나라도 있으면 구성, 없으면 null
    const mType = normMissionType(str(first[C.mType])) // 쉼표 콤보 → 줄바꿈
    const mColor = str(first[C.mColor])
    const mLabel = str(first[C.mLabel])
    const mCta = str(first[C.mCta])
    // 보스 전용 필드 — first가 아니라 스테이지 행 중 값이 있는 행에서 읽는다(행 순서 무관).
    // 보스 3컬럼이 진입p1이 아닌 대사 행에 있어도 누락 없이 반영된다.
    // (컬럼이 없으면 at()가 -1 → C.m*가 undefined 인덱스 접근으로 '' 처리)
    const bossRow = (C.mClearRate >= 0 && rows.find((r) => str(r[C.mClearRate]))) || first
    const mClearRaw = C.mClearRate >= 0 ? str(bossRow[C.mClearRate]) : ''
    const mSuccess = C.mSuccess >= 0 ? str(bossRow[C.mSuccess]) : ''
    const mFail = C.mFail >= 0 ? str(bossRow[C.mFail]) : ''
    const isBoss = mType.split('\n').some((t) => t.trim() === 'boss_challenge')
    const mission: Mission | null =
      mType || mLabel || mCta || mColor
        ? {
            type: mType || 'content_browse',
            ...(mColor ? { color: mColor } : {}),
            label: mLabel,
            cta: mCta || '확인',
            mock: true,
            // 보스전일 때만 확률/성공·실패 문구를 채운다
            ...(isBoss && mClearRaw !== '' ? { clearRate: num(mClearRaw, 100) } : {}),
            ...(isBoss && mSuccess ? { successText: mSuccess } : {}),
            ...(isBoss && mFail ? { failText: mFail } : {}),
          }
        : null

    const counters = { intro: 0, outro: 0 }
    const pages: ParsedPage[] = rows.map((r) => {
      const phase: 'intro' | 'outro' = str(r[C.phase]) === '완료' ? 'outro' : 'intro'
      counters[phase] += 1
      const speakerRaw = str(r[C.speaker])
      const speaker = !speakerRaw || speakerRaw === '나레이션' ? null : speakerRaw
      const characters: CharacterLayer[] = []
      for (const [idx, pos] of [
        [C.left, 'left'],
        [C.center, 'center'],
        [C.right, 'right'],
      ] as const) {
        const key = str(r[idx])
        if (key) characters.push({ asset_key: key, position: pos, scale: 1, flip: false })
      }
      const userFlag = str(r[C.userLine]).toLowerCase()
      return {
        phase,
        order_index: num(r[C.pageOrder], counters[phase]),
        background_key: str(r[C.bg]),
        ground_key: str(r[C.ground]),
        characters,
        speaker,
        speaker_is_user: TRUTHY.includes(userFlag),
        lines: str(r[C.lines])
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
      }
    })
    totalPages += pages.length

    stages.push({
      planetTitle,
      continentTitle,
      chapterTitle,
      stageTitle: str(first[C.stageTitle]) || slug,
      slug,
      stageOrder: num(first[C.stageOrder], stages.length + 1),
      mission,
      pages,
    })
  }

  return { stages, openings, totalPages, totalSlides }
}

// ── 미리보기(diff): 쓰기 없이 무엇이 생성/수정될지 계산 ──
export type ImportDiff = {
  planetsCreate: string[]
  continentsCreate: string[]
  chaptersCreate: string[]
  stagesCreate: string[]
  stagesUpdate: string[] // 기존 스테이지 — 페이지가 파일 내용으로 교체됨(기존 삭제)
  openingsUpdate: string[]
  totalPages: number
  totalSlides: number
}

export async function previewStoryImport(
  stages: ParsedStage[],
  openings: ParsedOpening[] = [],
): Promise<ImportDiff> {
  if (!supabase) throw new Error('Supabase가 설정되지 않았습니다.')
  const [pl, c, ch] = await Promise.all([
    supabase.from('planets').select('id,title'),
    supabase.from('continents').select('id,title,planet_id'),
    supabase.from('chapters').select('id,title,continent_id'),
  ])
  for (const r of [pl, c, ch]) if (r.error) throw r.error
  const stRows = await fetchAllStageRows('slug') // 1000 초과 대비 전량 조회

  // 기존 데이터를 '정규화 제목 경로' 키로 인덱싱 (신규 여부 판정용)
  const planetTitleById = new Map<string, string>()
  for (const p of pl.data ?? []) planetTitleById.set(p.id, norm(p.title))
  const contKeyById = new Map<string, string>() // contId -> "planet|cont"
  for (const x of c.data ?? []) {
    contKeyById.set(x.id, `${planetTitleById.get(x.planet_id) ?? ''}|${norm(x.title)}`)
  }
  const existPlanets = new Set<string>(planetTitleById.values())
  const existConts = new Set<string>(contKeyById.values())
  const existChaps = new Set<string>() // "planet|cont|chap"
  for (const x of ch.data ?? []) {
    const ck = contKeyById.get(x.continent_id)
    if (ck) existChaps.add(`${ck}|${norm(x.title)}`)
  }
  const existStages = new Set<string>(stRows.map((x) => x.slug as string))

  const diff: ImportDiff = {
    planetsCreate: [],
    continentsCreate: [],
    chaptersCreate: [],
    stagesCreate: [],
    stagesUpdate: [],
    openingsUpdate: [],
    totalPages: 0,
    totalSlides: 0,
  }
  const seenP = new Set<string>()
  const seenC = new Set<string>()
  const seenCh = new Set<string>()

  // 계층(행성/대륙/챕터) 신규 생성 여부를 파일 등장 순서대로 누적(중복 카운트 방지)
  function touch(planetT: string, contT: string, chapT: string) {
    const pk = norm(planetT)
    if (!existPlanets.has(pk) && !seenP.has(pk)) {
      diff.planetsCreate.push(planetT)
      seenP.add(pk)
    }
    const ck = `${pk}|${norm(contT)}`
    if (!existConts.has(ck) && !seenC.has(ck)) {
      diff.continentsCreate.push(`${planetT} / ${contT}`)
      seenC.add(ck)
    }
    const chk = `${ck}|${norm(chapT)}`
    if (!existChaps.has(chk) && !seenCh.has(chk)) {
      diff.chaptersCreate.push(`${contT} › ${chapT}`)
      seenCh.add(chk)
    }
  }

  for (const ps of stages) {
    touch(ps.planetTitle, ps.continentTitle, ps.chapterTitle)
    diff.totalPages += ps.pages.length
    const label = `${ps.stageTitle} (${ps.slug})`
    if (existStages.has(ps.slug)) diff.stagesUpdate.push(label)
    else diff.stagesCreate.push(label)
  }
  for (const op of openings) {
    touch(op.planetTitle, op.continentTitle, op.chapterTitle)
    diff.totalSlides += op.slides.length
    diff.openingsUpdate.push(`${op.chapterTitle} (${op.slides.length}장)`)
  }
  return diff
}

// ── 적용: ParsedStage[] + ParsedOpening[] → DB 병합 upsert ──
export async function applyStoryImport(
  stages: ParsedStage[],
  openings: ParsedOpening[] = [],
): Promise<ImportSummary> {
  if (!supabase) throw new Error('Supabase가 설정되지 않았습니다.')
  const summary: ImportSummary = {
    planetsCreated: 0,
    continentsCreated: 0,
    chaptersCreated: 0,
    stagesCreated: 0,
    stagesUpdated: 0,
    pagesWritten: 0,
    openingsUpdated: 0,
  }

  // 기존 데이터 적재(매칭용)
  const [pl, c, ch] = await Promise.all([
    supabase.from('planets').select('id,slug,title,order_index').order('order_index'),
    supabase.from('continents').select('id,slug,title,planet_id,order_index'),
    supabase.from('chapters').select('id,title,continent_id,order_index'),
  ])
  for (const r of [pl, c, ch]) if (r.error) throw r.error
  const stRows = await fetchAllStageRows('id,slug,chapter_id') // 1000 초과 대비 전량 조회

  // 행성: 제목으로 매칭(정규화), 없으면 생성
  const planetByTitle = new Map<string, { id: string }>()
  const planetSlugs = new Set<string>()
  let planetMaxOrder = 0
  for (const x of pl.data ?? []) {
    planetByTitle.set(norm(x.title), { id: x.id })
    planetSlugs.add(x.slug)
    planetMaxOrder = Math.max(planetMaxOrder, x.order_index ?? 0)
  }
  function uniquePlanetSlug(title: string): string {
    const base = slugify(title)
    let s = base
    let i = 2
    while (planetSlugs.has(s)) s = `${base}-${i++}`
    planetSlugs.add(s)
    return s
  }

  // 대륙: (planetId + 제목)으로 매칭
  const contByKey = new Map<string, { id: string }>()
  const contSlugs = new Set<string>()
  let contMaxOrder = 0
  for (const x of c.data ?? []) {
    contByKey.set(`${x.planet_id} ${norm(x.title)}`, { id: x.id })
    contSlugs.add(x.slug)
    contMaxOrder = Math.max(contMaxOrder, x.order_index ?? 0)
  }
  const chapByKey = new Map<string, { id: string; order_index: number }>() // contId title
  const chapMaxOrder = new Map<string, number>() // contId -> max order
  for (const x of ch.data ?? []) {
    chapByKey.set(`${x.continent_id} ${norm(x.title)}`, { id: x.id, order_index: x.order_index ?? 0 })
    chapMaxOrder.set(x.continent_id, Math.max(chapMaxOrder.get(x.continent_id) ?? 0, x.order_index ?? 0))
  }
  const stageBySlug = new Map<string, { id: string }>()
  for (const x of stRows) stageBySlug.set(x.slug as string, { id: x.id as string })

  function uniqueContSlug(title: string): string {
    let base = slugify(title)
    let s = base
    let i = 2
    while (contSlugs.has(s)) s = `${base}-${i++}`
    contSlugs.add(s)
    return s
  }

  // 챕터 찾기/생성 + 제목 'Ch.N'에 맞춰 order_index 정렬(신규는 생성값, 기존은 다르면 갱신).
  async function resolveChapter(
    contId: string,
    title: string,
  ): Promise<{ id: string; order_index: number }> {
    const key = `${contId} ${norm(title)}`
    const want = chapterOrderFromTitle(title)
    let chap = chapByKey.get(key)
    if (!chap) {
      const ord = want ?? (chapMaxOrder.get(contId) ?? 0) + 1
      chapMaxOrder.set(contId, Math.max(chapMaxOrder.get(contId) ?? 0, ord))
      const created = await upsertChapter({
        continent_id: contId,
        title,
        slug: slugify(title),
        order_index: ord,
        is_free: true,
      })
      chap = { id: created.id, order_index: ord }
      chapByKey.set(key, chap)
      summary.chaptersCreated++
    } else if (want != null && chap.order_index !== want) {
      // 기존 챕터라도 제목 번호와 순서가 어긋나면 맞춘다 (예: 나중에 올려 뒤로 밀린 Ch.1)
      await updateChapter(chap.id, { order_index: want })
      chap.order_index = want
    }
    return chap
  }

  for (const ps of stages) {
    // 1) 행성
    let planet = planetByTitle.get(norm(ps.planetTitle))
    if (!planet) {
      const created = await upsertPlanet({
        title: ps.planetTitle,
        slug: uniquePlanetSlug(ps.planetTitle),
        order_index: ++planetMaxOrder,
      })
      planet = { id: created.id }
      planetByTitle.set(norm(ps.planetTitle), planet)
      summary.planetsCreated++
    }
    // 2) 대륙 (행성 내에서 제목 매칭)
    const contKey = `${planet.id} ${norm(ps.continentTitle)}`
    let cont = contByKey.get(contKey)
    if (!cont) {
      const created = await upsertContinent({
        planet_id: planet.id,
        title: ps.continentTitle,
        slug: uniqueContSlug(ps.continentTitle),
        sense_theme: '',
        order_index: ++contMaxOrder,
      })
      cont = { id: created.id }
      contByKey.set(contKey, cont)
      summary.continentsCreated++
    }
    // 2) 챕터 (제목 'Ch.N'에 맞춰 order_index 자동 정렬)
    const chap = await resolveChapter(cont.id, ps.chapterTitle)
    // 3) 스테이지 (slug 매칭)
    const existing = stageBySlug.get(ps.slug)
    const savedStage = await upsertStage({
      id: existing?.id,
      chapter_id: chap.id,
      slug: ps.slug,
      title: ps.stageTitle,
      order_index: ps.stageOrder,
      mission: ps.mission,
    })
    if (existing) summary.stagesUpdated++
    else {
      summary.stagesCreated++
      stageBySlug.set(ps.slug, { id: savedStage.id })
    }
    // 4) 페이지: 그 스테이지의 페이지를 파일 내용으로 교체
    const dbPages: Partial<Page>[] = ps.pages.map((p) => ({
      phase: p.phase,
      order_index: p.order_index,
      background_key: p.background_key,
      ground_key: p.ground_key,
      characters: p.characters,
      speaker: p.speaker,
      speaker_is_user: p.speaker_is_user,
      lines: p.lines,
    }))
    await replacePages(savedStage.id, dbPages)
    summary.pagesWritten += dbPages.length
  }

  // 오프닝 반영 — 파일에 오프닝 행이 있는 챕터만 그 슬라이드로 교체(없는 챕터는 유지)
  for (const op of openings) {
    // 행성
    let planet = planetByTitle.get(norm(op.planetTitle))
    if (!planet) {
      const created = await upsertPlanet({
        title: op.planetTitle,
        slug: uniquePlanetSlug(op.planetTitle),
        order_index: ++planetMaxOrder,
      })
      planet = { id: created.id }
      planetByTitle.set(norm(op.planetTitle), planet)
      summary.planetsCreated++
    }
    // 대륙
    const contKey = `${planet.id} ${norm(op.continentTitle)}`
    let cont = contByKey.get(contKey)
    if (!cont) {
      const created = await upsertContinent({
        planet_id: planet.id,
        title: op.continentTitle,
        slug: uniqueContSlug(op.continentTitle),
        sense_theme: '',
        order_index: ++contMaxOrder,
      })
      cont = { id: created.id }
      contByKey.set(contKey, cont)
      summary.continentsCreated++
    }
    // 챕터 (제목 'Ch.N'에 맞춰 order_index 자동 정렬)
    const chap = await resolveChapter(cont.id, op.chapterTitle)
    await updateChapterOpening(chap.id, op.slides)
    summary.openingsUpdated++
  }

  return summary
}
