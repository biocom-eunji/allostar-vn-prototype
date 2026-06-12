// 하단 대화창: 화자 이름표 + 현재 문장. 탭하면 다음으로.
// 색 규칙: 화자 없음=내레이션(흰색) / 화자 있음=흰색 / 사용자(주인공)=노란색
export function DialogueBox({
  speaker,
  isUser,
  line,
  emphasize,
  showTapHint,
}: {
  speaker: string | null
  isUser?: boolean // 화자가 사용자(주인공) → 노란색
  line: string
  emphasize?: boolean // outro 마지막 문장(다음 미끼) 강조
  showTapHint?: boolean
}) {
  const textColor = isUser ? 'text-yellow-300' : 'text-white/95'
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3">
      <div className="relative rounded-2xl border border-white/10 bg-black/75 p-4 pb-6 backdrop-blur-sm">
        {speaker ? (
          <div
            className={`absolute -top-3 left-4 rounded-md px-3 py-1 text-sm font-bold shadow ${
              isUser ? 'bg-yellow-400 text-neutral-900' : 'bg-brand text-white'
            }`}
          >
            {speaker}
          </div>
        ) : null}
        <p
          key={line}
          className={`mt-1 min-h-[3.5rem] animate-fadeIn text-[15px] leading-relaxed ${textColor} ${
            emphasize ? 'animate-baitPulse font-semibold' : ''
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
