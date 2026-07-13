import { useState } from 'react'
import type { Mission } from '../lib/types'

const isBoss = (m: Mission) => m.type.split('\n').some((t) => t.trim() === 'boss_challenge')

// 종합 문진류(필수 강조 대상): 글로우=뷰티, 가이아=다이어트
const SURVEY_TYPES = new Set(['beauty_survey', 'diet_survey'])

// 미션 타입 → 사용자 화면 "~하러 가기" 문구. 미정의 타입은 폴백 처리.
const ACTION_LABELS: Record<string, string> = {
  beauty_survey: '뷰티 종합 문진 하러 가기',
  diet_survey: '다이어트 종합 문진 하러 가기',
  growth_stats_view: '인벤토리 보러 가기',
  garden_tour_view: '홈 화면 둘러보러 가기',
  meal_record: '식단 기록하러 가기',
  sleep_record: '수면 기록하러 가기',
  fasting_record: '단식 기록하러 가기',
  supplement_record: '영양제 기록하러 가기',
  trigger_avoid: '식단 기록하러 가기',
  light_stats_view: '인벤토리 보러 가기',
  achievement_show: '업적/스트릭 보러 가기',
  ai_persona_chat: '코치와 대화하러 가기',
  ai_chat: '코치와 대화하러 가기',
  column_view: '콘텐츠 읽으러 가기',
  content_browse: '콘텐츠 둘러보러 가기',
  stage_tour_view: '홈 화면 둘러보러 가기',
  boss_challenge: '보스전 도전하러 가기',
  chapter_finale: '챕터 마무리하러 가기',
  // 알로스타/가이아 등 기타
  meal_goal_achieve: '식단 기록하러 가기',
  point_history_view: '포인트 내역 보러 가기',
  attendance_2days: '앱 접속하기',
  challenge_detail_view: '챌린지 보러 가기',
  report_view: '심층 리포트 보러 가기',
  meal_stats_view: '식단 통계 보러 가기',
  sleep_stats_view: '수면 통계 보러 가기',
  fasting_stats_view: '단식 통계 보러 가기',
  goal_tab_view: '목표 탭 보러 가기',
  push_alarm_on: '알림 설정하러 가기',
  bico_inventory_show: '인벤토리 보러 가기',
  bubble_skin_change: '말풍선 스킨 바꾸러 가기',
  supplement_browse: '영양제 둘러보러 가기',
  activity_check: '활동 확인하러 가기',
}
const actionLabel = (t: string) => ACTION_LABELS[t.trim()] || `${t.trim()} 하러 가기`

// 미션 카드 — 대화창 자리에 등장. CTA 탭 = 즉시 달성 (전부 mock).
// type이 멀티라인이면 콤보 미션 → 각 항목을 "~하러 가기" 리스트로 보여준다(문진 필수 인지).
// 보스전(type=boss_challenge)은 clearRate 확률로 성공/실패를 굴려, 실패 시 재도전.
export function MissionCard({ mission, onComplete }: { mission: Mission; onComplete: () => void }) {
  const boss = isBoss(mission)
  const [result, setResult] = useState<'win' | 'lose' | null>(null)

  // 콤보 구성 → 할 일 리스트. 같은 화면(=같은 문구)으로 매핑되는 type은 한 줄로 합침(탭 분리 없음).
  const tasks: { label: string; must: boolean }[] = []
  const seenLabels = new Set<string>()
  for (const t of mission.type.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const label = actionLabel(t)
    if (seenLabels.has(label)) continue
    seenLabels.add(label)
    tasks.push({ label, must: SURVEY_TYPES.has(t) })
  }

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
            {boss ? '👑 보스전' : '오늘의 미션'}
          </span>
          {boss && (
            <span className="ml-auto text-white/50">클리어 {mission.clearRate ?? 100}%</span>
          )}
        </div>
        <p className="mb-3 text-base font-semibold leading-relaxed text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          {mission.label}
        </p>

        {/* 할 일 리스트 — 콤보의 각 미션을 "~하러 가기"로. beauty_survey는 필수 강조 */}
        <ul className="mb-4 space-y-1.5">
          {tasks.map((t) => (
            <li
              key={t.label}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm ${
                t.must ? 'bg-brand/15 font-semibold text-brand' : 'bg-white/5 text-white/90'
              }`}
            >
              <span className={t.must ? 'text-brand' : 'text-white/40'}>›</span>
              <span className="flex-1">{t.label}</span>
              {t.must && (
                <span className="rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
                  필수
                </span>
              )}
            </li>
          ))}
        </ul>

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
