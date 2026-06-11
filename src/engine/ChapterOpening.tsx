import { useState } from 'react'
import type { OpeningSlide } from '../lib/types'
import { AssetImage } from './AssetImage'

// 챕터 오프닝 — 웹툰식. 풀스크린 이미지 1장 + 나래이션, 탭하면 다음 장.
export function ChapterOpening({
  slides,
  title,
  onDone,
}: {
  slides: OpeningSlide[]
  title?: string
  onDone: () => void
}) {
  const [i, setI] = useState(0)
  const slide = slides[i]
  const last = i >= slides.length - 1

  function advance() {
    if (last) onDone()
    else setI(i + 1)
  }

  if (!slide) {
    // 오프닝이 비어있으면 즉시 종료
    onDone()
    return null
  }

  return (
    <div
      className="relative h-full w-full select-none bg-black"
      onClick={advance}
    >
      {/* 배경 이미지 */}
      <AssetImage
        key={slide.background_key + i}
        bucket="backgrounds"
        assetKey={slide.background_key}
        className="pixelated absolute inset-0 h-full w-full animate-fadeIn object-cover"
      />
      {/* 가독성용 어두운 그라데이션 */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/40" />

      {/* 상단: 진행 점 + 스킵 */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">
        <div className="flex gap-1">
          {slides.map((_, n) => (
            <span
              key={n}
              className={`h-1.5 rounded-full transition-all ${
                n === i ? 'w-5 bg-brand' : 'w-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>
        <button
          className="pointer-events-auto rounded bg-black/50 px-2 py-1 text-xs font-semibold text-white/80 transition hover:bg-black/70"
          onClick={(e) => {
            e.stopPropagation()
            onDone()
          }}
        >
          건너뛰기 ▶▶
        </button>
      </div>

      {/* 챕터 타이틀(첫 장에만 은은하게) */}
      {i === 0 && title && (
        <div className="absolute inset-x-0 top-1/3 text-center">
          <p className="animate-fadeIn text-2xl font-bold tracking-wide text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {title}
          </p>
        </div>
      )}

      {/* 하단 나래이션 */}
      <div className="absolute inset-x-0 bottom-0 p-4 pb-8">
        <p
          key={slide.text + i}
          className="mx-auto max-w-prose animate-slideUp text-center text-[16px] font-medium leading-relaxed text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
        >
          {slide.text}
        </p>
        <p className="mt-3 text-center text-xs text-white/50">
          {last ? '탭하여 시작 ▶' : '탭하여 계속 ▼'}
        </p>
      </div>
    </div>
  )
}
