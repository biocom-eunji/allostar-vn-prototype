import { useState } from 'react'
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
export function AssetImage({ bucket, assetKey, className, style, alt }: Props) {
  const placeholder =
    bucket === 'backgrounds' ? placeholderBackground(assetKey) : placeholderCharacter(assetKey)
  const remote = storageUrl(bucket, assetKey)
  const [src, setSrc] = useState<string>(remote ?? placeholder)

  return (
    <img
      src={src}
      alt={alt ?? assetKey}
      className={className}
      style={style}
      draggable={false}
      onError={() => {
        if (src !== placeholder) setSrc(placeholder)
      }}
    />
  )
}
