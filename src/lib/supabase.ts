import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// 환경변수가 둘 다 채워져 있을 때만 Supabase를 사용한다.
// 비어 있으면 null → 데이터 레이어가 로컬 시드로 폴백한다.
export const isSupabaseConfigured = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string)
  : null

// 이미지 버전(수정시각) 맵 — 같은 키로 교체해도 모든 화면/세션에서 즉시 반영되도록
// URL에 ?v=<updated_at> 을 붙인다. (세션마다 리셋되던 epoch 방식 대체)
const assetVersions = new Map<string, string>()
let versionsLoaded = false

async function walkBucket(bucket: 'backgrounds' | 'characters', prefix: string): Promise<void> {
  if (!supabase) return
  const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000 })
  if (error || !data) return
  for (const item of data) {
    const path = prefix ? `${prefix}/${item.name}` : item.name
    // 폴더는 id가 null
    if ((item as { id: string | null }).id === null) {
      await walkBucket(bucket, path)
    } else {
      const u =
        (item as { updated_at?: string }).updated_at ??
        (item as { created_at?: string }).created_at ??
        ''
      assetVersions.set(`${bucket}/${path}`, u ? String(Date.parse(u)) : '0')
    }
  }
}

// 스토리지 이미지들의 버전(수정시각)을 로드. force=true면 강제 갱신(업로드 후).
export async function loadAssetVersions(force = false): Promise<void> {
  if (!supabase || (versionsLoaded && !force)) return
  await Promise.all([walkBucket('backgrounds', ''), walkBucket('characters', '')])
  versionsLoaded = true
}

// Storage public URL 빌더. 키('char/tori_normal')와 버킷을 받아 CDN URL(+버전)을 만든다.
export function storageUrl(bucket: 'backgrounds' | 'characters', key: string): string | null {
  if (!supabase) return null
  const { data } = supabase.storage.from(bucket).getPublicUrl(key)
  const v = assetVersions.get(`${bucket}/${key}`) ?? '0'
  return `${data.publicUrl}?v=${v}`
}
