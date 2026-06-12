import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// 환경변수가 둘 다 채워져 있을 때만 Supabase를 사용한다.
// 비어 있으면 null → 데이터 레이어가 로컬 시드로 폴백한다.
export const isSupabaseConfigured = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string)
  : null

// 캐시 버스터 — 같은 키로 재업로드 시 브라우저 캐시를 무시하도록 URL 쿼리를 바꾼다.
// 업로드/삭제 후 bumpAssetEpoch()를 호출하면 epoch가 올라가 모든 이미지 URL이 갱신된다.
let assetEpoch = 0
export function bumpAssetEpoch(): void {
  assetEpoch++
}

// Storage public URL 빌더. 키('char/tori_normal')와 버킷을 받아 CDN URL을 만든다.
export function storageUrl(bucket: 'backgrounds' | 'characters', key: string): string | null {
  if (!supabase) return null
  const { data } = supabase.storage.from(bucket).getPublicUrl(key)
  return `${data.publicUrl}?t=${assetEpoch}`
}
