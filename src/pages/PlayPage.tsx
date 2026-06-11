import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getFirstStageSlug, getStageBundle } from '../lib/dataSource'
import type { StageBundle } from '../lib/types'
import { VisualNovel } from '../engine/VisualNovel'
import { PhoneFrame } from '../ui/PhoneFrame'

export function PlayPage() {
  const { stageSlug } = useParams<{ stageSlug?: string }>()
  const navigate = useNavigate()
  const [bundle, setBundle] = useState<StageBundle | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError(null)
    ;(async () => {
      try {
        const slug = stageSlug ?? (await getFirstStageSlug())
        if (!slug) {
          if (alive) setError('스토리 데이터가 없습니다. 시드를 확인하세요.')
          return
        }
        const b = await getStageBundle(slug)
        if (!alive) return
        if (!b) setError(`스테이지를 찾을 수 없습니다: ${slug}`)
        else setBundle(b)
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [stageSlug])

  return (
    <PhoneFrame>
      {loading && <CenterMsg>불러오는 중…</CenterMsg>}
      {error && <CenterMsg tone="error">{error}</CenterMsg>}
      {!loading && !error && bundle && (
        <VisualNovel
          key={bundle.stage.id}
          bundle={bundle}
          onHome={() => navigate('/')}
          onNext={(nextSlug) => {
            // 다음이 새 챕터(오프닝 있음)면 오프닝 먼저 재생
            if (bundle.nextChapterOpeningId) navigate(`/opening/${bundle.nextChapterOpeningId}`)
            else if (nextSlug) navigate(`/play/${nextSlug}`)
            else navigate('/')
          }}
        />
      )}
    </PhoneFrame>
  )
}

function CenterMsg({
  children,
  tone,
}: {
  children: React.ReactNode
  tone?: 'error'
}) {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
      <p className={tone === 'error' ? 'text-red-300' : 'text-white/70'}>{children}</p>
    </div>
  )
}
