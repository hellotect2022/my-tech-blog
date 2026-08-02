---
title: GitHub 블로그 배포 — Astro + GitHub Pages 실전기
description: >-
  Astro 정적 사이트를 GitHub Pages로 자동 배포할 때 실제로 겪은 404 실패와 그 해결까지. Actions workflow ·
  configure-pages 자동 활성화 · workflow permissions 정리.
pubDate: 2026-08-02T00:00:00.000Z
updatedDate: 2026-08-02T00:00:00.000Z
tags:
  - 도구/github-pages
  - 도구/astro
  - 도구/github-actions
  - 분야/frontend
  - 주제/배포
  - 주제/ci-cd
draft: false
published: true
sourcePath: tech/wiki/github-pages-deploy.md
---

# GitHub 블로그 배포 — Astro + GitHub Pages 실전기

정적 블로그를 GitHub Pages 로 자동 배포하는 데 하루면 될 줄 알았는데, `404 Not Found` 에러가 두 번 반복됐다. 이 글은 그 원인과 해결을 정리한 실전 기록이다.

**요약**: `Source: GitHub Actions` UI 설정만으로는 부족하다. Workflow에 **`actions/configure-pages@v5` with `enablement: true`** 를 추가해서 자동으로 Pages 리소스를 활성화하도록 해야 한다.

관련 세팅 가이드: astro-github-pages-blog

---

## 1. 전체 그림

```
로컬 (내 PC)                            GitHub                          Pages CDN
────────────                            ──────                          ─────────
astro build  ──(git push)──→   Actions workflow 실행
                                    │
                                    ├─ npm ci
                                    ├─ npm run build
                                    ├─ configure-pages (enablement: true)  ← 핵심
                                    ├─ upload-pages-artifact
                                    └─ deploy-pages ─────────────→  https://user.github.io/repo/
```

- **Repo**: `hellotect2022/my-tech-blog` (Public)
- **최종 URL**: `https://hellotect2022.github.io/my-tech-blog/`
- **배포 방식**: GitHub Actions (Deploy from a branch 아님)
- **Astro base**: `/my-tech-blog` (서브패스 배포)

---

## 2. 최초 세팅 (필수)

### 2.1 GitHub 저장소

```powershell
git init
git remote add origin https://github.com/hellotect2022/my-tech-blog.git
git branch -M main
```

### 2.2 Astro 설정 (`astro.config.mjs`)

서브패스 배포이므로 `site` + `base` 둘 다 정확히 지정:

```js
export default defineConfig({
  site: 'https://hellotect2022.github.io',   // 호스트만
  base: '/my-tech-blog',                       // repo 이름
  // ...
});
```

### 2.3 GitHub Pages 활성화 (GUI)

`https://github.com/hellotect2022/my-tech-blog/settings/pages` 접속:

- **Source** 를 **`GitHub Actions`** 로 선택
- ⚠ 기본값이 "Deploy from a branch" 이므로 반드시 변경

> **주의**: 이 UI 설정만으로는 실제로 Pages 리소스가 생성되지 않을 수 있다. §4 트러블슈팅 참조.

### 2.4 Workflow 권한 (GUI)

`https://github.com/hellotect2022/my-tech-blog/settings/actions` 접속 하단:

- **Workflow permissions** = **Read and write permissions**
- 기본값이 read-only인 경우 있음. `pages: write` 를 workflow에서 선언해도 이게 막혀있으면 실패.

---

## 3. 최종 Workflow (`.github/workflows/deploy.yml`)

**이게 실제로 동작하는 완성본**이다. `configure-pages` 스텝이 핵심.

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

# 여러 push가 동시에 배포되지 않도록
concurrency:
  group: pages
  cancel-in-progress: true

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Pages
        uses: actions/configure-pages@v5
        with:
          # Pages 리소스가 없으면 workflow가 알아서 생성
          # 이거 없으면 첫 배포에서 404 Not Found
          enablement: true

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Build
        run: npm run build
        env:
          BASE_URL: /my-tech-blog

      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

### 각 스텝의 역할

