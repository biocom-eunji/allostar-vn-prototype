import type { Chapter, Continent, Page, Planet, Stage } from './types'

// 로컬 시드 (§6) — supabase/seed.sql 과 동일한 콘텐츠.
// Supabase 미설정 시 이 데이터로 즉시 플레이된다.

export const planets: Planet[] = [
  { id: 'planet-allostar', slug: 'allostar', title: '알로스타', order_index: 1 },
  { id: 'planet-burning', slug: 'burning', title: '버닝', order_index: 2 },
  { id: 'planet-glow', slug: 'glow', title: '글로우', order_index: 3 },
]

export const continents: Continent[] = [
  {
    id: 'cont-starlight-forest',
    planet_id: 'planet-allostar',
    slug: 'starlight-forest',
    title: '별빛 숲',
    sense_theme: '색',
    order_index: 1,
  },
]

export const chapters: Chapter[] = [
  {
    id: 'chap-forest-entrance',
    continent_id: 'cont-starlight-forest',
    slug: 'ch1-forest-entrance',
    title: 'Ch.1 별빛 숲 입구',
    order_index: 1,
    is_free: true,
    // 챕터 오프닝 (웹툰식 — 탭으로 한 장씩)
    opening: [
      {
        background_key: 'bg/ashen_hill',
        text: '오래전, 알로스타의 하늘에서 별이 색을 잃었다.',
      },
      {
        background_key: 'bg/ashen_hill_indigo',
        text: '세상은 잿빛으로 잠겼고, 사람들은 색의 이름조차 잊어갔다.',
      },
      {
        background_key: 'bg/ashen_hill_bloom',
        text: '그러나 어딘가에, 잃어버린 색을 줍는 여행자가 있다고 했다. — 이제, 그 여정이 시작된다.',
      },
    ],
  },
]

export const stages: Stage[] = [
  {
    id: 'stage-1-1',
    chapter_id: 'chap-forest-entrance',
    slug: '1-1-indigo-sleep',
    title: '1-1 잠의 남빛',
    order_index: 1,
    mission: {
      type: 'sleep_record',
      color: '남빛',
      label: '어젯밤의 남빛을 줍자 — 잠을 기록해줘',
      cta: '기록하기',
      mock: true,
    },
  },
  {
    // 1-2: 연결 검증용 placeholder
    id: 'stage-1-2',
    chapter_id: 'chap-forest-entrance',
    slug: '1-2-placeholder',
    title: '1-2 (준비 중)',
    order_index: 2,
    mission: {
      type: 'content_browse',
      label: '다음 이야기는 곧 추가됩니다',
      cta: '둘러보기',
      mock: true,
    },
  },
]

const rawPages: Omit<Page, 'speaker_is_user' | 'ground_key'>[] = [
  // ── 1-1 intro (4페이지 / 약 8문장) ──
  {
    id: 'p-1-1-intro-1',
    stage_id: 'stage-1-1',
    phase: 'intro',
    order_index: 1,
    background_key: 'bg/ashen_hill',
    characters: [],
    speaker: null,
    lines: [
      '알로스타의 아침은 색이 없다.',
      '토리는 언덕 꼭대기에서 거대한 보석을 캐겠다며 땅만 파고 있다.',
    ],
  },
  {
    id: 'p-1-1-intro-2',
    stage_id: 'stage-1-1',
    phase: 'intro',
    order_index: 2,
    background_key: 'bg/ashen_hill',
    characters: [{ asset_key: 'char/tori_normal', position: 'left', scale: 1.0, flip: false }],
    speaker: '토리',
    lines: [
      '이런 걸 잔뜩 모아야 별이 다시 빛난다고!',
      '그때 여행자의 발끝에, 아주 작고 흐린 무언가가 밟힌다. 손바닥만 한 남빛 조각이다.',
    ],
  },
  {
    id: 'p-1-1-intro-3',
    stage_id: 'stage-1-1',
    phase: 'intro',
    order_index: 3,
    background_key: 'bg/ashen_hill_indigo',
    characters: [],
    speaker: null,
    lines: [
      '잿빛 세상에서 처음 보는 색.',
      '만지자 어젯밤의 고요함이, 깊이 잠들었던 느낌이 손끝으로 번진다.',
    ],
  },
  {
    id: 'p-1-1-intro-4',
    stage_id: 'stage-1-1',
    phase: 'intro',
    order_index: 4,
    background_key: 'bg/ashen_hill_indigo',
    characters: [{ asset_key: 'char/tori_normal', position: 'left', scale: 1.0, flip: false }],
    speaker: '토리',
    lines: [
      '그런 쪼끄만 거 주워서 뭐 해. 보석을 찾아야지.',
      '하지만 남빛 조각은 손 안에서 점점 또렷해진다. 알이 그 빛을 향해 아주 살짝 기울어진다.',
    ],
  },
  // ── 1-1 outro (1페이지 / 약 4문장) ──
  {
    id: 'p-1-1-outro-1',
    stage_id: 'stage-1-1',
    phase: 'outro',
    order_index: 1,
    background_key: 'bg/ashen_hill_bloom',
    characters: [],
    speaker: null,
    lines: [
      '남빛이 손을 떠나 발밑 잿빛 풀에 스민다. 풀 한 포기가 푸르게 물든다.',
      '알이 처음으로 미세하게 진동한다.',
      '그런데 풀이 물든 자리 너머, 무언가 주홍빛이 깜빡이다 사라진다 — 저건 또 무슨 색이지?',
    ],
  },
  // ── 1-2 placeholder ──
  {
    id: 'p-1-2-intro-1',
    stage_id: 'stage-1-2',
    phase: 'intro',
    order_index: 1,
    background_key: 'bg/ashen_hill_bloom',
    characters: [],
    speaker: null,
    lines: ['다음 색을 찾는 여정은 곧 이어집니다…'],
  },
  {
    id: 'p-1-2-outro-1',
    stage_id: 'stage-1-2',
    phase: 'outro',
    order_index: 1,
    background_key: 'bg/ashen_hill_bloom',
    characters: [],
    speaker: null,
    lines: ['(준비 중)'],
  },
]

// 시드 페이지: speaker_is_user 기본 false, 대지 미설정('')
export const pages: Page[] = rawPages.map((p) => ({
  ...p,
  speaker_is_user: false,
  ground_key: '',
}))
