import * as XLSX from 'xlsx-js-style'
import { supabase } from '../lib/supabase'
import type { Chapter, Continent, Page, Planet, Stage } from '../lib/types'

export type ExportScope =
  | { kind: 'all' }
  | { kind: 'planet'; planetId: string }
  | { kind: 'continent'; continentId: string }
  | { kind: 'chapter'; chapterId: string }

// 컬럼명 = Notion 「대사 스크립트(스테이지별)」 기준(정본).
// import(importExcel.ts)는 이 이름 + 구 엑셀 이름을 별칭으로 모두 허용한다.
const HEADERS = [
  '행성',
  '대륙',
  '챕터',
  '스테이지명',
  'slug',
  '순서',
  '구간',
  '페이지순서',
  '화자',
  '대사', // 여러 줄 = 한 줄에 한 문장(줄바꿈 구분)
  '배경이미지',
  '좌이미지',
  '중이미지',
  '우이미지',
  '미션type',
  '미션label',
  '미션cta',
  '사용자대사', // Y면 화자가 사용자(주인공) → 노란색
  '대지이미지', // 페이지 바닥 이미지 (backgrounds 버킷 키)
  '보스클리어확률', // 보스전(type=boss_challenge) 클리어 확률 0~100
  '보스성공문구', // 보스 클리어 시 문구
  '보스실패문구', // 보스 실패 시 문구
]

function charKey(page: Page, pos: 'left' | 'center' | 'right'): string {
  return page.characters?.find((c) => c.position === pos)?.asset_key ?? ''
}

// PostgREST 기본 1000행 제한 회피 — 전량을 페이지네이션으로 가져온다.
// (스테이지 751·페이지 3575개처럼 1000을 넘으면 잘려서 export가 누락됨)
async function fetchAllRows<T>(table: 'stages' | 'pages'): Promise<T[]> {
  const out: T[] = []
  const size = 1000
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase!
      .from(table)
      .select('*')
      .order('id')
      .range(from, from + size - 1)
    if (error) throw error
    const batch = (data ?? []) as T[]
    out.push(...batch)
    if (batch.length < size) break
  }
  return out
}

async function fetchAll() {
  if (!supabase) throw new Error('Supabase가 설정되지 않았습니다.')
  // 행성/대륙/챕터는 소량 → 단건 조회. 스테이지/페이지는 1000 초과 가능 → 페이지네이션.
  const [pl, c, ch] = await Promise.all([
    supabase.from('planets').select('*').order('order_index'),
    supabase.from('continents').select('*').order('order_index'),
    supabase.from('chapters').select('*').order('order_index'),
  ])
  for (const r of [pl, c, ch]) if (r.error) throw r.error
  const [stages, pages] = await Promise.all([
    fetchAllRows<Stage>('stages'),
    fetchAllRows<Page>('pages'),
  ])
  return {
    planets: (pl.data ?? []) as Planet[],
    continents: (c.data ?? []) as Continent[],
    chapters: (ch.data ?? []) as Chapter[],
    stages,
    pages,
  }
}