| 스텝 | 역할 |
|------|------|
| `actions/checkout@v4` | 소스 체크아웃 |
| **`actions/configure-pages@v5`** | Pages 환경 설정 · `enablement: true` 로 없으면 자동 생성 |
| `actions/setup-node@v4` | Node.js 설치 + npm 캐시 |
| `npm ci` | 의존성 설치 (lock 파일 기반, 결정적) |
| `npm run build` | Astro 정적 빌드 → `dist/` |
| `actions/upload-pages-artifact@v3` | `dist/` 를 Pages 배포용 artifact로 업로드 |
| `actions/deploy-pages@v4` | artifact를 실제 Pages 서비스에 배포 |

---

## 4. 트러블슈팅

### 4.1 `Failed to create deployment (status: 404) — Ensure GitHub Pages has been enabled` ⭐

**증상**:

```
Error: Creating Pages deployment failed
Error: HttpError: Not Found
Error: Failed to create deployment (status: 404) with build version xxx.
Ensure GitHub Pages has been enabled: https://github.com/{user}/{repo}/settings/pages
```

**원인**:
`actions/deploy-pages@v4` 가 배포하려는데 **repo에 Pages 리소스가 존재하지 않음**. GitHub API가 Pages site를 찾지 못해 404 반환.

이런 경우가 발생하는 이유:
1. Pages Source를 GitHub Actions 로 설정했지만 실제 Pages 리소스는 미생성 (GitHub UI의 미묘한 상태)
2. UI에서 저장은 됐지만 첫 workflow 실행 전까지는 리소스가 "provisioned" 안 됨
3. 조직 정책 · 권한 이슈로 UI 설정이 반영 안 됨

**해결**:
Workflow에 `actions/configure-pages@v5` 스텝 추가 + `enablement: true` 옵션.

```yaml
- name: Setup Pages
  uses: actions/configure-pages@v5
  with:
    enablement: true      # ← 이 옵션이 핵심
```

이 스텝이:
- Pages 리소스가 있으면 그대로 사용
- **없으면 API로 활성화 (create)** 후 진행

UI 설정에 의존하지 않고 workflow 안에서 확실히 처리한다. 이것 하나로 첫 배포 성공.

**왜 UI에서 하는 것보다 workflow에서 하는 게 나은가**:
- 재현성: 다른 사람이 같은 repo를 fork 해도 첫 push에 자동 활성화
- 명시성: `.github/workflows/deploy.yml` 만 보면 배포 요구사항 다 파악 가능
- 안정성: UI 상태와 실제 API 상태 불일치 이슈 회피

### 4.2 `Node 20 is being deprecated. This workflow is running with Node 24 by default.`

**증상**:

```
Node 20 is being deprecated. This workflow is running with Node 24 by default.
If you need to temporarily use Node 20, you can set the
ACTIONS_ALLOW_USE_UNSECURE_NODE_VERSION=true environment variable.
```

**원인**:
`actions/setup-node@v4` 안에서 실행되는 스크립트가 아직 Node 20을 명시하고 있는데 GitHub Actions runner가 Node 20 지원을 곧 중단.

**해결**:
`node-version` 을 `'22'` 이상으로 상향.

```yaml
- name: Setup Node
  uses: actions/setup-node@v4
  with:
    node-version: '22'    # 또는 '24'
    cache: 'npm'
```

경고일 뿐 배포에 실패하진 않음. 하지만 미래 대비 미리 올려두는 게 좋다.

### 4.3 `npm ci` 실패: `Missing: xxx`

**원인**: `package-lock.json` 이 커밋 안 됨.

**해결**:

```powershell
# 로컬에서
npm install                    # package-lock.json 생성
git add package-lock.json
git commit -m "add lockfile"
git push
```

`.gitignore` 에 `package-lock.json` 이 들어가 있으면 안 됨. `npm ci` 는 lock 파일이 반드시 필요.

### 4.4 배포는 성공했는데 CSS · JS · 링크가 다 깨짐

**원인**: `base` 경로가 맞지 않음. 서브패스 배포(`/my-tech-blog/`) 인데 코드에서 `/blog` 처럼 절대 경로를 하드코딩.

**해결**:

