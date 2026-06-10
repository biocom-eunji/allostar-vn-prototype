// placeholder 에셋 생성기 (§8-5)
// Storage에 실제 이미지가 없거나 Supabase 미설정일 때, 키 문자열로
// 결정적인 단색 + 라벨 SVG data URL을 만들어 즉시 플레이 가능하게 한다.

function hashString(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h)
}

// 키 안에 한국어 색 이름이 있으면 우선 사용 (잿빛/남빛/주홍 등)
const COLOR_HINTS: Record<string, string> = {
  잿빛: '#6b6b73',
  회색: '#6b6b73',
  남빛: '#2b3a67',
  남색: '#2b3a67',
  파랑: '#2e5a88',
  푸른: '#2e7d6b',
  초록: '#3a7d52',
  주홍: '#c75a3b',
  붉은: '#a33a3a',
  노랑: '#c9a23b',
  보라: '#6a4b8a',
}

function colorFor(key: string): string {
  for (const [k, v] of Object.entries(COLOR_HINTS)) {
    if (key.includes(k)) return v
  }
  const h = hashString(key)
  const hue = h % 360
  return `hsl(${hue} 35% 38%)`
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c] as string),
  )
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

// 배경 placeholder: 세로 9:16 단색 그라데이션 + 키 라벨
export function placeholderBackground(key: string): string {
  const c = colorFor(key)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c}"/>
      <stop offset="1" stop-color="#0c0c12"/>
    </linearGradient></defs>
    <rect width="360" height="640" fill="url(#g)"/>
    <text x="180" y="56" font-family="monospace" font-size="14" fill="rgba(255,255,255,0.55)" text-anchor="middle">${escapeXml(key)}</text>
  </svg>`
  return svgDataUrl(svg)
}

// 캐릭터 placeholder: 투명 배경 + 둥근 실루엣 + 이름 라벨
export function placeholderCharacter(key: string): string {
  const c = colorFor(key)
  const name = key.split('/').pop() ?? key
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="360" viewBox="0 0 220 360">
    <ellipse cx="110" cy="100" rx="56" ry="60" fill="${c}"/>
    <rect x="48" y="150" width="124" height="190" rx="40" fill="${c}"/>
    <rect x="0" y="318" width="220" height="42" rx="8" fill="rgba(0,0,0,0.45)"/>
    <text x="110" y="345" font-family="monospace" font-size="16" fill="#fff" text-anchor="middle">${escapeXml(name)}</text>
  </svg>`
  return svgDataUrl(svg)
}
