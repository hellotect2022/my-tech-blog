# hong.dev — Tech Blog

Astro 기반의 프리미엄 에디토리얼 스타일 기술 블로그.
Obsidian 위키에서 `published: true` 인 페이지를 sync해서 발행합니다.

- **스택**: Astro 5, MDX, 바닐라 CSS (디자인 시스템), Shiki (dual theme), View Transitions API
- **폰트**: Fraunces (serif 헤딩) · Inter Variable (본문) · JetBrains Mono (코드)
- **팔레트**: 웜 다크 + 앰버/오렌지 액센트, 라이트 테마 토글 지원

## 로컬 실행

```bash
npm install
npm run dev        # http://localhost:4321/my-tech-blog
```

빌드 & 프리뷰:

```bash
npm run build
npm run preview
```

## Obsidian vault → 블로그로 동기화

vault의 위치를 환경변수로 지정할 수 있어요 (기본값은 `scripts/sync-from-vault.mjs` 상단 상수):

```bash
# Windows (PowerShell)
$env:VAULT_PATH = "h:/내 드라이브/obsidian"
npm run sync

# macOS/Linux
VAULT_PATH="/path/to/vault" npm run sync
```

**동작**:

1. `SOURCE_DIRS` (기본: `tech/wiki`, `projects/*/wiki`) 의 `.md` 파일 스캔
2. frontmatter `published: true` 인 것만 필터
3. `src/content/blog/synced/{slug}.md` 로 복사
4. Obsidian wikilink `[[Page]]` → `/blog/{slug}` 링크로 변환 (대상이 published된 것만; 아니면 텍스트로)
5. 이미지 로컬 경로 → `public/assets/synced/` 로 복사 + URL 재작성
6. 이전에 sync됐지만 지금은 unpublished인 파일은 삭제

`npm run build` 는 사전에 자동으로 `sync` 를 실행합니다 (`prebuild` hook).

## 콘텐츠 추가 (vault 없이 직접)

`src/content/blog/*.md` 에 마크다운 파일을 만들면 됩니다:

```markdown
---
title: My post
description: 한 줄 요약
pubDate: 2026-08-15
tags: [rust, tokio]
published: true
---

본문...
```

## 디자인 커스터마이즈

- **팔레트/폰트/간격**: `src/styles/global.css` 상단 `:root` CSS 변수
- **레이아웃**: `src/layouts/BaseLayout.astro`, `PostLayout.astro`
- **컴포넌트**: `src/components/*.astro`
- **사이트 메타**: `src/lib/site.ts` (제목, 태그라인, 네비게이션, 소셜 링크)

## GitHub Pages 배포

1. GitHub에 이 저장소 push
2. Settings → Pages → Source = **GitHub Actions**
3. `astro.config.mjs` 상단의 `SITE`, `BASE` 값을 실제 GitHub 사용자명/저장소명으로 수정
4. main 브랜치에 push하면 `.github/workflows/deploy.yml` 이 자동 빌드·배포

**커스텀 도메인**을 붙이려면:

- `public/CNAME` 파일에 도메인 넣기
- `astro.config.mjs` 의 `SITE` = `https://your-domain.com`, `BASE` = `/`

## 폴더 구조

```
my-tech-blog/
├── astro.config.mjs
├── package.json
├── tsconfig.json
├── public/
│   ├── favicon.svg
│   └── assets/synced/       # sync된 이미지
├── scripts/
│   └── sync-from-vault.mjs
├── src/
│   ├── content/
│   │   ├── config.ts        # Content Collection schema
│   │   └── blog/
│   │       ├── *.md         # 직접 작성한 글
│   │       └── synced/*.md  # vault에서 sync된 글
│   ├── components/
│   ├── layouts/
│   ├── pages/
│   ├── styles/
│   └── lib/
└── .github/workflows/deploy.yml
```

## 디자인 선택 배경

- **바닐라 CSS**: Tailwind나 CSS-in-JS 없이 CSS 변수 기반 디자인 시스템. 프리미엄 룩을 위해 커스텀 컨트롤이 필요했음.
- **Fraunces (serif)**: 헤딩과 강조에 사용. optical size axis (`opsz`)로 크기별 최적화.
- **OKLCH 컬러**: 지각적으로 균일한 밝기 → 다크/라이트 테마 전환 시 톤 일관성 유지.
- **View Transitions API**: 페이지 이동 시 부드러운 전환. 지원 안 되는 브라우저는 fallback (기본 스와프).

## 라이선스

MIT
