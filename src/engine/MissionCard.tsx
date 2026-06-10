import type { Mission } from '../lib/types'

// 미션 카드 — 대화창 자리에 등장. CTA 탭 = 즉시 달성 (전부 mock).
// 미정의 type도 일반 mock 카드로 폴백된다(§7).
export function MissionCard({ mission, onComplete }: { mission: Mission; onComplete: () => void }) {
  return (
    <div className="absolute inset-x-0 bottom-0 p-3">
      <div className="rounded-2xl border border-brand/40 bg-black/80 p-4 shadow-xl shadow-black/40 backdrop-blur-md">
        <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
          <span className="rounded bg-brand px-2 py-0.5 text-white">미션</span>
          <span className="text-brand">{mission.type}</span>
        </div>
        <p className="mb-4 text-base font-semibold leading-relaxed text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          {mission.label}
        </p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onComplete()
          }}
          className="w-full rounded-xl bg-brand py-3 text-base font-bold text-white shadow-lg transition hover:bg-brand-dark active:scale-[0.98]"
        >
          {mission.cta}
        </button>
      </div>
    </div>
  )
}