// 범위에 맞춰 행을 평탄화: 행성 → 대륙 → 챕터 → 스테이지(order) → 구간(진입 먼저) → 페이지 순서
function buildRows(
  data: Awaited<ReturnType<typeof fetchAll>>,
  scope: ExportScope,
): (string | number)[][] {
  const rows: (string | number)[][] = []

  const planets = [...data.planets].sort((a, b) => a.order_index - b.order_index)
  for (const planet of planets) {
    if (scope.kind === 'planet' && planet.id !== scope.planetId) continue
    const continents = data.continents
      .filter((c) => c.planet_id === planet.id)
      .sort((a, b) => a.order_index - b.order_index)
    for (const cont of continents) {
      const chapters = data.chapters
        .filter((ch) => ch.continent_id === cont.id)
        .sort((a, b) => a.order_index - b.order_index)
      for (const ch of chapters) {
        // 범위 필터
        if (scope.kind === 'continent' && cont.id !== scope.continentId) continue
        if (scope.kind === 'chapter' && ch.id !== scope.chapterId) continue

        // 챕터 오프닝 — 스테이지보다 먼저, 구간 '오프닝' 행으로 (배경=이미지, 대사=나래이션)
        const opening = (ch.opening ?? []) as { background_key?: string; text?: string }[]
        opening.forEach((s, i) => {
          rows.push([
            planet.title ?? '',
            cont.title ?? '',
            ch.title ?? '',
            '', // 스테이지 한글명
            '', // 스테이지 영어명(slug)
            '', // 순서
            '오프닝', // 구간
            i + 1, // 페이지 순서
            '', // 화자
            s.text ?? '', // 대사(나래이션)
            s.background_key ?? '', // 배경
            '', // 왼쪽
            '', // 가운데
            '', // 오른쪽
            '', // 미션 type
            '', // 미션 label
            '', // 미션 cta
            '', // 사용자대사
            '', // 대지
            '', // 보스 클리어확률
            '', // 보스 성공문구
            '', // 보스 실패문구
          ])
        })

        const stages = data.stages
          .filter((s) => s.chapter_id === ch.id)
          .sort((a, b) => a.order_index - b.order_index)
        for (const st of stages) {
          const pages = data.pages
            .filter((p) => p.stage_id === st.id)
            .sort((a, b) => {
              if (a.phase !== b.phase) return a.phase === 'intro' ? -1 : 1
              return a.order_index - b.order_index
            })
          for (const p of pages) {
            rows.push([
              planet.title ?? '',
              cont.title ?? '',
              ch.title ?? '',
            st.title ?? '',
            st.slug ?? '',
            st.order_index ?? '',
            p.phase === 'intro' ? '진입' : '완료',
            p.order_index ?? '',
            p.speaker && p.speaker.trim() ? p.speaker : '나레이션',
            (p.lines ?? []).join('\n'),
            p.background_key ?? '',
            charKey(p, 'left'),
            charKey(p, 'center'),
            charKey(p, 'right'),
            // 미션은 스테이지 단위 — 그 스테이지의 모든 행에 동일하게 채운다
            st.mission?.type ?? '',
            st.mission?.label ?? '',
            st.mission?.cta ?? '',
            p.speaker_is_user ? 'Y' : '',
            p.ground_key ?? '',
            st.mission?.clearRate ?? '',
            st.mission?.successText ?? '',
            st.mission?.failText ?? '',
            ])
          }
        }
      }
    }
  }
  return rows
}

function todayStamp(): string {
  // YYYYMMDD (로컬 기준)
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
}

export async function exportStoryExcel(scope: ExportScope): Promise<number> {
  const data = await fetchAll()
  const rows = buildRows(data, scope)
  const aoa = [HEADERS, ...rows]
  const ws = XLSX.utils.aoa_to_sheet(aoa)

  // 열 너비 (대사 컬럼 넓게)
  ws['!cols'] = [
    { wch: 10 }, // 행성
    { wch: 12 }, // 대륙
    { wch: 16 }, // 챕터
    { wch: 18 }, // 스테이지 한글명
    { wch: 18 }, // 스테이지 영어명
    { wch: 6 }, // 순서
    { wch: 6 }, // 구간
    { wch: 8 }, // 페이지 순서
    { wch: 10 }, // 화자
    { wch: 60 }, // 대사
    { wch: 18 }, // 배경
    { wch: 16 }, // 왼쪽
    { wch: 16 }, // 가운데
    { wch: 16 }, // 오른쪽
    { wch: 16 }, // 미션 type
    { wch: 30 }, // 미션 label
    { wch: 10 }, // 미션 cta
    { wch: 8 }, // 사용자대사
    { wch: 18 }, // 대지 이미지명
    { wch: 12 }, // 보스 클리어확률
    { wch: 30 }, // 보스 성공문구
    { wch: 30 }, // 보스 실패문구
  ]

  const range = XLSX.utils.decode_range(ws['!ref'] as string)
  const DASA_COL = 9 // J열(대사) 0-based — 행성 컬럼 추가로 +1
  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C })
      const cell = ws[addr]
      if (!cell) continue
      if (R === 0) {
        // 헤더: 굵게 + 가운데
        cell.s = {
          font: { bold: true },
          alignment: { horizontal: 'center', vertical: 'center' },
          fill: { fgColor: { rgb: 'F0F0F0' } },
        }
      } else {
        cell.s = {
          alignment: {
            vertical: 'top',
            wrapText: C === DASA_COL, // 대사 셀만 줄바꿈
          },
        }
      }
    }
  }

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '스토리')
  XLSX.writeFile(wb, `알로스타_스토리_export_${todayStamp()}.xlsx`)
  return rows.length
}
