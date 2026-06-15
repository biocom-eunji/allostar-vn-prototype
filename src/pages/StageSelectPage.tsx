import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getStoryOutline, type OutlinePlanet } from '../lib/dataSource'
import { PhoneFrame } from '../ui/PhoneFrame'

export function StageSelectPage() {
  const navigate = useNavigate()
  const [outline, setOutline] = useState<OutlinePlanet[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getStoryOutline()
      .then((o) => alive && setOutline(o))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      alive = false
    }
  }, [])

  return (
    <PhoneFrame>
      <div className="absolute inset-0 overflow-y-auto bg-gradient-to-b from-[#14131c] to-[#0a0a10] text-white">
        {/* 헤더 */}
        <div className="sticky top-0 z-10 border-b border-white/10 bg-[#14131c]/90 px-5 py-4 backdrop-blur">
          <p className="text-[11px] uppercase tracking-[0.2em] text-brand/80">ALLOSTAR</p>
          <h1 className="text-xl font-bold">이야기 선택</h1>
        </div>

        <div className="space-y-6 p-4 pb-10">
          {error && <p className="rounded bg-red-900/40 p-3 text-sm text-red-200">{error}</p>}
          {!outline && !error && <p className="p-6 text-center text-white/50">불러오는 중…</p>}

          {outline?.map((planet) => (
            <section key={planet.id} className="space-y-4">
              {/* 행성 */}
              <div className="flex items-center gap-2 border-b border-white/10 pb-1">
                <span className="text-base">🪐</span>
                <h2 className="text-xl font-extrabold tracking-wide">{planet.title}</h2>
              </div>

              {planet.continents.length === 0 && (
                <p className="px-1 text-xs text-white/30">아직 대륙이 없습니다.</p>
              )}

              {planet.continents.map((cont) => (
            <div key={cont.id} className="pl-1">
              {/* 대륙 */}
              <div className="mb-2 flex items-center gap-2">
                <h3 className="text-lg font-bold">{cont.title}</h3>
                {cont.senseTheme && (
                  <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-semibold text-brand">
                    {cont.senseTheme}
                  </span>
                )}
              </div>

              {cont.chapters.map((ch) => (
                <div key={ch.id} className="mb-4">
                  {/* 챕터 */}
                  <div className="mb-1.5 flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-white/70">{ch.title}</h3>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        ch.isFree ? 'bg-brand/20 text-brand' : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {ch.isFree ? '무료' : '멤버십'}
                    </span>
                  </div>

                  {/* 챕터 시작 — 오프닝 있으면 오프닝부터, 없으면 첫 스테이지로 */}
                  {ch.firstStageSlug && (
                    <button
                      onClick={() =>
                        navigate(
                          ch.hasOpening ? `/opening/${ch.id}` : `/play/${ch.firstStageSlug}`,
                        )
                      }
                      className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-bold text-white shadow-lg transition hover:bg-brand-dark active:scale-[0.99]"
                    >
                      {ch.hasOpening ? '▶ 챕터 시작 (오프닝부터)' : '▶ 챕터 시작'}
                    </button>
                  )}

                  {/* 스테이지 카드 */}
                  <ul className="space-y-1.5">
                    {ch.stages.map((s, i) => (
                      <li key={s.slug}>
                        <button
                          onClick={() => navigate(`/play/${s.slug}`)}
                          className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 text-left transition hover:border-brand/50 hover:bg-white/[0.08] active:scale-[0.99]"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/15 text-sm font-bold text-brand">
                            {i + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-white">
                              {s.title}
                            </span>
                            {s.hasMission && (
                              <span className="text-[11px] text-brand/70">미션 포함</span>
                            )}
                          </span>
                          <span className="shrink-0 text-white/30">▶</span>
                        </button>
                      </li>
                    ))}
                    {ch.stages.length === 0 && (
                      <li className="px-2 text-xs text-white/30">스테이지가 없습니다.</li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
              ))}
            </section>
          ))}

          {outline && outline.length === 0 && (
            <p className="p-6 text-center text-white/50">아직 이야기가 없습니다.</p>
          )}
        </div>
      </div>
    </PhoneFrame>
  )
}
