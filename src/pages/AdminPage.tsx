import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isSupabaseConfigured, storageUrl } from '../lib/supabase'
import type { Chapter, Continent, Stage } from '../lib/types'
import {
  deleteAsset,
  deleteChapter,
  deleteContinent,
  deleteStage,
  listChapters,
  listContinents,
  listStages,
  listStorageKeys,
  uploadAsset,
  upsertChapter,
  upsertContinent,
  upsertStage,
} from '../lib/adminApi'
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

function AdminConsole({ onSignOut }: { onSignOut: () => void }) {
  const [continents, setContinents] = useState<Continent[]>([])
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [selCont, setSelCont] = useState<Continent | null>(null)
  const [selChap, setSelChap] = useState<Chapter | null>(null)
  const [selStage, setSelStage] = useState<Stage | null>(null)
  const [bgKeys, setBgKeys] = useState<string[]>([])
  const [charKeys, setCharKeys] = useState<string[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [importNonce, setImportNonce] = useState(0) // import 후 열린 에디터 강제 리로드
  const [editingOpening, setEditingOpening] = useState(false) // 챕터 오프닝 편집 모드

  const refreshAssets = useCallback(async () => {
    try {
      setBgKeys(await listStorageKeys('backgrounds'))
      setCharKeys(await listStorageKeys('characters'))
    } catch (e) {
      setErr(String(e))
    }
  }, [])

  const refreshContinents = useCallback(async () => {
    setContinents(await listContinents())
  }, [])

  useEffect(() => {
    refreshContinents().catch((e) => setErr(String(e)))
    refreshAssets()
  }, [refreshContinents, refreshAssets])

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

  // 첫 진입 시 대륙 → 챕터 → 스테이지 첫 항목 자동 선택 (선택된 게 없을 때만)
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
    await refreshContinents()
    if (selCont) setChapters(await listChapters(selCont.id))
    if (selChap) setStages(await listStages(selChap.id))
    setImportNonce((n) => n + 1)
  }

  // ── 생성 핸들러 ──
  async function addContinent() {
    const title = prompt('대륙 제목 (예: 별빛 숲)')
    if (!title) return
    const slug = prompt('slug (예: starlight-forest)') ?? ''
    const sense_theme = prompt('감각 테마 (예: 색)') ?? ''
    await upsertContinent({ title, slug, sense_theme, order_index: continents.length + 1 })
    await refreshContinents()
  }
  async function addChapter() {
    if (!selCont) return
    const title = prompt('챕터 제목')
    if (!title) return
    const slug = prompt('slug') ?? ''
    await upsertChapter({
      continent_id: selCont.id,
      title,
      slug,
      order_index: chapters.length + 1,
      is_free: true,
    })
    setChapters(await listChapters(selCont.id))
  }
  async function addStage() {
    if (!selChap) return
    const title = prompt('스테이지 제목 (예: 1-2 소리의 첫 울림)')
    if (!title) return
    const slug = prompt('slug (URL, 고유해야 함)') ?? ''
    const created = await upsertStage({
      chapter_id: selChap.id,
      title,
      slug,
      order_index: stages.length + 1,
      mission: { type: 'content_browse', label: '', cta: '확인', mock: true },
    })
    await reloadStages()
    setSelStage(created)
  }

  async function onUpload(bucket: 'backgrounds' | 'characters', file: File) {
    const prefix = bucket === 'backgrounds' ? 'bg' : 'char'
    const suggested = `${prefix}/${file.name.replace(/\.[^.]+$/, '')}`
    const key = prompt('에셋 키 (확장자 제외 권장)', suggested)
    if (!key) return
    // 확장자 보존
    const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')) : ''
    await uploadAsset(bucket, key.endsWith(ext) ? key : key + ext, file)
    await refreshAssets()
    alert(`업로드 완료: ${key}`)
  }

  async function onDeleteAsset(bucket: 'backgrounds' | 'characters', key: string) {
    if (!confirm(`이미지 '${key}' 를 삭제할까요?\n이 키를 쓰는 페이지는 placeholder로 표시됩니다.`))
      return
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
        <h1 className="text-base font-bold">알로스타 어드민</h1>
        <div className="flex items-center gap-3 text-sm">
          <ExcelImport onDone={refreshAfterImport} onError={setErr} />
          <ExcelExport selCont={selCont} selChap={selChap} onError={setErr} />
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
            title="대륙"
            onAdd={addContinent}
            items={continents.map((c) => ({
              id: c.id,
              label: c.title,
              active: selCont?.id === c.id,
              onSelect: () => {
                setSelCont(c)
                setSelChap(null)
                setSelStage(null)
              },
              onDelete: async () => {
                if (!confirm(`'${c.title}' 삭제? (하위 전부 삭제)`)) return
                await deleteContinent(c.id)
                setSelCont(null)
                await refreshContinents()
              },
            }))}
          />
          {selCont && (
            <TreeBlock
              title="챕터"
              onAdd={addChapter}
              items={chapters.map((ch) => ({
                id: ch.id,
                label: ch.title,
                active: selChap?.id === ch.id,
                onSelect: () => {
                  setSelChap(ch)
                  setSelStage(null)
                },
                onDelete: async () => {
                  if (!confirm(`'${ch.title}' 삭제?`)) return
                  await deleteChapter(ch.id)
                  setSelChap(null)
                  setChapters(await listChapters(selCont.id))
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
              onClick={() => setEditingOpening((v) => !v)}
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
              onAdd={addStage}
              items={stages.map((s) => ({
                id: s.id,
                label: s.title,
                active: selStage?.id === s.id,
                onSelect: () => setSelStage(s),
                onDelete: async () => {
                  if (!confirm(`'${s.title}' 삭제?`)) return
                  await deleteStage(s.id)
                  if (selStage?.id === s.id) setSelStage(null)
                  await reloadStages()
                },
              }))}
            />
          )}

          <AssetPanel
            onUpload={onUpload}
            onDelete={onDeleteAsset}
            bgKeys={bgKeys}
            charKeys={charKeys}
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
          />
        ) : (
          <div className="col-span-2 flex items-center justify-center rounded-lg border border-dashed border-white/15 text-white/40">
            왼쪽에서 대륙 → 챕터 → 스테이지를 선택하거나 새로 만드세요.
          </div>
        )}
      </div>
    </div>
  )
}

// 엑셀 다운로드 — 범위 선택(전체/현재 대륙/현재 챕터) + 버튼
function ExcelExport({
  selCont,
  selChap,
  onError,
}: {
  selCont: Continent | null
  selChap: Chapter | null
  onError: (m: string) => void
}) {
  const [scopeKind, setScopeKind] = useState<'all' | 'continent' | 'chapter'>('all')
  const [busy, setBusy] = useState(false)

  // 선택 해제되면 범위를 전체로 되돌림
  const effectiveKind =
    (scopeKind === 'continent' && !selCont) || (scopeKind === 'chapter' && !selChap)
      ? 'all'
      : scopeKind

  async function download() {
    setBusy(true)
    try {
      let scope: ExportScope
      if (effectiveKind === 'continent' && selCont) scope = { kind: 'continent', continentId: selCont.id }
      else if (effectiveKind === 'chapter' && selChap) scope = { kind: 'chapter', chapterId: selChap.id }
      else scope = { kind: 'all' }
      // xlsx는 무거우므로 클릭 시점에만 동적 로드(코드 스플리팅)
      const { exportStoryExcel } = await import('../admin/exportExcel')
      const n = await exportStoryExcel(scope)
      if (n === 0) onError('내보낼 페이지가 없습니다.')
    } catch (e) {
      onError(`엑셀 내보내기 실패: ${e instanceof Error ? e.message : String(e)}`)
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
function ExcelImport({ onDone, onError }: { onDone: () => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false)

  async function onFile(file: File) {
    setBusy(true)
    try {
      const { parseStoryExcel, applyStoryImport } = await import('../admin/importExcel')
      const { stages, totalPages } = await parseStoryExcel(file)
      if (stages.length === 0) {
        onError('업로드할 데이터가 없습니다.')
        return
      }
      const ok = confirm(
        `엑셀을 스토리에 반영합니다 (병합 모드).\n\n` +
          `· 스테이지 ${stages.length}개 / 페이지 ${totalPages}개\n` +
          `· 같은 slug의 스테이지는 페이지가 파일 내용으로 교체됩니다\n` +
          `· 파일에 없는 기존 콘텐츠는 그대로 유지됩니다\n\n` +
          `계속할까요?`,
      )
      if (!ok) return
      const s = await applyStoryImport(stages)
      onDone()
      alert(
        `반영 완료 ✓\n` +
          `대륙 +${s.continentsCreated} · 챕터 +${s.chaptersCreated}\n` +
          `스테이지 신규 ${s.stagesCreated} · 수정 ${s.stagesUpdated}\n` +
          `페이지 ${s.pagesWritten}개`,
      )
    } catch (e) {
      onError(`엑셀 업로드 실패: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <label className="btn-sm cursor-pointer whitespace-nowrap" title="다운로드 양식 그대로 업로드">
      {busy ? '반영 중…' : '⬆ 엑셀'}
      <input
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = '' // 같은 파일 재업로드 가능하도록 리셋
          if (f) onFile(f)
        }}
      />
    </label>
  )
}

type TreeItem = {
  id: string
  label: string
  active: boolean
  onSelect: () => void
  onDelete: () => void
}

function TreeBlock({
  title,
  items,
  onAdd,
}: {
  title: string
  items: TreeItem[]
  onAdd: () => void
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-neutral-900 p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wide text-white/60">{title}</h2>
        <button className="btn-xs" onClick={onAdd}>
          + 추가
        </button>
      </div>
      <ul className="space-y-1">
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-1">
            <button
              className={`flex-1 truncate rounded px-2 py-1 text-left text-sm ${
                it.active ? 'bg-brand/25 text-white' : 'text-white/70 hover:bg-white/5'
              }`}
              onClick={it.onSelect}
            >
              {it.label}
            </button>
            <button className="btn-xs text-red-300" onClick={it.onDelete}>
              ✕
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="px-2 text-xs text-white/30">없음</li>}
      </ul>
    </div>
  )
}

function AssetPanel({
  onUpload,
  onDelete,
  bgKeys,
  charKeys,
}: {
  onUpload: (b: 'backgrounds' | 'characters', f: File) => void
  onDelete: (b: 'backgrounds' | 'characters', key: string) => void
  bgKeys: string[]
  charKeys: string[]
}) {
  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-neutral-900 p-3">
      <h2 className="text-xs font-bold uppercase tracking-wide text-white/60">이미지 인벤토리</h2>

      <AssetGroup
        title="배경"
        bucket="backgrounds"
        keys={bgKeys}
        onUpload={(f) => onUpload('backgrounds', f)}
        onDelete={(k) => onDelete('backgrounds', k)}
      />
      <AssetGroup
        title="캐릭터"
        bucket="characters"
        keys={charKeys}
        transparent
        onUpload={(f) => onUpload('characters', f)}
        onDelete={(k) => onDelete('characters', k)}
      />
    </div>
  )
}

function AssetGroup({
  title,
  bucket,
  keys,
  transparent,
  onUpload,
  onDelete,
}: {
  title: string
  bucket: 'backgrounds' | 'characters'
  keys: string[]
  transparent?: boolean
  onUpload: (f: File) => void
  onDelete: (key: string) => void
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs text-white/60">
          {title} <span className="text-white/35">({keys.length})</span>
        </span>
        <label className="btn-xs cursor-pointer">
          + 업로드
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) onUpload(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
      </div>
      {keys.length === 0 ? (
        <p className="px-1 py-2 text-[11px] text-white/30">아직 업로드한 이미지가 없습니다.</p>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          {keys.map((k) => (
            <AssetThumb
              key={k}
              bucket={bucket}
              assetKey={k}
              transparent={transparent}
              onDelete={() => onDelete(k)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function AssetThumb({
  bucket,
  assetKey,
  transparent,
  onDelete,
}: {
  bucket: 'backgrounds' | 'characters'
  assetKey: string
  transparent?: boolean
  onDelete: () => void
}) {
  const url = storageUrl(bucket, assetKey)
  const name = assetKey.split('/').pop() ?? assetKey
  return (
    <div className="group relative aspect-square overflow-hidden rounded border border-white/10 bg-neutral-800 transition hover:border-brand">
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
