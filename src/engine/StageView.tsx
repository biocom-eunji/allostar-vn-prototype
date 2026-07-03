import type { CharacterLayer } from '../lib/types'
import { AssetImage } from './AssetImage'

// 좌/우는 화면 끝에서 20px(left-5/right-5) 안쪽, 가운데는 중앙 정렬.
const POSITION_CLASS: Record<CharacterLayer['position'], string> = {
  left: 'left-5',
  center: 'left-1/2 -translate-x-1/2',
  right: 'right-5',
}

// 배경 + 대지 + 3분할 캐릭터 레이어를 조합해 그리는 무대.
// 레이어 순서(아래→위): 배경(background_key) → 대지(ground_key) → 캐릭터(asset_key)
export function StageView({
  backgroundKey,
  groundKey,
  characters,
}: {
  backgroundKey: string
  groundKey?: string
  characters: CharacterLayer[]
}) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      {/* 배경 레이어 */}
      <AssetImage
        key={backgroundKey}
        bucket="backgrounds"
        assetKey={backgroundKey}
        className="pixelated absolute inset-0 h-full w-full animate-fadeIn object-cover"
      />

      {/* 대지(ground) 레이어 — 배경과 캐릭터 사이. 하단에 깔리는 실제 대지 이미지.
          캐릭터 발끝(bottom-[20%])이 대지 위에 서도록 하단 밴드에 배치. */}
      {groundKey && (
        <AssetImage
          key={`ground-${groundKey}`}
          bucket="backgrounds"
          assetKey={groundKey}
          // 구체(행성) 대지: 원형 비율 유지(object-cover 없음) + 거대 확대(w-[400%])해서
          // 화면 아래로 내려(bottom-[-180%]) 위쪽 곡선만 보이게 → 완만한 언덕처럼.
          // 곡선 정상은 화면 하단 ~45% 높이. 양옆·아래로 넘친 부분은 overflow-hidden이 자른다.
          className="pixelated absolute bottom-[-105%] left-1/2 h-auto w-[280%] max-w-none -translate-x-1/2 animate-fadeIn"
        />
      )}

      {/* 캐릭터 레이어 (3분할 슬롯)
          정사각형 업로드 전제 → 각 캐릭터를 화면 폭의 42%로 동일하게 렌더한다.
          (L/C/R 모두 w-[42%], 정사각형이라 높이도 자동으로 동일)
          발밑 타원 그림자로 지면에 접지시켜 둥둥 떠 보이지 않게 한다. */}
      {characters.map((c, i) => (
        <div
          key={`${c.asset_key}-${c.position}-${i}`}
          className={`pointer-events-none absolute bottom-[20%] w-[42%] ${POSITION_CLASS[c.position]}`}
        >
          {/* 지면 그림자 (캐릭터 발밑 타원) — 부드럽고 또렷하게 */}
          <div className="absolute inset-x-[25%] bottom-[15%] h-[7%] rounded-[50%] bg-black/70 blur-sm" />
          <AssetImage
            bucket="characters"
            assetKey={c.asset_key}
            className="pixelated relative h-auto w-full animate-slideUp"
            style={{
              transform: `scaleX(${c.flip ? -1 : 1})`,
              transformOrigin: 'bottom center',
            }}
          />
        </div>
      ))}
    </div>
  )
}
