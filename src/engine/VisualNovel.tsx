import { useEffect, useState } from 'react'
import type { StageBundle } from '../lib/types'
import { StageView } from './StageView'
import { DialogueBox } from './DialogueBox'
import { MissionCard } from './MissionCard'
import { useStageFlow, type FlowSection } from './useStageFlow'

type Props = {
  bundle: StageBundle
  // 다음 스테이지로 이동 (slug). null이면 "다음 대륙 예고" 종료.
  onNext: (nextSlug: string | null) => void
  // 미리보기 모드(어드민)에서는 전환을 막고 안내만 표시
  preview?: boolean
  // 미리보기에서 특정 섹션부터 시작
  initialSection?: FlowSection
  // 있으면 좌상단에 "목록" 버튼 표시 (유저 앱 전용, 어드민 미리보기는 미전달)
  onHome?: () => void
}

export function VisualNovel({ bundle, onNext, preview, initialSection, onHome }: Props) {
  const { state, advance, completeMission } = useStageFlow(bundle, initialSection)
  // 스테이지 진입 페이드
  const [entered, setEntered] = useState(false)
  useEffect(() => {
    setEntered(false)
    const t = setTimeout(() => setEntered(true), 20)
    return () => clearTimeout(t)
  }, [bundle.stage.id])

  const tappable = state.canTap
  const isEnd = state.section === 'end'

  return (
    <div
      className={`relative h-full w-full select-none transition-opacity duration-300 ${
        entered ? 'opacity-100' : 'opacity-0'
      }`}
      onClick={() => {
        if (tappable) advance()
      }}
    >
      <StageView
        backgroundKey={state.backgroundKey}
        groundKey={state.groundKey}
        characters={state.characters}
      />

      {/* 상단 바: (옵션) 목록 버튼 + 스테이지 타이틀 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 p-3 text-xs text-white/70">
        {onHome && (
          <button
            className="pointer-events-auto rounded bg-black/50 px-2 py-1 font-semibold text-white/90 transition hover:bg-black/70"
            onClick={(e) => {
              e.stopPropagation()
              onHome()
            }}
          >
            ≡ 목록
          </button>
        )}
        <span className="rounded bg-black/50 px-2 py-1">{bundle.continent.title}</span>
        <span className="truncate rounded bg-black/50 px-2 py-1">{bundle.stage.title}</span>
      </div>

      {/* 대화 / 미션 / 종료 */}
      {(state.section === 'intro' || state.section === 'outro') && (
        <DialogueBox
          speaker={state.speaker}
          isUser={state.speakerIsUser}
          line={state.line}
          emphasize={state.emphasizeLine}
          showTapHint
        />
      )}

      {state.section === 'mission' && state.mission && (
        <MissionCard mission={state.mission} onComplete={completeMission} />
      )}

      {isEnd && (
        <EndScreen
          bundle={bundle}
          preview={preview}
          onNext={() => onNext(bundle.nextStageSlug)}
        />
      )}
    </div>
  )
}

function EndScreen({
  bundle,
  preview,
  onNext,
}: {
  bundle: StageBundle
  preview?: boolean
  onNext: () => void
}) {
  const hasNext = !!bundle.nextStageSlug
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-end bg-gradient-to-t from-black/85 via-black/40 to-transparent p-6 pb-12">
      <div className="mb-6 text-center">
        <p className="text-xs uppercase tracking-widest text-amber-300/70">
          {hasNext ? '다음 이야기' : '다음 대륙 예고'}
        </p>
        <p className="mt-1 text-lg font-bold text-white">
          {hasNext ? bundle.nextStageTitle : '새로운 감각의 대륙이 곧 열립니다…'}
        </p>
      </div>
      {preview ? (
        <p className="rounded-lg bg-white/10 px-4 py-2 text-sm text-white/70">
          (미리보기 — 실제 앱에서는 다음 이야기로 이어집니다)
        </p>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onNext()
          }}
          className="w-full max-w-xs rounded-xl bg-brand py-3 text-base font-bold text-white shadow-lg transition hover:bg-brand-dark active:scale-[0.98]"
        >
          {hasNext ? '다음 이야기로 ▶' : '처음으로'}
        </button>
      )}
    </div>
  )
}
