// Storage 키 드롭다운 (갤러리 기반 단일화 — 직접입력 없음)
// 현재 값이 갤러리에 없더라도(기존 시드 키 등) 선택 가능하도록 옵션에 포함한다.
export function AssetSelect({
  value,
  options,
  onChange,
  allowEmpty,
  className,
}: {
  value: string
  options: string[]
  onChange: (v: string) => void
  allowEmpty?: boolean
  className?: string
}) {
  const all = value && !options.includes(value) ? [value, ...options] : options
  return (
    <select
      className={`w-full rounded border border-white/15 bg-neutral-800 px-2 py-1 text-sm text-white outline-none focus:border-brand ${className ?? ''}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{allowEmpty ? '(없음)' : '— 배경 선택 —'}</option>
      {all.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  )
}
