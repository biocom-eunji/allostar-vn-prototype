import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadAssetVersions, isSupabaseConfigured, storageUrl } from '../lib/supabase'
import type { Chapter, Continent, Planet, Stage } from '../lib/types'
import {
  deleteAsset,
  deleteChapter,
  deleteContinent,
  deletePlanet,
  deleteStage,
  getUsedAssetKeys,
  listChapters,
  listContinents,
  listPlanets,
  listStages,
  errMsg,
  listStorageKeys,
  uploadAsset,
  upsertChapter,
  upsertContinent,
  upsertPlanet,
  upsertStage,
} from '../lib/adminApi'
import type { ImportDiff, ParsedStage, ParsedOpening } from '../admin/importExcel'
import { useAuth } from '../admin/useAuth'
import { StageEditor } from '../admin/StageEditor'
import { ChapterOpeningEditor } from '../admin/ChapterOpeningEditor'
import type { ExportScope } from '../admin/exportExcel'

export function AdminPage() {
  const { session, ready, signIn, signOut } = useAuth()

  if (!isSupabaseConfigured) {
    return (
      <Shell>
        <div className="max-w-lg space-y-3 text-white/80">
          <h1 className="text-xl font-bold">어드민 사용 불가</h1>
          <p>
            어드민 CMS는 Supabase 연결이 필요합니다. <code>.env</code>에{' '}
            <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>를 설정한 뒤 다시
            여세요.
          </p>
          <p className="text-sm text-white/50">
            (유저 앱은 Supabase 없이 로컬 시드로 동작합니다 —{' '}
            <Link className="underline" to="/">
              스토리 보기
            </Link>
            )
          </p>
        </div>
      </Shell>
    )
  }

  if (!ready) return <Shell>불러오는 중…</Shell>
  if (!session) return <LoginForm onSignIn={signIn} />

  return <AdminConsole onSignOut={signOut} />
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral-950 p-6 text-white">
      <div className="mx-auto max-w-6xl">{children}</div>
    </div>
  )
}

function LoginForm({ onSignIn }: { onSignIn: (e: string, p: string) => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <Shell>
      <form
        className="mx-auto mt-20 max-w-sm space-y-3 rounded-xl border border-white/10 bg-neutral-900 p-6"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setErr(null)
          try {
            await onSignIn(email, pw)
          } catch (e) {
            setErr(e instanceof Error ? e.message : String(e))
          } finally {
            setBusy(false)
          }
        }}
      >
        <h1 className="text-lg font-bold">관리자 로그인</h1>
        <input
          className="inp"
          type="email"
          placeholder="이메일"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="inp"
          type="password"
          placeholder="비밀번호"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
        {err && <p className="text-sm text-red-300">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? '로그인 중…' : '로그인'}
        </button>
      </form>
    </Shell>
  )
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || ''
  )
}
function uniqueSlug(base: string, taken: Set<string>): string {
  const b = base || 'item'
  let s = b
  let i = 2
  while (taken.has(s)) s = `${b}-${i++}`
  return s
}

