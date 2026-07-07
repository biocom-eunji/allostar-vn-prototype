import { useEffect, useMemo, useRef, useState } from 'react'
import type { CharacterLayer, Chapter, Continent, Mission, Page, Stage, StageBundle } from '../lib/types'
import { errMsg, listPages, replacePages, upsertStage } from '../lib/adminApi'
import { VisualNovel } from '../engine/VisualNovel'
import type { FlowSection } from '../engine/useStageFlow'
import { AssetSelect } from './AssetSelect'

const MISSION_TYPES = [
  'boss_challenge', // 보스전 (챕터 최종전)
  'chapter_finale', // 챕터 마무리
  'sleep_record',
  'meal_record',
  'fasting_record',
  'supplement_record',
  'activity_check',
  'content_browse',
  'ai_persona_chat',
]

// 보스전 판정 — mission.type 각 줄 중 하나라도 'boss_challenge'면 보스.
export function isBossMission(m: Mission | null | undefined): boolean {
  return !!m && m.type.split('\n').some((t) => t.trim() === 'boss_challenge')
}
const SLOTS: CharacterLayer['position'][] = ['left', 'center', 'right']

type EditorPage = {
  phase: 'intro' | 'outro'
  background_key: string
  ground_key: string
  characters: CharacterLayer[]
  speaker: string
  speakerIsUser: boolean
  linesText: string // 줄바꿈 = 문장 구분
}

// 선택 상태 — 페이지 칩(intro/outro) 또는 미션 칩
type Sel = { seg: 'intro' | 'outro'; idx: number } | { seg: 'mission' }

