// Notion 「대사 스크립트(스테이지별)」 읽기 프록시 (Vercel 서버리스 함수).
//
// 왜 필요한가: Notion API는 (1) 시크릿 토큰이 필요해 클라이언트에 둘 수 없고,
// (2) 브라우저 CORS를 허용하지 않는다. 그래서 서버에서만 호출해 결과만 내려준다.
//
// 필요한 환경변수(Vercel > Settings > Environment Variables):
//   NOTION_TOKEN  — Notion 내부 통합(Integration) 시크릿. DB를 그 통합에 '연결'해야 읽힌다.
//   NOTION_DB_ID  — 대사 스크립트 데이터베이스 ID (기본값 아래 상수)
//
// 페이지네이션은 클라이언트가 cursor로 돌린다(함수 1회 = Notion 1요청 → 타임아웃 회피).
//   GET /api/notion            → { rows, next_cursor, has_more }
//   GET /api/notion?cursor=... → 다음 페이지

// 정본 = 「대사 스크립트 (스테이지별)」 재구축 DB (앱 기획 프로젝트 > 서비스 기획 파트)
// 2026-07-20 미션label 1:1 재구축으로 DB 재생성 → 새 database id로 교체
const DEFAULT_DB_ID = '6766d320-8ac1-4b85-b03a-fdecd1479509'

// Notion 속성 → 평문 값 (엑셀 셀과 동일한 형태로 맞춘다)
function plain(prop) {
  if (!prop) return ''
  switch (prop.type) {
    case 'title':
      return (prop.title || []).map((t) => t.plain_text).join('')
    case 'rich_text':
      return (prop.rich_text || []).map((t) => t.plain_text).join('')
    case 'number':
      return prop.number ?? ''
    case 'select':
      return prop.select?.name ?? ''
    case 'multi_select':
      return (prop.multi_select || []).map((s) => s.name).join(',')
    case 'checkbox':
      return prop.checkbox ? 'Y' : '' // 임포터가 'Y'를 사용자대사로 인식
    case 'formula':
      return prop.formula?.string ?? prop.formula?.number ?? ''
    default:
      return ''
  }
}

export default async function handler(req, res) {
  const token = process.env.NOTION_TOKEN
  const dbId = process.env.NOTION_DB_ID || DEFAULT_DB_ID
  if (!token) {
    res.status(500).json({
      error:
        'NOTION_TOKEN 환경변수가 없습니다. Vercel > Settings > Environment Variables에 추가하고, Notion에서 해당 DB를 통합(Integration)에 연결하세요.',
    })
    return
  }
  try {
    const cursor = req.query?.cursor
    const r = await fetch(`https://api.notion.com/v1/databases/${dbId}/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
    })
    const body = await r.json()
    if (!r.ok) {
      res.status(r.status).json({ error: body?.message || 'Notion API 오류', detail: body })
      return
    }
    const rows = (body.results || []).map((p) =>
      Object.fromEntries(Object.entries(p.properties || {}).map(([k, v]) => [k, plain(v)])),
    )
    res.status(200).json({ rows, next_cursor: body.next_cursor, has_more: !!body.has_more })
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) })
  }
}