function AdminConsole({ onSignOut }: { onSignOut: () => void }) {
  const [planets, setPlanets] = useState<Planet[]>([])
  const [continents, setContinents] = useState<Continent[]>([])
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [selPlanet, setSelPlanet] = useState<Planet | null>(null)
  const [selCont, setSelCont] = useState<Continent | null>(null)
  const [selChap, setSelChap] = useState<Chapter | null>(null)
  const [selStage, setSelStage] = useState<Stage | null>(null)
  const [bgKeys, setBgKeys] = useState<string[]>([])
  const [charKeys, setCharKeys] = useState<string[]>([])
  const [usedKeys, setUsedKeys] = useState<Set<string>>(new Set())
  const [err, setErr] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null) // 비차단 성공 알림
  const toastTimer = useRef<number | undefined>(undefined)
  const notify = useCallback((m: string) => {
    setToast(m)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2500)
  }, [])
  const [importNonce, setImportNonce] = useState(0) // import 후 열린 에디터 강제 리로드
  const [editingOpening, setEditingOpening] = useState(false) // 챕터 오프닝 편집 모드
  const [editorDirty, setEditorDirty] = useState(false) // 열린 에디터에 미저장 변경 여부

  // 미저장 변경이 있으면 다른 곳으로 이동/이탈 전에 확인
  function confirmDiscard(): boolean {
    if (!editorDirty) return true
    const ok = confirm('저장하지 않은 변경이 있습니다. 버리고 이동할까요?')
    if (ok) setEditorDirty(false)
    return ok
  }
  // 브라우저 새로고침/닫기 경고
  useEffect(() => {
    if (!editorDirty) return
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [editorDirty])

  const refreshAssets = useCallback(async () => {
    try {
      await loadAssetVersions(true) // 이미지 버전(수정시각) 갱신 → 교체 즉시 반영
      setBgKeys(await listStorageKeys('backgrounds'))
      setCharKeys(await listStorageKeys('characters'))
      setUsedKeys(await getUsedAssetKeys())
    } catch (e) {
      setErr(String(e))
    }
  }, [])

  const refreshPlanets = useCallback(async () => {
    setPlanets(await listPlanets())
  }, [])

  useEffect(() => {
    refreshPlanets().catch((e) => setErr(String(e)))
    refreshAssets()
  }, [refreshPlanets, refreshAssets])

  // 행성 → 대륙 로드
  useEffect(() => {
    if (!selPlanet) {
      setContinents([])
      return
    }
    listContinents(selPlanet.id).then(setContinents).catch((e) => setErr(String(e)))
  }, [selPlanet])

  useEffect(() => {
    if (!selCont) {
      setChapters([])
      return
    }
    listChapters(selCont.id).then(setChapters).catch((e) => setErr(String(e)))
  }, [selCont])

  useEffect(() => {
    if (!selChap) {
      setStages([])
      return
    }
    listStages(selChap.id).then(setStages).catch((e) => setErr(String(e)))
  }, [selChap])

  // 첫 진입 시 행성 → 대륙 → 챕터 → 스테이지 첫 항목 자동 선택 (선택된 게 없을 때만)
  useEffect(() => {
    if (!selPlanet && planets.length) setSelPlanet(planets[0])
  }, [planets, selPlanet])
  useEffect(() => {
    if (!selCont && continents.length) setSelCont(continents[0])
  }, [continents, selCont])
  useEffect(() => {
    if (!selChap && chapters.length) setSelChap(chapters[0])
  }, [chapters, selChap])
  useEffect(() => {
    if (!selStage && stages.length) setSelStage(stages[0])
  }, [stages, selStage])

  async function reloadStages() {
    if (selChap) setStages(await listStages(selChap.id))
  }
  async function reloadContinents() {
    if (selPlanet) setContinents(await listContinents(selPlanet.id))
  }

  // 챕터 변경 시 오프닝 편집 모드 해제
  useEffect(() => {
    setEditingOpening(false)
  }, [selChap?.id])

  // 오프닝 저장 후 챕터 목록 갱신 + 선택 챕터 객체 최신화
  async function reloadChapters() {
    if (!selCont) return
    const chs = await listChapters(selCont.id)
    setChapters(chs)
    if (selChap) {
      const updated = chs.find((c) => c.id === selChap.id)
      if (updated) setSelChap(updated)
    }
  }

  // import 후 트리 전체 + 열린 에디터 갱신
  async function refreshAfterImport() {
    await refreshPlanets()
    if (selPlanet) setContinents(await listContinents(selPlanet.id))
    if (selCont) setChapters(await listChapters(selCont.id))
    if (selChap) setStages(await listStages(selChap.id))
    setImportNonce((n) => n + 1)
  }

  // ── 생성 핸들러 (인라인 입력 — slug 자동) ──
  async function addPlanet(title: string) {
    try {
      const slug = uniqueSlug(slugify(title), new Set(planets.map((p) => p.slug)))
      const created = await upsertPlanet({ title, slug, order_index: planets.length + 1 })
      await refreshPlanets()
      setSelPlanet(created)
      notify(`행성 '${title}' 생성됨`)
    } catch (e) {
      setErr(`행성 생성 실패: ${String(e)}`)
    }
  }
  async function addContinent(title: string) {
    if (!selPlanet) return
    try {
      // continents.slug 는 전역 unique → 행성 slug를 접두사로 붙여 충돌 방지
      const base = `${selPlanet.slug}-${slugify(title) || 'continent'}`
      const slug = uniqueSlug(base, new Set(continents.map((c) => c.slug)))
      await upsertContinent({
        planet_id: selPlanet.id,
        title,
        slug,
        sense_theme: '',
        order_index: continents.length + 1,
      })
      await reloadContinents()
      notify(`대륙 '${title}' 생성됨`)
    } catch (e) {
      setErr(`대륙 생성 실패: ${String(e)}`)
    }
  }
  async function addChapter(title: string) {
    if (!selCont) return
    try {
      await upsertChapter({
        continent_id: selCont.id,
        title,
        slug: slugify(title) || 'chapter',
        order_index: chapters.length + 1,
        is_free: true,
      })
      setChapters(await listChapters(selCont.id))
      notify(`챕터 '${title}' 생성됨`)
    } catch (e) {
      setErr(`챕터 생성 실패: ${String(e)}`)
    }
  }
  async function addStage(title: string) {
    if (!selChap || !confirmDiscard()) return
    try {
      const slug = uniqueSlug(slugify(title) || 'stage', new Set(stages.map((s) => s.slug)))
      const created = await upsertStage({
        chapter_id: selChap.id,
        title,
        slug,
        order_index: stages.length + 1,
        mission: null,
      })
      await reloadStages()
      setSelStage(created)
      notify(`스테이지 '${title}' 생성됨`)
    } catch (e) {
      setErr(`스테이지 생성 실패: ${String(e)}`)
    }
  }

  // 여러 장 한 번에 업로드 + 폴더(키 접두사)로 구분
  // key 형식: <bg|char>/<folder>/<파일명>  (folder 없으면 <bg|char>/<파일명>)
  async function onUpload(bucket: 'backgrounds' | 'characters', files: File[], folder: string) {
    const prefix = bucket === 'backgrounds' ? 'bg' : 'char'
    const cleanFolder = folder.trim().replace(/^\/+|\/+$/g, '')
    let ok = 0
    const fails: string[] = []
    for (const file of files) {
      const base = file.name.trim().replace(/\s+/g, '_')
      const key = [prefix, cleanFolder, base].filter(Boolean).join('/')
      try {
        await uploadAsset(bucket, key, file)
        ok++
      } catch (e) {
        fails.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    await refreshAssets() // loadAssetVersions(true) 포함 → 같은 이름 교체도 즉시 반영
    if (fails.length) setErr(`일부 업로드 실패 — ${fails.join(' / ')}`)
    notify(
      `${ok}개 업로드 완료${cleanFolder ? ` → 폴더: ${cleanFolder}` : ''}` +
        (fails.length ? ` · ${fails.length}개 실패` : ''),
    )
  }

  async function onDeleteAsset(bucket: 'backgrounds' | 'characters', key: string) {
    const inUse = usedKeys.has(key)
    const warn = inUse
      ? `⚠️ '${key}' 는 현재 콘텐츠에서 사용 중입니다.\n삭제하면 해당 페이지/오프닝이 placeholder로 표시됩니다.\n정말 삭제할까요?`
      : `이미지 '${key}' 를 삭제할까요? (미사용)`
    if (!confirm(warn)) return
    try {
      await deleteAsset(bucket, key)
      await refreshAssets()
    } catch (e) {
      setErr(`이미지 삭제 실패: ${String(e)}`)
    }
  }

  return (
    <div className="flex h-screen flex-col bg-neutral-950 text-white">
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="shrink-0 text-base font-bold">알로스타 어드민</h1>
          <nav className="hidden min-w-0 items-center gap-1 text-xs text-white/40 md:flex">
            {[
              selPlanet?.title,
              selCont?.title,
              selChap?.title,
              editingOpening ? '오프닝 편집' : selStage?.title,
            ]
              .filter(Boolean)
              .map((t, i, arr) => (
                <span key={i} className="flex min-w-0 items-center gap-1">
                  {i > 0 && <span className="text-white/20">›</span>}
                  <span className={`truncate ${i === arr.length - 1 ? 'text-white/70' : ''}`}>
                    {t}
                  </span>
                </span>
              ))}
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-3 text-sm">
          <ExcelImport onDone={refreshAfterImport} onError={setErr} notify={notify} />
          <ExcelExport
            selPlanet={selPlanet}
            selCont={selCont}
            selChap={selChap}
            onError={setErr}
          />
          <Link className="text-white/60 underline" to="/">
            유저 앱
          </Link>
          <button className="btn-sm" onClick={onSignOut}>
            로그아웃
          </button>
        </div>
      </header>

      {err && (
        <p className="shrink-0 bg-red-900/40 px-4 py-2 text-sm text-red-200">{err}</p>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[240px_minmax(0,1fr)_380px] gap-3 p-3">
        {/* 사이드바 — 트리 + 갤러리 (독립 스크롤) */}
        <aside className="min-h-0 space-y-3 overflow-y-auto pr-1">
          <TreeBlock
            title="행성"
            addLabel="행성 이름"
            onAdd={addPlanet}
            items={planets.map((p) => ({
              id: p.id,
              label: p.title,
              active: selPlanet?.id === p.id,
              onSelect: () => {
                if (!confirmDiscard()) return
                setSelPlanet(p)
                setSelCont(null)
                setSelChap(null)
                setSelStage(null)
              },
              onDelete: async () => {
                if (!confirm(`행성 '${p.title}' 삭제? (하위 대륙·챕터·스테이지 전부 삭제)`)) return
                await deletePlanet(p.id)
                setSelPlanet(null)
                setSelCont(null)
                await refreshPlanets()
                notify('행성 삭제됨')
              },
            }))}
          />
          {selPlanet && (
            <TreeBlock
              title="대륙"
              addLabel="대륙 이름"
              onAdd={addContinent}
              items={continents.map((c) => ({
                id: c.id,
                label: c.title,
                active: selCont?.id === c.id,
                onSelect: () => {
                  if (!confirmDiscard()) return
                  setSelCont(c)
                  setSelChap(null)
                  setSelStage(null)
                },
                onDelete: async () => {
                  if (!confirm(`'${c.title}' 삭제? (하위 전부 삭제)`)) return
                  await deleteContinent(c.id)
                  setSelCont(null)
                  await reloadContinents()
                  notify('대륙 삭제됨')
                },
              }))}
            />
          )}
          {selCont && (
            <TreeBlock
              title="챕터"
              addLabel="챕터 이름"
              onAdd={addChapter}
              items={chapters.map((ch) => ({
                id: ch.id,
                label: ch.title,
                // 오프닝 제작 추적 — 오프닝 있는 챕터만 뱃지(없으면 아직 미제작)
                badge: (ch.opening?.length ?? 0) > 0 ? `오프닝 ${ch.opening.length}` : undefined,
                badgeTone: 'opening' as const,
                active: selChap?.id === ch.id,
                onSelect: () => {
                  if (!confirmDiscard()) return
                  setSelChap(ch)
                  setSelStage(null)
                },
                onDelete: async () => {
                  if (!confirm(`'${ch.title}' 삭제?`)) return
                  await deleteChapter(ch.id)
                  setSelChap(null)
                  setChapters(await listChapters(selCont.id))
                  notify('챕터 삭제됨')
                },
              }))}
            />
          )}
          {selChap && (
            <button
              className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                editingOpening
                  ? 'border-brand bg-brand/15 text-brand'
                  : 'border-white/10 bg-neutral-900 text-white/80 hover:border-brand/50'
              }`}
              onClick={() => {
                if (!editingOpening && !confirmDiscard()) return
                setEditingOpening((v) => !v)
              }}
            >
              🎬 챕터 오프닝 편집
              {(selChap.opening ?? []).length > 0 && (
                <span className="ml-1 text-xs text-white/40">
                  ({(selChap.opening ?? []).length}장)
                </span>
              )}
            </button>
          )}
          {selChap && (
            <TreeBlock
              title="스테이지"
              addLabel="스테이지 이름"
              onAdd={addStage}
              items={stages.map((s) => {
                const mtype = s.mission?.type ?? ''
                const lines = mtype.split('\n').map((t) => t.trim())
                const isBoss = lines.includes('boss_challenge') || s.slug.endsWith('-boss')
                const isFinale = lines.includes('chapter_finale')
                return {
                  id: s.id,
                  label: s.title,
                  badge: isBoss ? '👑 보스' : isFinale ? '피날레' : undefined,
                  badgeTone: (isBoss ? 'boss' : 'finale') as 'boss' | 'finale',
                  active: selStage?.id === s.id && !editingOpening,
                  onSelect: () => {
                    if (!confirmDiscard()) return
                    setEditingOpening(false)
                    setSelStage(s)
                  },
                  onDelete: async () => {
                    if (!confirm(`'${s.title}' 삭제?`)) return
                    await deleteStage(s.id)
                    if (selStage?.id === s.id) setSelStage(null)
                    await reloadStages()
                    notify('스테이지 삭제됨')
                  },
                }
              })}
            />
          )}

          <AssetPanel
            onUpload={onUpload}
            onDelete={onDeleteAsset}
            bgKeys={bgKeys}
            charKeys={charKeys}
            usedKeys={usedKeys}
          />
        </aside>

        {/* 편집 영역 — 오프닝 편집 / 스테이지 편집 (각자 가운데+오른쪽 2컬럼 렌더) */}
        {editingOpening && selChap ? (
          <ChapterOpeningEditor
            key={selChap.id}
            chapter={selChap}
            bgKeys={bgKeys}
            onClose={() => setEditingOpening(false)}
            onSaved={reloadChapters}
            onDirtyChange={setEditorDirty}
          />
        ) : selStage && selChap && selCont ? (
          <StageEditor
            key={`${selStage.id}-${importNonce}`}
            continent={selCont}
            chapter={selChap}
            stage={selStage}
            bgKeys={bgKeys}
            charKeys={charKeys}
            onSaved={reloadStages}
            onDirtyChange={setEditorDirty}
          />
        ) : (
          <div className="col-span-2 flex items-center justify-center rounded-lg border border-dashed border-white/15 text-white/40">
            왼쪽에서 행성 → 대륙 → 챕터 → 스테이지를 선택하거나 새로 만드세요.
          </div>
        )}
      </div>

      {/* 토스트(비차단 알림) */}
      {toast && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2">
          <div className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}
    </div>
  )
}

// 엑셀 다운로드 — 범위 선택(전체/현재 행성/현재 대륙/현재 챕터) + 버튼
function ExcelExport({
  selPlanet,
  selCont,
  selChap,
  onError,
}: {
  selPlanet: Planet | null
  selCont: Continent | null
  selChap: Chapter | null
  onError: (m: string) => void
}) {
  const [scopeKind, setScopeKind] = useState<'all' | 'planet' | 'continent' | 'chapter'>('all')
  const [busy, setBusy] = useState(false)

  // 선택 해제되면 범위를 전체로 되돌림
  const effectiveKind =
    (scopeKind === 'planet' && !selPlanet) ||
    (scopeKind === 'continent' && !selCont) ||
    (scopeKind === 'chapter' && !selChap)
      ? 'all'
      : scopeKind

  async function download() {
    setBusy(true)
    try {
      let scope: ExportScope
      if (effectiveKind === 'planet' && selPlanet) scope = { kind: 'planet', planetId: selPlanet.id }
      else if (effectiveKind === 'continent' && selCont) scope = { kind: 'continent', continentId: selCont.id }
      else if (effectiveKind === 'chapter' && selChap) scope = { kind: 'chapter', chapterId: selChap.id }
      else scope = { kind: 'all' }
      // xlsx는 무거우므로 클릭 시점에만 동적 로드(코드 스플리팅)
      const { exportStoryExcel } = await import('../admin/exportExcel')
      const n = await exportStoryExcel(scope)
      if (n === 0) onError('내보낼 페이지가 없습니다.')
    } catch (e) {
      onError(`엑셀 내보내기 실패: ${errMsg(e)}`)
      console.error('엑셀 내보내기 실패', e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-1">
      <select
        className="rounded border border-white/15 bg-neutral-800 px-1.5 py-1 text-xs text-white"
        value={effectiveKind}
        onChange={(e) => setScopeKind(e.target.value as typeof scopeKind)}
        title="내보낼 범위"
      >
        <option value="all">전체</option>
        <option value="planet" disabled={!selPlanet}>
          현재 행성{selPlanet ? ` (${selPlanet.title})` : ''}
        </option>
        <option value="continent" disabled={!selCont}>
          현재 대륙{selCont ? ` (${selCont.title})` : ''}
        </option>
        <option value="chapter" disabled={!selChap}>
          현재 챕터{selChap ? ` (${selChap.title})` : ''}
        </option>
      </select>
      <button className="btn-sm whitespace-nowrap" onClick={download} disabled={busy}>
        {busy ? '생성 중…' : '⬇ 엑셀'}
      </button>
    </div>
  )
}

// 엑셀 업로드(import) — 다운로드 양식 그대로 업로드하면 스토리에 병합 반영
function ExcelImport({
  onDone,
  onError,
  notify,
}: {
  onDone: () => void
  onError: (m: string) => void
  notify: (m: string) => void
}) {
  const [busy, setBusy] = useState(false)
  // 파싱+diff 계산 완료 후 적용 대기 상태 (미리보기 모달)
  const [pending, setPending] = useState<{
    stages: ParsedStage[]
    openings: ParsedOpening[]
    diff: ImportDiff
  } | null>(null)

  async function onFile(file: File) {
    setBusy(true)
    try {
      const { parseStoryExcel, previewStoryImport } = await import('../admin/importExcel')
      const { stages, openings } = await parseStoryExcel(file)
      if (stages.length === 0 && openings.length === 0) {
        onError('업로드할 데이터가 없습니다.')
        return
      }
      const diff = await previewStoryImport(stages, openings)
      setPending({ stages, openings, diff }) // 바로 적용하지 않고 미리보기부터
    } catch (e) {
      onError(importErr(e))
    } finally {
      setBusy(false)
    }
  }

  // Notion 「대사 스크립트」에서 직접 가져오기 → 엑셀과 동일한 미리보기(diff) → 적용
  async function onNotion() {
    setBusy(true)
    try {
      const rows: Record<string, unknown>[] = []
      let cursor: string | null = null
      do {
        const r: Response = await fetch(`/api/notion${cursor ? `?cursor=${cursor}` : ''}`)
        const j = await r.json()
        if (!r.ok) throw new Error(j?.error || 'Notion 호출 실패')
        rows.push(...(j.rows ?? []))
        cursor = j.has_more ? j.next_cursor : null
      } while (cursor)
      const { parseNotionRows, previewStoryImport } = await import('../admin/importExcel')
      const { stages, openings } = parseNotionRows(rows)
      if (stages.length === 0 && openings.length === 0) {
        onError('Notion에서 가져온 데이터가 없습니다.')
        return
      }
      const diff = await previewStoryImport(stages, openings)
      setPending({ stages, openings, diff })
    } catch (e) {
      onError(`Notion 가져오기 실패: ${errMsg(e)}`)
    } finally {
      setBusy(false)
    }
  }

  async function apply() {
    if (!pending) return
    setBusy(true)
    try {
      const { applyStoryImport } = await import('../admin/importExcel')
      const s = await applyStoryImport(pending.stages, pending.openings)
      setPending(null)
      onDone()
      notify(
        `반영 완료 ✓ 행성+${s.planetsCreated} 대륙+${s.continentsCreated} 챕터+${s.chaptersCreated} · ` +
          `스테이지 신규${s.stagesCreated}/수정${s.stagesUpdated} · 페이지${s.pagesWritten} · 오프닝${s.openingsUpdated}`,
      )
    } catch (e) {
      onError(importErr(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        className="btn-sm whitespace-nowrap disabled:opacity-50"
        onClick={onNotion}
        disabled={busy}
        title="Notion 「대사 스크립트(스테이지별)」에서 직접 가져오기"
      >
        {busy && !pending ? '가져오는 중…' : '⇩ Notion'}
      </button>
      <label className="btn-sm cursor-pointer whitespace-nowrap" title="엑셀(.xlsx) 또는 Notion 내보내기 CSV 업로드">
        {busy && !pending ? '분석 중…' : '⬆ 엑셀/CSV'}
        <input
          type="file"
          accept=".xlsx,.xls,.csv,text/csv"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = '' // 같은 파일 재업로드 가능하도록 리셋
            if (f) onFile(f)
          }}
        />
      </label>
      {pending && (
        <ImportPreview
          diff={pending.diff}
          busy={busy}
          onCancel={() => setPending(null)}
          onApply={apply}
        />
      )}
    </>
  )
}

function importErr(e: unknown): string {
  const m = errMsg(e)
  return m.includes('speaker_is_user')
    ? `엑셀 업로드 실패: ${m}\n→ DB에 speaker_is_user 컬럼을 추가해야 합니다(마이그레이션 SQL 실행).`
    : `엑셀 업로드 실패: ${m}`
}

// 임포트 적용 전 diff 미리보기 모달 — 무엇이 생성/수정되고 어떤 페이지가 교체되는지 확인
function ImportPreview({
  diff,
  busy,
  onCancel,
  onApply,
}: {
  diff: ImportDiff
  busy: boolean
  onCancel: () => void
  onApply: () => void
}) {
  const stat = (label: string, n: number, tone?: 'create' | 'update') => (
    <div className="rounded-lg border border-white/10 bg-neutral-800 px-3 py-2 text-center">
      <div
        className={`text-lg font-bold ${
          n === 0 ? 'text-white/30' : tone === 'update' ? 'text-amber-300' : 'text-brand'
        }`}
      >
        {n}
      </div>
      <div className="text-[11px] text-white/50">{label}</div>
    </div>
  )
  const list = (title: string, items: string[], tone?: 'update') =>
    items.length > 0 && (
      <details className="rounded border border-white/10 bg-neutral-800/50">
        <summary className={`cursor-pointer px-3 py-1.5 text-xs font-semibold ${tone === 'update' ? 'text-amber-300' : 'text-white/70'}`}>
          {title} <span className="text-white/40">({items.length})</span>
        </summary>
        <ul className="max-h-40 space-y-0.5 overflow-y-auto px-3 pb-2 text-[11px] text-white/60">
          {items.map((it, i) => (
            <li key={i} className="truncate">
              {it}
            </li>
          ))}
        </ul>
      </details>
    )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-white/15 bg-neutral-900 shadow-2xl">
        <div className="border-b border-white/10 px-4 py-3">
          <h2 className="text-sm font-bold">엑셀 임포트 미리보기 (병합)</h2>
          <p className="mt-0.5 text-[11px] text-white/40">
            적용 전 변경 내역입니다. 파일에 없는 기존 콘텐츠는 그대로 유지됩니다.
          </p>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-3 gap-2">
            {stat('행성 신규', diff.planetsCreate.length)}
            {stat('대륙 신규', diff.continentsCreate.length)}
            {stat('챕터 신규', diff.chaptersCreate.length)}
            {stat('스테이지 신규', diff.stagesCreate.length)}
            {stat('스테이지 수정', diff.stagesUpdate.length, 'update')}
            {stat('오프닝 교체', diff.openingsUpdate.length, 'update')}
          </div>
          <p className="text-center text-[11px] text-white/45">
            총 페이지 {diff.totalPages}개 · 오프닝 슬라이드 {diff.totalSlides}장
          </p>

          {diff.stagesUpdate.length > 0 && (
            <p className="rounded-lg bg-amber-500/15 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
              ⚠️ 기존 스테이지 {diff.stagesUpdate.length}개의 페이지가 파일 내용으로 <b>완전히 교체</b>됩니다(기존 페이지 삭제 후 재삽입). 아래 목록에서 확인하세요.
            </p>
          )}

          <div className="space-y-1.5">
            {list('행성 신규', diff.planetsCreate)}
            {list('대륙 신규', diff.continentsCreate)}
            {list('챕터 신규', diff.chaptersCreate)}
            {list('스테이지 신규', diff.stagesCreate)}
            {list('스테이지 수정(페이지 교체)', diff.stagesUpdate, 'update')}
            {list('오프닝 교체', diff.openingsUpdate, 'update')}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-white/10 px-4 py-3">
          <button className="btn-sm" onClick={onCancel} disabled={busy}>
            취소
          </button>
          <button
            className="btn-sm bg-brand text-white hover:bg-brand-dark disabled:opacity-50"
            onClick={onApply}
            disabled={busy}
          >
            {busy ? '반영 중…' : '적용'}
          </button>
        </div>
      </div>
    </div>
  )
}

type TreeItem = {
  id: string
  label: string
  active: boolean
  onSelect: () => void
  onDelete: () => void
  badge?: string
  badgeTone?: 'boss' | 'finale' | 'opening'
}

function TreeBlock({
  title,
  items,
  onAdd,
  addLabel,
}: {
  title: string
  items: TreeItem[]
  onAdd: (name: string) => void
  addLabel: string
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [q, setQ] = useState('')

  function submit() {
    const v = name.trim()
    if (!v) {
      setAdding(false)
      return
    }
    onAdd(v)
    setName('')
    setAdding(false)
  }

  // 항목이 많을 때만 검색창 노출 (행성/대륙 같은 짧은 목록엔 불필요)
  const searchable = items.length > 8
  const qq = q.trim().toLowerCase()
  const filtered = qq ? items.filter((it) => it.label.toLowerCase().includes(qq)) : items

  return (
    <div className="rounded-lg border border-white/10 bg-neutral-900 p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wide text-white/60">
          {title} <span className="text-white/30">{items.length}</span>
        </h2>
        <button className="btn-xs" onClick={() => setAdding((v) => !v)}>
          {adding ? '취소' : '+ 추가'}
        </button>
      </div>
      {adding && (
        <div className="mb-2 flex gap-1">
          <input
            autoFocus
            className="inp"
            placeholder={addLabel}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
              if (e.key === 'Escape') setAdding(false)
            }}
          />
          <button className="btn-sm shrink-0" onClick={submit}>
            생성
          </button>
        </div>
      )}
      {searchable && (
        <div className="mb-1.5 flex items-center gap-1">
          <input
            className="inp text-xs"
            placeholder={`🔎 ${title} 검색`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button className="btn-xs shrink-0" onClick={() => setQ('')} title="지우기">
              ✕
            </button>
          )}
        </div>
      )}
      <ul className="max-h-64 space-y-1 overflow-y-auto">
        {filtered.map((it) => (
          <li key={it.id} className="flex items-center gap-0.5">
            <button
              className={`min-w-0 flex-1 truncate rounded px-2 py-1 text-left text-sm ${
                it.active ? 'bg-brand/25 text-white' : 'text-white/70 hover:bg-white/5'
              }`}
              onClick={it.onSelect}
            >
              {it.label}
            </button>
            {it.badge && (
              <span
                className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold leading-none ${
                  it.badgeTone === 'boss'
                    ? 'bg-red-500/25 text-red-200'
                    : it.badgeTone === 'opening'
                      ? 'bg-brand/25 text-brand'
                      : 'bg-white/10 text-white/45'
                }`}
              >
                {it.badge}
              </span>
            )}
            <button className="btn-xs text-red-300" onClick={it.onDelete} title="삭제">
              ✕
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="px-2 text-xs text-white/30">없음</li>}
        {items.length > 0 && filtered.length === 0 && (
          <li className="px-2 text-xs text-white/30">검색 결과 없음</li>
        )}
      </ul>
    </div>
  )
}

function AssetPanel({
  onUpload,
  onDelete,
  bgKeys,
  charKeys,
  usedKeys,
}: {
  onUpload: (b: 'backgrounds' | 'characters', files: File[], folder: string) => void
  onDelete: (b: 'backgrounds' | 'characters', key: string) => void
  bgKeys: string[]
  charKeys: string[]
  usedKeys: Set<string>
}) {
  const [query, setQuery] = useState('')
  const [unusedOnly, setUnusedOnly] = useState(false)

  return (
    <div className="space-y-2 rounded-lg border border-white/10 bg-neutral-900 p-3">
      <h2 className="text-xs font-bold uppercase tracking-wide text-white/60">이미지 인벤토리</h2>

      {/* 검색 + 필터 */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          <input
            className="inp text-xs"
            placeholder="🔎 이름 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button className="btn-xs shrink-0" onClick={() => setQuery('')} title="지우기">
              ✕
            </button>
          )}
        </div>
        <label className="flex items-center gap-1.5 text-[11px] text-white/60">
          <input
            type="checkbox"
            className="accent-brand"
            checked={unusedOnly}
            onChange={(e) => setUnusedOnly(e.target.checked)}
          />
          미사용만 보기
        </label>
      </div>

      <AssetGroup
        title="배경"
        bucket="backgrounds"
        keys={bgKeys}
        usedKeys={usedKeys}
        query={query}
        unusedOnly={unusedOnly}
        onUpload={(files, folder) => onUpload('backgrounds', files, folder)}
        onDelete={(k) => onDelete('backgrounds', k)}
      />
      <AssetGroup
        title="캐릭터"
        bucket="characters"
        keys={charKeys}
        usedKeys={usedKeys}
        query={query}
        unusedOnly={unusedOnly}
        transparent
        onUpload={(files, folder) => onUpload('characters', files, folder)}
        onDelete={(k) => onDelete('characters', k)}
      />
    </div>
  )
}

