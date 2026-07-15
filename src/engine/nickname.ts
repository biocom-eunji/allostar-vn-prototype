// Notion(정본) ↔ 프로토타입(목업) 1:1 매핑.
//
// 설계: 비코는 부화 후 "사용자가 직접 고르는" 캐릭터라, 정본 대사는 고정 이름을 쓰지 않는다.
//   - 화자      : '캐릭터'      (부화한 비코 역할)
//   - 대사 본문 : '{닉네임}'    (런타임 치환 변수)
// 프로토타입은 사용자가 고른 캐릭터가 없으므로 **목업 '뭉이'로 렌더**한다.
// → DB에는 정본(캐릭터/{닉네임})을 그대로 보존하고, 화면에 그릴 때만 치환한다.
//   (기존 목업 데이터의 화자 '뭉이'는 그대로 통과 — 양쪽 데이터 모두 정상 렌더)

export const CANON_SPEAKER = '캐릭터' // Notion 화자 옵션(정본)
export const MOCK_NICKNAME = '뭉이' // 프로토타입 목업 이름

/** 화자: 정본 '캐릭터' → 목업 '뭉이'. 그 외 화자는 그대로. */
export function toDisplaySpeaker(speaker: string | null): string | null {
  return speaker?.trim() === CANON_SPEAKER ? MOCK_NICKNAME : speaker
}

/** 본문: '{닉네임}' 변수 → 목업 '뭉이'. 변수가 없으면 원문 그대로. */
export function toDisplayText(text: string): string {
  return text.replace(/\{닉네임\}/g, MOCK_NICKNAME)
}