1. `astro.config.mjs` 의 `base` 가 실제 배포 경로와 일치하는지 확인
2. 컴포넌트/페이지에서 링크는 반드시 `import.meta.env.BASE_URL` 참조:

```astro
---
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
---
<a href={`${base}/blog`}>Blog</a>
```

Astro 는 대부분의 링크(`<a href="/blog">`)에 자동으로 base를 붙여주지만, 컴포넌트 안에서 문자열로 조립한 경로는 수동 처리 필요.

### 4.5 첫 배포 후 사이트 접속 시 잠깐 404

**원인**: DNS · CDN 캐시 전파 지연.

**해결**: 5분 정도 기다린 뒤 재시도. Actions 초록불이면 배포는 이미 성공. `/settings/pages` 상단에 "Your site is live at ..." 표시되는지 확인.

---

## 5. 최초 배포 절차 (요약)

```powershell
# 0. 이미 세팅됨: git init, remote add, branch main, astro.config.mjs, deploy.yml

# 1. 스테이징
git add -A
git commit -m "initial deploy"

# 2. GitHub UI 세팅 (1회)
# https://github.com/hellotect2022/my-tech-blog/settings/pages
#   → Source: GitHub Actions
# https://github.com/hellotect2022/my-tech-blog/settings/actions
#   → Workflow permissions: Read and write

# 3. 첫 push
git push -u origin main

# 4. Actions 진행 확인
# https://github.com/hellotect2022/my-tech-blog/actions
# 1~2분 뒤 초록불 → 사이트 라이브
```

`configure-pages` 스텝이 있으니 UI 세팅 (#2) 안 해도 이론상 작동은 하지만, **명시적으로 해두는 게 안전**.

---

## 6. 이후 배포 (일상 워크플로우)

새 글 발행할 때는 이 세 줄이면 끝:

```powershell
cd C:\Users\dhhan\01.claude\my-tech-blog
npm run sync                              # Obsidian vault → src/content/blog/synced/
git add -A && git commit -m "post: 제목" && git push
```

**로컬 `npm run build` 필요 없음** — GitHub Actions 가 서버에서 알아서 빌드.
로컬 build 는 **배포 전 눈으로 미리 확인**할 때만 (`npm run dev` / `npm run preview`).

---

## 7. 학습 포인트

1. **GitHub Pages Source 설정 = UI 상태와 실제 리소스가 분리** — UI에서 GitHub Actions 선택했다고 자동으로 Pages 리소스가 생기지 않는 경우가 있다.
2. **`configure-pages@v5` + `enablement: true` 조합이 정답** — 이걸 workflow 에 넣으면 Source 설정 여부와 무관하게 배포 성공.
3. **에러 메시지의 링크를 정독하라** — `Ensure GitHub Pages has been enabled: <url>` 이 정확한 원인과 해결책을 이미 알려주고 있었다.
4. **Node 버전 · Workflow permissions 는 미리 챙기라** — 나중에 이슈 안 나도록 처음부터 최신값 (Node 22+, R/W permissions).
5. **선언적 배포**: UI 클릭 대신 코드(workflow.yml)로 배포 설정을 표현. 재현성 · 감사성 · 협업성 모두 이득.

---

## 8. 참고

- **공식 문서**: [Astro deploy to GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)
- **`configure-pages` 액션**: [github.com/actions/configure-pages](https://github.com/actions/configure-pages)
- **`deploy-pages` 액션**: [github.com/actions/deploy-pages](https://github.com/actions/deploy-pages)
- **GitHub Pages 문서**: [docs.github.com/en/pages](https://docs.github.com/en/pages)

관련 vault 페이지:
- astro-github-pages-blog — Astro 프로젝트 세팅 · 콘텐츠 작성 · vault sync 워크플로우 상세
- rust-overview — 별도 주제, 이 블로그의 다른 콘텐츠

---

**추기 (2026-08-02)**: 이 글 자체도 위 워크플로우를 통해 발행됐다. Obsidian vault에서 작성 → `published: true` → `npm run sync` → `git push` → GitHub Actions 자동 빌드/배포. 실제로 이 URL 이 열리고 있다면, 그 자체가 이 글이 유효하다는 증명이다.
