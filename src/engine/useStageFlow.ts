import { useMemo, useState } from 'react'
import type { CharacterLayer, Mission, Page, StageBundle } from '../lib/types'
import { toDisplaySpeaker, toDisplayText } from './nickname'

export type FlowSection = 'intro' | 'mission' | 'outro' | 'end'

export type FlowState = {
  section: FlowSection
  backgroundKey: string
  groundKey: string
  characters: CharacterLayer[]
  speaker: string | null
  speakerIsUser: boolean // 화자가 사용자(주인공) → 노란색
  line: string
  mission: Mission | null
  // outro 마지막 문장(다음 미끼) 강조 여부
  emphasizeLine: boolean
  // 대화 진행 가능(탭으로 넘길 수 있음) 여부
  canTap: boolean
}

// 스테이지 진행 흐름(§4.2/4.3)을 관리한다.
// intro 페이지 순차 → 미션 카드 → outro 페이지 순차 → end.
// initialSection: 어드민 미리보기에서 특정 섹션부터 보고 싶을 때 지정(없으면 자동 시작).
export function useStageFlow(bundle: StageBundle, initialSection?: FlowSection) {
  const intro = useMemo(
    () => bundle.pages.filter((p) => p.phase === 'intro'),
    [bundle.pages],
  )
  const outro = useMemo(
    () => bundle.pages.filter((p) => p.phase === 'outro'),
    [bundle.pages],
  )
  const mission = bundle.stage.mission

  const autoStart: FlowSection =
    intro.length > 0 ? 'intro' : mission ? 'mission' : outro.length > 0 ? 'outro' : 'end'
  const [section, setSection] = useState<FlowSection>(initialSection ?? autoStart)
  const [pageIndex, setPageIndex] = useState(0)
  const [lineIndex, setLineIndex] = useState(0)

  const activePages = section === 'outro' ? outro : intro
  const currentPage: Page | undefined = activePages[pageIndex]

  // 미션/끝 구간에서는 마지막으로 보여준 페이지의 배경/캐릭터를 유지한다.
  const lastIntro = intro[intro.length - 1]
  const lastOutro = outro[outro.length - 1]

  function resolveStageView(): {
    backgroundKey: string
    groundKey: string
    characters: CharacterLayer[]
  } {
    if ((section === 'intro' || section === 'outro') && currentPage) {
      return {
        backgroundKey: currentPage.background_key,
        groundKey: currentPage.ground_key ?? '',
        characters: currentPage.characters,
      }
    }
    const p = section === 'mission' ? (lastIntro ?? lastOutro) : (lastOutro ?? lastIntro)
    return {
      backgroundKey: p?.background_key ?? '',
      groundKey: p?.ground_key ?? '',
      characters: p?.characters ?? [],
    }
  }

  const view = resolveStageView()

  // 다음 섹션으로 전이
  function goAfterIntro() {
    if (mission) setSection('mission')
    else if (outro.length > 0) {
      setSection('outro')
      setPageIndex(0)
      setLineIndex(0)
    } else setSection('end')
  }

  function completeMission() {
    if (outro.length > 0) {
      setSection('outro')
      setPageIndex(0)
      setLineIndex(0)
    } else {
      setSection('end')
    }
  }

  // 대화창 탭: 문장 → 페이지 → 섹션 순으로 진행
  function advance() {
    if (section !== 'intro' && section !== 'outro') return
    const page = activePages[pageIndex]
    if (!page) return

    if (lineIndex < page.lines.length - 1) {
      setLineIndex(lineIndex + 1)
      return
    }
    if (pageIndex < activePages.length - 1) {
      setPageIndex(pageIndex + 1)
      setLineIndex(0)
      return
    }
    // 섹션의 마지막 문장 끝
    if (section === 'intro') goAfterIntro()
    else setSection('end') // outro 끝
  }

  const isLastOutroLine =
    section === 'outro' &&
    pageIndex === outro.length - 1 &&
    !!currentPage &&
    lineIndex === currentPage.lines.length - 1

  const state: FlowState = {
    section,
    backgroundKey: view.backgroundKey,
    groundKey: view.groundKey,
    characters: view.characters,
    // 정본(Notion) → 목업 렌더 치환: 화자 '캐릭터' → '뭉이', 본문 '{닉네임}' → '뭉이'
    speaker: toDisplaySpeaker(currentPage?.speaker ?? null),
    speakerIsUser: currentPage?.speaker_is_user ?? false,
    line: toDisplayText(currentPage?.lines[lineIndex] ?? ''),
    mission: section === 'mission' ? mission : null,
    emphasizeLine: isLastOutroLine,
    canTap: section === 'intro' || section === 'outro',
  }

  return { state, advance, completeMission }
}
