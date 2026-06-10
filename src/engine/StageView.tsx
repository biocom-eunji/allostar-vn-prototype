import type { CharacterLayer } from '../lib/types'
import { AssetImage } from './AssetImage'

// 좌/우는 화면 끝에서 20px(left-5/right-5) 안쪽, 가운데는 중앙 정렬.
const POSITION_CLASS: Record<CharacterLayer['position'], string> = {
  left: 'left-5',
  center: 'left-1/2 -translate-x-1/2',
  right: 'right-5',
}

// 배경 + 3분할 캐릭터 레이어를 조합해 그리는 무대.
// 배경(background_key)과 캐릭터(asset_key)는 서로 독립적인 레이어다.
export function StageView({
  backgroundKey,
  characters,
}: {
  backgroundKey: string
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

      {/* 캐릭터 레이어 (3분할 슬롯)
          정사각형 업로드 전제 → 각 캐릭터를 화면 폭의 42%로 동일하게 렌더한다.
          (L/C/R 모두 w-[42%], 정사각형이라 높이도 자동으로 동일) */}
      {characters.map((c, i) => (
        <div
          key={`${c.asset_key}-${c.position}-${i}`}
          className={`pointer-events-none absolute bottom-[20%] w-[42%] ${POSITION_CLASS[c.position]}`}
        >
          <AssetImage
            bucket="characters"
            assetKey={c.asset_key}
            className="pixelated h-auto w-full animate-slideUp"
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