// 키에서 폴더 부분 추출 (bg/ch1/forest.png → 'ch1', bg/forest.png → '')
function folderOf(key: string, prefix: string): string {
  const rest = key.startsWith(prefix + '/') ? key.slice(prefix.length + 1) : key
  const slash = rest.lastIndexOf('/')
  return slash >= 0 ? rest.slice(0, slash) : ''
}

function AssetGroup({
  title,
  bucket,
  keys,
  transparent,
  usedKeys,
  query,
  unusedOnly,
  onUpload,
  onDelete,
}: {
  title: string
  bucket: 'backgrounds' | 'characters'
  keys: string[]
  transparent?: boolean
  usedKeys: Set<string>
  query: string
  unusedOnly: boolean
  onUpload: (files: File[], folder: string) => void
  onDelete: (key: string) => void
}) {
  const prefix = bucket === 'backgrounds' ? 'bg' : 'char'
  const unusedCount = keys.filter((k) => !usedKeys.has(k)).length

  // 검색/필터 적용
  const q = query.trim().toLowerCase()
  const filtering = q !== '' || unusedOnly
  const filtered = keys.filter(
    (k) => (!q || k.toLowerCase().includes(q)) && (!unusedOnly || !usedKeys.has(k)),
  )

  // 폴더별 그룹핑 (루트 '' 먼저, 나머지 가나다순)
  const groups = new Map<string, string[]>()
  for (const k of keys) {
    const f = folderOf(k, prefix)
    if (!groups.has(f)) groups.set(f, [])
    groups.get(f)!.push(k)
  }
  const folders = [...groups.keys()].sort((a, b) =>
    a === '' ? -1 : b === '' ? 1 : a.localeCompare(b),
  )

  function pickFiles() {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? [])
      e.target.value = ''
      if (!files.length) return
      const folder =
        prompt(`'${title}' 업로드 폴더 (선택 — 예: ch1, 비우면 루트)\n${files.length}장 업로드`, '') ??
        null
      if (folder === null) return // 취소
      onUpload(files, folder)
    }
  }

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs text-white/60">
          {title} <span className="text-white/35">({keys.length})</span>
          {unusedCount > 0 && (
            <span className="ml-1 text-white/30">· 미사용 {unusedCount}</span>
          )}
        </span>
        <label className="btn-xs cursor-pointer" title="여러 장 선택 가능">
          + 업로드
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={pickFiles()}
          />
        </label>
      </div>

      {keys.length === 0 ? (
        <p className="px-1 py-2 text-[11px] text-white/30">아직 업로드한 이미지가 없습니다.</p>
      ) : filtering ? (
        // 검색/필터 중 → 폴더 무시하고 결과를 평탄하게
        filtered.length === 0 ? (
          <p className="px-1 py-2 text-[11px] text-white/30">검색 결과 없음</p>
        ) : (
          <div className="space-y-1">
            <p className="px-1 text-[10px] text-white/35">{filtered.length}개</p>
            <ThumbGrid
              keys={filtered}
              bucket={bucket}
              transparent={transparent}
              usedKeys={usedKeys}
              onDelete={onDelete}
            />
          </div>
        )
      ) : folders.length === 1 && folders[0] === '' ? (
        // 폴더가 없으면 그냥 그리드
        <ThumbGrid
          keys={groups.get('')!}
          bucket={bucket}
          transparent={transparent}
          usedKeys={usedKeys}
          onDelete={onDelete}
        />
      ) : (
        // 폴더별 접이식 섹션
        <div className="space-y-1.5">
          {folders.map((f) => (
            <details key={f || '__root'} open className="group">
              <summary className="cursor-pointer list-none rounded bg-white/5 px-2 py-1 text-[11px] font-semibold text-white/70 marker:content-none">
                <span className="text-white/40 group-open:hidden">▸ </span>
                <span className="hidden text-white/40 group-open:inline">▾ </span>
                {f === '' ? '📁 (루트)' : `📁 ${f}`}{' '}
                <span className="text-white/30">({groups.get(f)!.length})</span>
              </summary>
              <div className="mt-1.5">
                <ThumbGrid
                  keys={groups.get(f)!}
                  bucket={bucket}
                  transparent={transparent}
                  usedKeys={usedKeys}
                  onDelete={onDelete}
                />
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  )
}

function ThumbGrid({
  keys,
  bucket,
  transparent,
  usedKeys,
  onDelete,
}: {
  keys: string[]
  bucket: 'backgrounds' | 'characters'
  transparent?: boolean
  usedKeys: Set<string>
  onDelete: (key: string) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {keys.map((k) => (
        <AssetThumb
          key={k}
          bucket={bucket}
          assetKey={k}
          transparent={transparent}
          used={usedKeys.has(k)}
          onDelete={() => onDelete(k)}
        />
      ))}
    </div>
  )
}

function AssetThumb({
  bucket,
  assetKey,
  transparent,
  used,
  onDelete,
}: {
  bucket: 'backgrounds' | 'characters'
  assetKey: string
  transparent?: boolean
  used: boolean
  onDelete: () => void
}) {
  const url = storageUrl(bucket, assetKey)
  const name = assetKey.split('/').pop() ?? assetKey
  return (
    <div
      className={`group relative aspect-square overflow-hidden rounded border bg-neutral-800 transition hover:border-brand ${
        used ? 'border-white/10' : 'border-amber-400/40'
      }`}
    >
      {/* 미사용 배지 */}
      {!used && (
        <span className="absolute left-0.5 top-0.5 z-10 rounded bg-amber-400/90 px-1 text-[8px] font-bold text-neutral-900">
          미사용
        </span>
      )}
      {/* 썸네일 클릭 = 키 복사 */}
      <button
        type="button"
        title={`${assetKey}\n(클릭하면 키 복사)`}
        onClick={() => navigator.clipboard?.writeText(assetKey).catch(() => {})}
        className="absolute inset-0 h-full w-full"
      >
        {url ? (
          <img
            src={url}
            alt={assetKey}
            draggable={false}
            className={`pixelated h-full w-full ${transparent ? 'object-contain p-1' : 'object-cover'}`}
            style={
              transparent
                ? {
                    backgroundImage:
                      'linear-gradient(45deg,#3a3a3a 25%,transparent 25%),linear-gradient(-45deg,#3a3a3a 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#3a3a3a 75%),linear-gradient(-45deg,transparent 75%,#3a3a3a 75%)',
                    backgroundSize: '10px 10px',
                    backgroundPosition: '0 0,0 5px,5px -5px,-5px 0',
                  }
                : undefined
            }
          />
        ) : (
          <span className="flex h-full items-center justify-center text-[9px] text-white/30">
            미설정
          </span>
        )}
      </button>
      {/* 삭제 버튼 — 호버 시 표시 */}
      <button
        type="button"
        title="삭제"
        onClick={onDelete}
        className="absolute right-0.5 top-0.5 z-10 flex h-5 w-5 items-center justify-center rounded bg-black/70 text-xs text-red-300 opacity-0 transition hover:bg-red-500 hover:text-white group-hover:opacity-100"
      >
        ✕
      </button>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-black/70 px-1 py-0.5 text-[9px] text-white/80">
        {name}
      </span>
    </div>
  )
}
