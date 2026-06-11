import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getChapterOpening, type ChapterOpeningData } from '../lib/dataSource'
import { ChapterOpening } from '../engine/ChapterOpening'
import { PhoneFrame } from '../ui/PhoneFrame'

export function ChapterOpeningPage() {
  const { chapterId } = useParams<{ chapterId: string }>()
  const navigate = useNavigate()
  const [data, setData] = useState<ChapterOpeningData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    ;(async () => {
      try {
        const d = chapterId ? await getChapterOpening(chapterId) : null
        if (!alive) return
        if (!d) setError('챕터를 찾을 수 없습니다.')
        else setData(d)
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [chapterId])

  // 오프닝이 끝나면 첫 스테이지로(없으면 선택 화면으로)
  function goToStage() {
    if (data?.firstStageSlug) navigate(`/play/${data.firstStageSlug}`, { replace: true })
    else navigate('/', { replace: true })
  }

  return (
    <PhoneFrame>
      {loading && <Center>불러오는 중…</Center>}
      {error && <Center tone="error">{error}</Center>}
      {!loading && !error && data && (
        // 오프닝이 비어있으면 ChapterOpening이 즉시 onDone 호출
        <ChapterOpening slides={data.opening} title={data.chapterTitle} onDone={goToStage} />
      )}
    </PhoneFrame>
  )
}

function Center({ children, tone }: { children: React.ReactNode; tone?: 'error' }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
      <p className={tone === 'error' ? 'text-red-300' : 'text-white/70'}>{children}</p>
    </div>
  )
}
