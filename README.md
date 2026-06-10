# 알로스타 — 비주얼 노벨 프로토타입

픽셀 비주얼 노벨 형식의 헬스케어 스토리 프로토타입입니다.
배경 + 캐릭터 레이어를 조합해 한 페이지씩 보여주고, 스테이지마다 스토리와
연동된 미션(mock)을 탭으로 달성하면 다음 스테이지로 넘어갑니다.

- **유저 앱**: 읽기 전용. 진행 저장 / 로그인 / 실제 미션 판정 없음.
- **어드민 CMS** (`/admin`): 관리자 1명이 스토리·이미지를 입력.
- **데이터 소스**: Supabase(Postgres + Storage + Auth). **미설정이면 번들된 로컬 시드로 즉시 동작**합니다.

## 기술 스택

Vite + React + TypeScript + Tailwind CSS / Supabase / Vercel.
타깃 화면은 **모바일 세로(9:16)** 우선, 데스크톱은 중앙 고정 폭.

## 빠른 시작 (Supabase 없이 — 즉시 플레이)

```bash
npm install
npm run dev
```

`.env` 가 없어도 됩니다. 브라우저에서 열면 로컬 시드의 「1-1 잠의 남빛」을
바로 플레이할 수 있습니다. 이미지는 키 기반 placeholder(단색 + 라벨)로 렌더됩니다.

- `/` : 첫 대륙 첫 스테이지부터 시작
- `/play/:stageSlug` : 특정 스테이지 바로 진입 (예: `/play/1-1-indigo-sleep`) — QA용
- `/admin` : 어드민 (Supabase 설정 시에만 동작)

## 진행 흐름

```
스테이지 진입 → intro 페이지 순차 탭 → 미션 카드 → CTA 탭(즉시 달성)
→ outro 페이지 순차 탭 → "다음 이야기" → 다음 스테이지 로드
```

화면을 탭하면 다음 문장/페이지로 넘어갑니다. 미션 카드의 CTA를 누르면
즉시 달성 처리되어 완료(outro)로 전환됩니다. outro 마지막 문장(다음 미끼)은
시각적으로 강조됩니다.

## Supabase 연동 (어드민/실데이터)

1. [supabase.com](https://supabase.com) 에서 프로젝트 생성.
2. **SQL Editor** 에서 아래 순서로 실행:
   - `supabase/migrations/0001_init.sql` (스키마 + RLS)
   - `supabase/migrations/0002_storage.sql` (Storage 버킷 + 정책)
   - `supabase/seed.sql` (시드 데이터)
3. **Authentication → Users** 에서 관리자 계정 1개 생성 (이메일/비밀번호).
   - 이메일 확인을 끄거나, 확인 메일의 링크로 인증하세요.
4. 프로젝트 루트에 `.env` 생성 (`.env.example` 복사):

   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```

5. `npm run dev` → `/admin` 에서 로그인.

> `.env` 가 채워지면 유저 앱도 Supabase에서 콘텐츠를 읽습니다.
> Storage에 실제 이미지가 없으면 자동으로 placeholder로 폴백합니다.

### Storage 키 규칙

- 배경: `backgrounds` 버킷, 키 예: `bg/ashen_hill`
- 캐릭터: `characters` 버킷(투명 PNG), 키 예: `char/tori_normal`
- 페이지의 `background_key`, `characters[].asset_key` 가 이 키를 참조합니다.

## 어드민 CMS (`/admin`)

- 대륙 / 챕터 / 스테이지 CRUD (사이드바)
- 스테이지 편집: intro/outro 페이지 추가·삭제·순서 변경, 페이지별 배경 드롭다운 +
  캐릭터 슬롯(left/center/right) 조합 + 화자 + 문장, 미션(jsonb) 편집
- 이미지 업로드(backgrounds/characters) + 키 지정
- **라이브 미리보기**: 편집 중인 스테이지를 실제 엔진으로 즉시 렌더

## 콘텐츠 확장

새 스토리 추가는 **DB 행 추가 + 이미지 업로드만**으로 가능합니다(코드 수정 불필요).
새 대륙(소리/온도 등)도 같은 스키마로 동작하며, 미션 `type` 은 자유 문자열입니다 —
프론트에서 미정의 타입은 일반 mock 카드로 폴백됩니다.

## GitHub 푸시 & Vercel 배포 (폰 테스트용)

### 1) GitHub 푸시

```bash
# (최초 1회) GitHub에서 빈 private 레포 생성 후
git remote add origin https://github.com/<USER>/<REPO>.git
git push -u origin main
```

> `.env` 는 `.gitignore` 에 의해 절대 올라가지 않습니다. 푸시 전 `git status` 로 확인하세요.

### 2) Vercel 연결

1. [vercel.com](https://vercel.com) 로그인 → **New Project** → 위 GitHub 레포 **Import**.
2. Framework: **Vite** 자동 감지 / Build `npm run build` / Output `dist` (기본값 그대로).

### 3) Vercel 환경변수 (가장 중요)

Project → **Settings → Environment Variables** 에 추가 (Production + Preview 모두):

```
VITE_SUPABASE_URL=https://<프로젝트>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable/anon 키>
```

> 환경변수는 **빌드 시점에 주입**되므로, 추가/변경 후 반드시 **Redeploy** 해야 반영됩니다.
> 비워두면 배포본도 로컬 시드로 동작(콘텐츠 읽기 전용, 어드민 불가).

### 4) Supabase 도메인 등록

Supabase → **Authentication → URL Configuration**:
- **Site URL**: `https://<배포도메인>.vercel.app`
- **Redirect URLs**: 같은 도메인 추가

> 안 하면 배포 환경에서 어드민 로그인/세션이 실패할 수 있습니다.

### 5) 폰 테스트

- Vercel이 준 URL을 휴대폰 브라우저로 접속 → `/` 에서 1-1 진행.
- 홈 화면 추가: 브라우저 공유 → "홈 화면에 추가" (최소 PWA manifest 포함).
- 어드민(`/admin`)도 폰에서 열리지만 편집은 데스크톱 권장.

> SPA 라우팅: `vercel.json` 의 rewrite 로 `/play/...`, `/admin` 새로고침도 404 없이 동작합니다.

## 프로젝트 구조

```
src/
  lib/         타입, supabase 클라이언트, dataSource(읽기), adminApi(쓰기), seedData, placeholder
  engine/      비주얼 노벨 엔진 (StageView, DialogueBox, MissionCard, useStageFlow, VisualNovel)
  pages/       PlayPage, AdminPage
  admin/       useAuth, StageEditor, AssetSelect
  ui/          PhoneFrame
supabase/
  migrations/  0001_init.sql, 0002_storage.sql
  seed.sql
```

## 비범위

유저 진행 저장 / 유저 로그인 / 실제 미션 판정·앱 연동 / 결제 / 푸시 / 분석 / 다국어 /
권한·버전·승인 등 본격 CMS 기능은 포함하지 않습니다.
