import type { ReactNode } from 'react'

// 모바일 세로(9:16) 우선. 데스크톱에서는 중앙 고정 폭 프레임.
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full min-h-screen w-full items-center justify-center bg-neutral-950 p-0 sm:p-4">
      <div className="relative aspect-[9/16] h-full max-h-screen w-full max-w-stage overflow-hidden bg-black shadow-2xl sm:h-auto sm:rounded-3xl sm:ring-1 sm:ring-white/10">
        {children}
      </div>
    </div>
  )
}
