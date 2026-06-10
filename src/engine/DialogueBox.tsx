// 하단 대화창: 화자 이름표 + 현재 문장. 탭하면 다음으로.
export function DialogueBox({
  speaker,
  line,
  emphasize,
  showTapHint,
}: {
  speaker: string | null
  line: string
  emphasize?: boolean // outro 마지막 문장(다음 미끼) 강조
  showTapHint?: boolean
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3">
      <div className="relative rounded-2xl border border-white/10 bg-black/75 p-4 pb-6 backdrop-blur-sm">
        {speaker ? (
          <div className="absolute -top-3 left-4 rounded-md bg-brand px-3 py-1 text-sm font-bold text-white shadow">
            {speaker}
          </div>
        ) : null}
        <p
          key={line}
          className={`mt-1 min-h-[3.5rem] animate-fadeIn text-[15px] leading-relaxed ${
            emphasize ? 'animate-baitPulse font-semibold text-amber-200' : 'text-white/95'
          }`}
        >
          {line}
        </p>
        {showTapHint ? (
          <span className="absolute bottom-2 right-4 animate-pulse text-xs text-white/50">
            ▼ 탭
          </span>
        ) : null}
      </div>
    </div>
  )
}
