import { useEffect, useState } from 'react'
import { storageUrl } from '../lib/supabase'
import { placeholderBackground, placeholderCharacter } from '../lib/placeholder'

type Props = {
  bucket: 'backgrounds' | 'characters'
  assetKey: string
  className?: string
  style?: React.CSSProperties
  alt?: string
}

// 에셋 키를 받아 Supabase Storage public URL을 시도하고,
// 없거나 로드 실패 시 placeholder SVG로 폴백한다.
// remote(=storageUrl, 캐시버스터 포함)가 바뀌면 src도 다시 계산 → 재업로드 즉시 반영.
export function AssetImage({ bucket, assetKey, className, style, alt }: Props) {
  const placeholder =
    bucket === 'backgrounds' ? placeholderBackground(assetKey) : placeholderCharacter(assetKey)
  const remote = storageUrl(bucket, assetKey)
  const [failed, setFailed] = useState(false)

  // URL(원격 키/캐시버스터)이 바뀌면 실패 상태를 리셋해 새 이미지를 다시 시도
  useEffect(() => {
    setFailed(false)
  }, [remote])

  const src = !remote || failed ? placeholder : remote

  return (
    <img
      src={src}
      alt={alt ?? assetKey}
      className={className}
      style={style}
      draggable={false}
      onError={() => {
        if (remote && !failed) setFailed(true)
      }}
    />
  )
}