function toEditorPage(p: Page): EditorPage {
  return {
    phase: p.phase,
    background_key: p.background_key,
    characters: p.characters ?? [],
    speaker: p.speaker ?? '',
    speakerIsUser: p.speaker_is_user ?? false,
    ground_key: p.ground_key ?? '',
    linesText: (p.lines ?? []).join('\n'),
  }
}
function blankPage(phase: 'intro' | 'outro'): EditorPage {
  return {
    phase,
    background_key: '',
    ground_key: '',
    characters: [],
    speaker: '',
    speakerIsUser: false,
    linesText: '',
  }
}
function defaultMission(): Mission {
  return { type: 'sleep_record', label: '', cta: '확인', mock: true }
}
// intro 먼저, outro 뒤 — 배열을 항상 정규화해 칩/순서 인덱스를 안정화
function normalize(pages: EditorPage[]): EditorPage[] {
  return [...pages.filter((p) => p.phase === 'intro'), ...pages.filter((p) => p.phase === 'outro')]
}
function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
function linesFrom(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

export function StageEditor({
  continent,
  chapter,
  stage,
  bgKeys,
  charKeys,
  onSaved,
  onDirtyChange,
}: {
  continent: Continent
  chapter: Chapter
  stage: Stage
  bgKeys: string[]
  charKeys: string[]
  onSaved: () => void
  onDirtyChange?: (dirty: boolean) => void
}) {
  const [title, setTitle] = useState(stage.title)
  const [slug, setSlug] = useState(stage.slug)
  const [mission, setMission] = useState<Mission | null>(stage.mission ?? null)
  const [pages, setPages] = useState<EditorPage[]>([])
  const [sel, setSel] = useState<Sel>({ seg: 'intro', idx: -1 })
  const [saving, setSaving] = useState(false)
  const [loaded, setLoaded] = useState(false) // 페이지 로드 완료 여부 — 미완료 시 저장 금지
  const [msg, setMsg] = useState<string | null>(null)
  const [metaOpen, setMetaOpen] = useState(false) // 기본 접힘
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  // 저장 기준 스냅샷 — 현재 상태와 다르면 '수정됨'(dirty)
  const baselineRef = useRef<string>('')

  useEffect(() => {
    setTitle(stage.title)
    setSlug(stage.slug)
    setMission(stage.mission ?? null)
    setMetaOpen(false)
    setLoaded(false)
    setMsg(null)
    listPages(stage.id)
      .then((ps) => {
        const np = normalize(ps.map(toEditorPage))
        setPages(np)
        baselineRef.current = JSON.stringify({
          title: stage.title,
          slug: stage.slug,
          mission: stage.mission ?? null,
          pages: np,
        })
        // 기본 선택: 첫 진입 페이지 → 미션 → 첫 완료 페이지 → 미션(빈) 순
        const fi = np.findIndex((p) => p.phase === 'intro')
        if (fi >= 0) setSel({ seg: 'intro', idx: fi })
        else if (stage.mission) setSel({ seg: 'mission' })
        else {
          const fo = np.findIndex((p) => p.phase === 'outro')
          setSel(fo >= 0 ? { seg: 'outro', idx: fo } : { seg: 'mission' })
        }
        setLoaded(true)
      })
      .catch((e) => setMsg(`페이지 로드 실패: ${errMsg(e)} — 저장하지 마세요.`))
  }, [stage.id])

  // 현재 상태 스냅샷 → 기준과 다르면 dirty
  const snapshot = JSON.stringify({ title, slug, mission, pages })
  const dirty = loaded && snapshot !== baselineRef.current
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  const selPage = sel.seg !== 'mission' && sel.idx >= 0 ? pages[sel.idx] : undefined

  // ── 페이지 편집 ──
  function patchSelPage(patch: Partial<EditorPage>) {
    if (sel.seg === 'mission' || sel.idx < 0) return
    const i = sel.idx
    setPages((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)))
  }
  // 선택 페이지의 배경을 스테이지 전체 페이지에 일괄 적용
  function applyBackgroundToStage() {
    if (!selPage) return
    const bg = selPage.background_key
    setPages((prev) => prev.map((p) => ({ ...p, background_key: bg })))
  }
  // 선택 페이지의 대지를 스테이지 전체 페이지에 일괄 적용
  function applyGroundToStage() {
    if (!selPage) return
    const g = selPage.ground_key
    setPages((prev) => prev.map((p) => ({ ...p, ground_key: g })))
  }
  function setSlot(slot: CharacterLayer['position'], assetKey: string) {
    if (!selPage) return
    const others = selPage.characters.filter((c) => c.position !== slot)
    const prevFlip = selPage.characters.find((c) => c.position === slot)?.flip ?? false
    const next = assetKey
      ? [...others, { asset_key: assetKey, position: slot, scale: 1, flip: prevFlip }]
      : others
    patchSelPage({ characters: next })
  }
  function toggleFlip(slot: CharacterLayer['position']) {
    if (!selPage) return
    patchSelPage({
      characters: selPage.characters.map((c) => (c.position === slot ? { ...c, flip: !c.flip } : c)),
    })
  }
  function slotChar(slot: CharacterLayer['position']) {
    return selPage?.characters.find((c) => c.position === slot)
  }

  // ── 구간/칩 조작 ──
  function selectSegment(seg: Sel['seg']) {
    if (seg === 'mission') setSel({ seg: 'mission' })
    else setSel({ seg, idx: pages.findIndex((p) => p.phase === seg) })
  }
  // [+] = 선택 구간에 추가
  function addToSegment() {
    if (sel.seg === 'mission') {
      if (mission) return // 1개 제한
      setMission(defaultMission())
      return
    }
    const phase = sel.seg
    setPages((prev) => {
      const np = normalize([...prev, blankPage(phase)])
      const lastIdx = np.map((p) => p.phase).lastIndexOf(phase)
      setSel({ seg: phase, idx: lastIdx })
      return np
    })
  }
  function removePage(idx: number) {
    const phase = pages[idx].phase
    setPages((prev) => {
      const np = prev.filter((_, i) => i !== idx)
      const idxs = np.map((p, i) => (p.phase === phase ? i : -1)).filter((i) => i >= 0)
      setSel({ seg: phase, idx: idxs.length ? idxs[0] : -1 })
      return np
    })
  }
  function removeMission() {
    setMission(null)
    setSel({ seg: 'mission' }) // 빈 미션 구간 — [+]로 재추가 가능
  }
  function reorder(from: number, to: number) {
    setPages((prev) => {
      if (from === to) return prev
      if (prev[from].phase !== prev[to].phase) return prev // 같은 구간 내에서만
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      const nz = normalize(next)
      setSel({ seg: moved.phase, idx: nz.indexOf(moved) })
      return nz
    })
  }
  function dragPropsFor(idx: number) {
    return {
      draggable: true,
      onDragStart: () => setDragIdx(idx),
      onDragOver: (e: React.DragEvent) => e.preventDefault(),
      onDrop: () => dragIdx !== null && reorder(dragIdx, idx),
    }
  }

  // 제목 변경 시 slug 비어있으면 자동 생성
  function onTitleChange(v: string) {
    setTitle(v)
    if (!slug.trim()) setSlug(slugify(v))
  }

  const introIdx = pages.map((p, i) => (p.phase === 'intro' ? i : -1)).filter((i) => i >= 0)
  const outroIdx = pages.map((p, i) => (p.phase === 'outro' ? i : -1)).filter((i) => i >= 0)

  // ── 미리보기 번들 ──
  const previewBundle: StageBundle = useMemo(() => {
    const toPages = (phase: 'intro' | 'outro') =>
      pages
        .filter((p) => p.phase === phase)
        .map((p, i): Page => ({
          id: `preview-${phase}-${i}`,
          stage_id: stage.id,
          phase,
          order_index: i + 1,
          background_key: p.background_key,
          ground_key: p.ground_key,
          characters: p.characters,
          speaker: p.speaker || null,
          speaker_is_user: p.speakerIsUser,
          lines: linesFrom(p.linesText),
        }))
    return {
      continent,
      chapter,
      stage: { ...stage, title, slug, mission },
      pages: [...toPages('intro'), ...toPages('outro')],
      nextStageSlug: null,
      nextStageTitle: null,
      nextChapterOpeningId: null,
    }
  }, [pages, mission, title, slug, continent, chapter, stage])

  // 미리보기 섹션 = 선택 구간 (양방향 연동)
  const previewSection: FlowSection = sel.seg
  const sections: { key: Sel['seg']; label: string; on: boolean }[] = [
    { key: 'intro', label: 'I', on: introIdx.length > 0 },
    { key: 'mission', label: '미션', on: !!mission },
    { key: 'outro', label: 'O', on: outroIdx.length > 0 },
  ]
  const previewKey =
    previewSection + '|' + JSON.stringify(previewBundle.pages) + '|' + JSON.stringify(mission)

  async function save() {
    if (!loaded) {
      setMsg('아직 불러오는 중입니다. 잠시 후 저장하세요.')
      return
    }
    if (pages.length === 0 && !confirm('페이지가 0개입니다. 이 스테이지를 비우시겠어요?')) return
    setSaving(true)
    setMsg(null)
    try {
      await upsertStage({
        id: stage.id,
        chapter_id: chapter.id,
        slug: slug || slugify(title),
        title,
        order_index: stage.order_index, // 순서는 트리에서 관리 — 유지
        mission, // null 허용 = 미션 없는 스테이지
      })
      const counters: Record<string, number> = { intro: 0, outro: 0 }
      const dbPages: Partial<Page>[] = pages.map((p) => {
        counters[p.phase] += 1
        return {
          phase: p.phase,
          order_index: counters[p.phase],
          background_key: p.background_key,
          ground_key: p.ground_key,
          characters: p.characters,
          speaker: p.speaker || null,
          speaker_is_user: p.speakerIsUser,
          lines: linesFrom(p.linesText),
        }
      })
      await replacePages(stage.id, dbPages)
      baselineRef.current = snapshot // 저장 성공 → 현재 상태가 새 기준
      onDirtyChange?.(false)
      setMsg('저장됨 ✓')
      onSaved()
    } catch (e) {
      setMsg(`저장 실패: ${errMsg(e)}`)
    } finally {
      setSaving(false)
    }
  }

  // ⌘/Ctrl+S 저장
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (loaded && !saving && dirty) save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const addDisabled = sel.seg === 'mission' && !!mission

  return (
    <>
      {/* ── 가운데: 편집 ── */}
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto pr-1">
        {/* 헤더: 제목 + 메타 토글 */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-lg font-bold text-white">{title || '(제목 없음)'}</h2>
          <button className="btn-sm shrink-0" onClick={() => setMetaOpen((v) => !v)}>
            ⚙ 메타 {metaOpen ? '▴' : '▾'}
          </button>
        </div>
        {metaOpen && (
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/10 bg-neutral-900 p-3">
            <Field label="제목">
              <input className="inp" value={title} onChange={(e) => onTitleChange(e.target.value)} />
            </Field>
            <Field label="slug (제목에서 자동 · 수정가능)">
              <input className="inp" value={slug} onChange={(e) => setSlug(e.target.value)} />
            </Field>
          </div>
        )}

        {/* 통합 칩 바: [진입] · [미션] · [완료] [+] */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-neutral-900 p-2">
          <SegLabel text="진입" active={sel.seg === 'intro'} onClick={() => selectSegment('intro')} />
          {introIdx.map((idx, n) => (
            <Chip
              key={idx}
              label={`I${n + 1}`}
              active={sel.seg === 'intro' && idx === sel.idx}
              onSelect={() => setSel({ seg: 'intro', idx })}
              onDelete={() => removePage(idx)}
              dragProps={dragPropsFor(idx)}
            />
          ))}

          <span className="mx-1 text-white/25">·</span>
          <SegLabel text="미션" active={sel.seg === 'mission'} onClick={() => selectSegment('mission')} />
          {mission && (
            <Chip
              label="M1"
              tone="mission"
              active={sel.seg === 'mission'}
              onSelect={() => setSel({ seg: 'mission' })}
              onDelete={removeMission}
            />
          )}

          <span className="mx-1 text-white/25">·</span>
          <SegLabel text="완료" active={sel.seg === 'outro'} onClick={() => selectSegment('outro')} />
          {outroIdx.map((idx, n) => (
            <Chip
              key={idx}
              label={`O${n + 1}`}
              tone="outro"
              active={sel.seg === 'outro' && idx === sel.idx}
              onSelect={() => setSel({ seg: 'outro', idx })}
              onDelete={() => removePage(idx)}
              dragProps={dragPropsFor(idx)}
            />
          ))}

          <button
            className="ml-1 rounded bg-white/10 px-2 py-1 text-xs font-bold hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
            onClick={addToSegment}
            disabled={addDisabled}
            title={
              addDisabled
                ? '미션은 1개만 가능합니다'
                : sel.seg === 'mission'
                  ? '미션 추가'
                  : `${sel.seg === 'intro' ? '진입' : '완료'} 페이지 추가`
            }
          >
            +
          </button>
        </div>
        <p className="-mt-1 px-1 text-[10px] text-white/35">
          칩 클릭=편집 · 드래그=순서변경(같은 구간) · 우클릭=삭제 · [+]=선택 구간에 추가(미션 포함)
        </p>

        {/* 디테일 — 선택 칩 종류에 따라 폼 전환 */}
        {sel.seg === 'mission' ? (
          mission ? (
            <div className="space-y-2 rounded-lg border border-brand/30 bg-neutral-900 p-3">
              {/* 보스전 토글 — 체크 시 type을 boss_challenge로 지정(직접 타이핑 불필요) */}
              <label
                className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs font-bold ${
                  isBossMission(mission)
                    ? 'bg-red-500/20 text-red-200'
                    : 'text-white/60 hover:bg-white/5'
                }`}
              >
                <input
                  type="checkbox"
                  className="accent-red-500"
                  checked={isBossMission(mission)}
                  onChange={(e) =>
                    setMission({ ...mission, type: e.target.checked ? 'boss_challenge' : '' })
                  }
                />
                👑 보스전 스테이지 (챕터 최종전)
              </label>

              {/* 보스 전용: 클리어 확률 + 성공/실패 문구 (mission jsonb, 마이그레이션 불필요) */}
              {isBossMission(mission) && (
                <div className="space-y-2 rounded border border-red-500/25 bg-red-500/5 p-2">
                  <Field label="클리어 확률 (%)">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      className="inp"
                      value={mission.clearRate ?? 100}
                      onChange={(e) =>
                        setMission({
                          ...mission,
                          clearRate: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        })
                      }
                    />
                  </Field>
                  <Field label="성공 시 문구">
                    <textarea
                      className="inp min-h-[48px]"
                      value={mission.successText ?? ''}
                      onChange={(e) => setMission({ ...mission, successText: e.target.value })}
                    />
                  </Field>
                  <Field label="실패 시 문구 (재도전 안내)">
                    <textarea
                      className="inp min-h-[48px]"
                      value={mission.failText ?? ''}
                      onChange={(e) => setMission({ ...mission, failText: e.target.value })}
                    />
                  </Field>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Field label="type">
                  <input
                    className="inp"
                    list="mission-types"
                    value={mission.type}
                    onChange={(e) => setMission({ ...mission, type: e.target.value })}
                  />
                  <datalist id="mission-types">
                    {MISSION_TYPES.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </Field>
                <Field label="color">
                  <input
                    className="inp"
                    value={mission.color ?? ''}
                    onChange={(e) => setMission({ ...mission, color: e.target.value })}
                  />
                </Field>
                <Field label="label">
                  <input
                    className="inp"
                    value={mission.label}
                    onChange={(e) => setMission({ ...mission, label: e.target.value })}
                  />
                </Field>
                <Field label="cta">
                  <input
                    className="inp"
                    value={mission.cta}
                    onChange={(e) => setMission({ ...mission, cta: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-white/15 p-6 text-center text-sm text-white/40">
              이 스테이지엔 미션이 없습니다. 위 [+]로 미션을 추가하세요.
            </div>
          )
        ) : selPage ? (
          <div className="space-y-2 rounded-lg border border-white/10 bg-neutral-900 p-3">
            <Field label="문장 (한 줄 = 한 문장)">
              <textarea
                className="inp min-h-[120px] leading-relaxed"
                value={selPage.linesText}
                onChange={(e) => patchSelPage({ linesText: e.target.value })}
              />
            </Field>
            <Field label="화자 (비우면 내레이션)">
              <input
                className="inp"
                value={selPage.speaker}
                onChange={(e) => patchSelPage({ speaker: e.target.value })}
              />
            </Field>
            {/* 사용자(주인공) 대사 → 노란색 */}
            <label className="flex items-center gap-2 text-xs text-white/70">
              <input
                type="checkbox"
                className="accent-yellow-400"
                checked={selPage.speakerIsUser}
                onChange={(e) => patchSelPage({ speakerIsUser: e.target.checked })}
              />
              <span>
                사용자(주인공) 대사 —{' '}
                <span className="text-yellow-300">노란색으로 표시</span>
              </span>
            </label>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs text-white/50">배경</span>
                <button
                  className="btn-xs"
                  title="이 배경을 스테이지의 모든 페이지에 적용"
                  onClick={applyBackgroundToStage}
                >
                  스테이지 전체 적용
                </button>
              </div>
              <AssetSelect
                value={selPage.background_key}
                options={bgKeys}
                onChange={(v) => patchSelPage({ background_key: v })}
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs text-white/50">대지(바닥) — 비우면 없음</span>
                <button
                  className="btn-xs"
                  title="이 대지를 스테이지의 모든 페이지에 적용"
                  onClick={applyGroundToStage}
                >
                  스테이지 전체 적용
                </button>
              </div>
              <AssetSelect
                value={selPage.ground_key}
                options={bgKeys}
                allowEmpty
                onChange={(v) => patchSelPage({ ground_key: v })}
              />
            </div>
            <div>
              <span className="mb-1 block text-xs text-white/50">캐릭터 (L / C / R)</span>
              <div className="grid grid-cols-3 gap-2">
                {SLOTS.map((slot) => {
                  const c = slotChar(slot)
                  return (
                    <div key={slot} className="flex items-center gap-1">
                      <AssetSelect
                        value={c?.asset_key ?? ''}
                        options={charKeys}
                        allowEmpty
                        onChange={(v) => setSlot(slot, v)}
                      />
                      <button
                        className={`shrink-0 rounded px-1.5 py-1 text-sm ${
                          c
                            ? c.flip
                              ? 'bg-brand text-white'
                              : 'bg-white/10 text-white/70 hover:bg-white/20'
                            : 'cursor-not-allowed bg-white/5 text-white/20'
                        }`}
                        title="좌우반전"
                        disabled={!c}
                        onClick={() => toggleFlip(slot)}
                      >
                        ⇄
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-white/15 p-6 text-center text-sm text-white/40">
            이 구간에 페이지가 없습니다. 위 [+]로 추가하세요.
          </div>
        )}
      </div>

      {/* ── 오른쪽: 라이브 미리보기 + sticky 저장 ── */}
      <div className="flex min-h-0 flex-col gap-2">
        {/* 섹션 토글 — 칩 선택과 양방향 연동 */}
        <div className="flex items-center justify-center gap-1">
          {sections.map((s) => (
            <button
              key={s.key}
              disabled={!s.on}
              onClick={() => selectSegment(s.key)}
              className={`rounded px-3 py-1 text-xs font-semibold ${
                previewSection === s.key
                  ? 'bg-brand text-white'
                  : s.on
                    ? 'bg-white/10 text-white/70 hover:bg-white/20'
                    : 'cursor-not-allowed bg-white/5 text-white/20'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        {/* 미리보기 */}
        <div className="flex min-h-0 flex-1 items-start justify-center overflow-hidden">
          <div className="relative aspect-[9/16] h-full max-h-full overflow-hidden rounded-2xl ring-1 ring-white/10">
            <VisualNovel
              key={previewKey}
              bundle={previewBundle}
              onNext={() => {}}
              preview
              initialSection={previewSection}
            />
          </div>
        </div>
        {/* sticky 저장 */}
        <div className="sticky bottom-0 flex flex-col gap-1 rounded-lg bg-neutral-950/80 p-2 backdrop-blur">
          {dirty && (
            <p className="text-center text-[11px] font-semibold text-amber-300">
              ● 저장하지 않은 변경 (⌘/Ctrl+S)
            </p>
          )}
          <button
            className={`w-full rounded-lg px-4 py-2 text-sm font-bold transition disabled:opacity-50 ${
              dirty
                ? 'bg-amber-400 text-neutral-950 hover:bg-amber-300'
                : 'bg-brand text-white hover:bg-brand-dark'
            }`}
            disabled={saving || !loaded}
            onClick={save}
          >
            {saving ? '저장 중…' : !loaded ? '불러오는 중…' : dirty ? '저장 *' : '저장됨'}
          </button>
          {msg && (
            <div className={`text-xs ${msg.startsWith('저장 실패') ? 'text-red-300' : 'text-white/70'}`}>
              <p className="break-words">{msg}</p>
              {msg.includes('42501') && (
                <p className="mt-0.5 text-amber-300">
                  → 로그인 세션이 풀렸습니다. 로그아웃 후 다시 로그인하세요.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function SegLabel({ text, active, onClick }: { text: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`rounded px-1 text-[10px] font-bold uppercase tracking-wide transition ${
        active ? 'text-brand' : 'text-white/40 hover:text-white/70'
      }`}
    >
      [{text}]
    </button>
  )
}

function Chip({
  label,
  active,
  tone,
  onSelect,
  onDelete,
  dragProps,
}: {
  label: string
  active: boolean
  tone?: 'outro' | 'mission'
  onSelect: () => void
  onDelete: () => void
  dragProps?: React.HTMLAttributes<HTMLButtonElement> & { draggable?: boolean }
}) {
  let timer: number | undefined
  const draggable = !!dragProps
  return (
    <button
      {...(dragProps ?? {})}
      onClick={onSelect}
      onContextMenu={(e) => {
        e.preventDefault()
        if (confirm(`${label} 삭제?`)) onDelete()
      }}
      onTouchStart={() => {
        timer = window.setTimeout(() => {
          if (confirm(`${label} 삭제?`)) onDelete()
        }, 600)
      }}
      onTouchEnd={() => clearTimeout(timer)}
      className={`rounded px-2 py-1 text-xs font-bold ${draggable ? 'cursor-grab active:cursor-grabbing' : ''} ${
        active
          ? 'bg-brand text-white'
          : tone === 'outro'
            ? 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
            : tone === 'mission'
              ? 'bg-brand/15 text-brand hover:bg-brand/25'
              : 'bg-white/10 text-white/70 hover:bg-white/20'
      }`}
    >
      {label}
    </button>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-white/50">{label}</span>
      {children}
    </label>
  )
}
