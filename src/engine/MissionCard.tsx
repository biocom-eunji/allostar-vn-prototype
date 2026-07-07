import { useState } from 'react'
import type { Mission } from '../lib/types'

const isBoss = (m: Mission) => m.type.split('\n').some((t) => t.trim() === 'boss_challenge')

// 미션 카드 — 대화창 자리에 등장. CTA 탭 = 즉시 달성 (전부 mock).
// 보스전(type=boss_challenge)은 clearRate 확률로 성공/실패를 굴려, 실패 시 재도전.
// 미정의 type도 일반 mock 카드로 폴백된다(§7).
export function MissionCard({ mission, onComplete }: { mission: Mission; onComplete: () => void }) {
  const boss = isBoss(mission)
  // null=미도전, 'win'/'lose'=판정 결과
  const [result, setResult] = useState<'win' | 'lose' | null>(null)

  function challenge(e: React.MouseEvent) {
    e.stopPropagation()
    const rate = mission.clearRate ?? 100
    setResult(Math.random() * 100 < rate ? 'win' : 'lose')
  }

  return (
    <div className="absolute inset-x-0 bottom-0 p-3">
      <div
        className={`rounded-2xl border bg-black/80 p-4 shadow-xl shadow-black/40 backdrop-blur-md ${
          boss ? 'border-red-500/50' : 'border-brand/40'
        }`}
      >
        <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
          <span className={`rounded px-2 py-0.5 text-white ${boss ? 'bg-red-500' : 'bg-brand'}`}>
            {boss ? '👑 보스전' : '미션'}
          </span>
          <span className={boss ? 'text-red-300' : 'text-brand'}>{mission.type.split('\n')[0]}</span>
          {boss && (
            <span className="ml-auto text-white/50">클리어 {mission.clearRate ?? 100}%</span>
          )}
        </div>
        <p className="mb-4 text-base font-semibold leading-relaxed text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          {mission.label}
        </p>

        {/* 일반 미션: CTA=즉시 달성 */}
        {!boss && (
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
        )}

        {/* 보스전: 미도전 → 도전 버튼(확률 롤) */}
        {boss && result === null && (
          <button
            type="button"
            onClick={challenge}
            className="w-full rounded-xl bg-red-500 py-3 text-base font-bold text-white shadow-lg transition hover:bg-red-600 active:scale-[0.98]"
          >
            {mission.cta || '도전'}
          </button>
        )}

        {/* 보스전: 성공 */}
        {boss && result === 'win' && (
          <div className="space-y-3">
            {mission.successText && (
              <p className="rounded-lg bg-emerald-500/15 p-3 text-sm leading-relaxed text-emerald-200">
                ✨ {mission.successText}
              </p>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onComplete()
              }}
              className="w-full rounded-xl bg-emerald-500 py-3 text-base font-bold text-white shadow-lg transition hover:bg-emerald-600 active:scale-[0.98]"
            >
              계속
            </button>
          </div>
        )}

        {/* 보스전: 실패 → 재도전 */}
        {boss && result === 'lose' && (
          <div className="space-y-3">
            <p className="rounded-lg bg-red-500/15 p-3 text-sm leading-relaxed text-red-200">
              💥 {mission.failText || '아쉽게 실패했어요. 다시 도전해 볼까요?'}
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setResult(null)
              }}
              className="w-full rounded-xl bg-red-500 py-3 text-base font-bold text-white shadow-lg transition hover:bg-red-600 active:scale-[0.98]"
            >
              재도전
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
