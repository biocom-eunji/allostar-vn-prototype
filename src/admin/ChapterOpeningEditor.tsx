import { useEffect, useRef, useState } from 'react'
import type { Chapter, OpeningSlide } from '../lib/types'
import { errMsg, updateChapterOpening } from '../lib/adminApi'
import { ChapterOpening } from '../engine/ChapterOpening'
import { AssetSelect } from './AssetSelect'

// 챕터 오프닝 편집기 — 이미지 n장 + 나래이션, 추가/삭제/순서변경 + 라이브 미리보기
export function ChapterOpeningEditor({
  chapter,
  bgKeys,
  onClose,
  onSaved,
  onDirtyChange,
}: {
  chapter: Chapter
  bgKeys: string[]
  onClose: () => void
  onSaved: () => void
  onDirtyChange?: (dirty: boolean) => void
}) {
  const [slides, setSlides] = useState<OpeningSlide[]>([])
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)
  const baselineRef = useRef<string>('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const init = (chapter.opening ?? []).map((s) => ({ ...s }))
    setSlides(init)
    baselineRef.current = JSON.stringify(init)
    setLoaded(true)
    setMsg(null)
  }, [chapter.id])

  const dirty = loaded && JSON.stringify(slides) !== baselineRef.current
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  function patch(i: number, p: Partial<OpeningSlide>) {
    setSlides((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...p } : s)))
  }
  function add() {
    setSlides((prev) => [...prev, { background_key: '', text: '' }])
  }
  function remove(i: number) {
    setSlides((prev) => prev.filter((_, idx) => idx !== i))
  }
  function move(i: number, dir: -1 | 1) {
    setSlides((prev) => {
      const j = i + dir
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  async function save() {
    setSaving(true)
    setMsg(null)
    try {
      // 빈 슬라이드(이미지·텍스트 모두 빈) 제거
      const clean = slides.filter((s) => s.background_key.trim() || s.text.trim())
      await updateChapterOpening(chapter.id, clean)
      setSlides(clean)
      baselineRef.current = JSON.stringify(clean)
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
        if (!saving && dirty) save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <>
      {/* 가운데: 슬라이드 편집 */}
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto pr-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-lg font-bold text-white">
            🎬 {chapter.title} — 오프닝
          </h2>
          <button className="btn-sm shrink-0" onClick={onClose}>
            닫기
          </button>
        </div>
        <p className="-mt-1 text-[11px] text-white/40">
          웹툰식 오프닝. 이미지 1장 + 나래이션이 한 장씩 탭으로 넘어갑니다. 챕터 시작 시 재생.
        </p>

        <div className="flex items-center gap-2">
          <button className="btn-sm" onClick={add}>
            + 슬라이드
          </button>
          <span className="text-xs text-white/40">{slides.length}장</span>
        </div>

        <div className="space-y-2">
          {slides.map((s, i) => (
            <div key={i} className="rounded-lg border border-white/10 bg-neutral-900 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-brand">#{i + 1}</span>
                <div className="flex gap-1">
                  <button className="btn-xs" onClick={() => move(i, -1)} title="위로">
                    ↑
                  </button>
                  <button className="btn-xs" onClick={() => move(i, 1)} title="아래로">
                    ↓
                  </button>
                  <button className="btn-xs text-red-300" onClick={() => remove(i)} title="삭제">
                    ✕
                  </button>
                </div>
              </div>
              <label className="mb-2 block">
                <span className="mb-1 block text-xs text-white/50">배경 이미지</span>
                <AssetSelect
                  value={s.background_key}
                  options={bgKeys}
                  onChange={(v) => patch(i, { background_key: v })}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-white/50">나래이션</span>
                <textarea
                  className="inp min-h-[60px] leading-relaxed"
                  value={s.text}
                  onChange={(e) => patch(i, { text: e.target.value })}
                />
              </label>
            </div>
          ))}
          {slides.length === 0 && (
            <div className="rounded-lg border border-dashed border-white/15 p-6 text-center text-sm text-white/40">
              오프닝 슬라이드가 없습니다. [+ 슬라이드]로 추가하세요.
            </div>
          )}
        </div>
      </div>

      {/* 오른쪽: 라이브 미리보기 + sticky 저장 */}
      <div className="flex min-h-0 flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white/50">라이브 미리보기</span>
          <button className="btn-xs" onClick={() => setPreviewNonce((n) => n + 1)}>
            ↻ 처음부터
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-start justify-center overflow-hidden">
          <div className="relative aspect-[9/16] h-full max-h-full overflow-hidden rounded-2xl ring-1 ring-white/10">
            {slides.some((s) => s.background_key || s.text) ? (
              <ChapterOpening
                key={previewNonce + '|' + JSON.stringify(slides)}
                slides={slides.filter((s) => s.background_key || s.text)}
                title={chapter.title}
                onDone={() => setPreviewNonce((n) => n + 1)}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-white/30">
                슬라이드를 추가하면 미리보기가 표시됩니다.
              </div>
            )}
          </div>
        </div>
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
            disabled={saving}
            onClick={save}
          >
            {saving ? '저장 중…' : dirty ? '오프닝 저장 *' : '저장됨'}
          </button>
          {msg && (
            <p
              className={`break-words text-xs ${msg.startsWith('저장 실패') ? 'text-red-300' : 'text-white/70'}`}
            >
              {msg}
            </p>
          )}
        </div>
      </div>
    </>
  )
}
