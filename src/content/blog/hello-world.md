---
title: Hello, world.
description: 이 블로그가 어떻게 만들어졌는지, 그리고 앞으로 무엇을 쓸지에 대한 짧은 인사말.
pubDate: 2026-08-02
tags: [meta, obsidian, astro]
published: true
---

## 어떻게 여기까지 왔나

이 블로그는 **Obsidian 위키에서 자라난 것**이다. 개인적으로 관리하는 위키에
`published: true` 플래그가 붙은 페이지들을 sync 스크립트가 이 저장소로 복사하고,
Astro가 정적 HTML로 빌드해 GitHub Pages에 배포한다.

```
Obsidian vault  →  sync script  →  Astro build  →  GitHub Pages
(사적 KB)          (published만)     (정적 HTML)      (공개)
```

**핵심 특징**은 다음과 같다:

- **KB가 소스, 블로그는 파생물** — 리서치를 위해 글을 쓰는 게 아니라, 리서치의 결과로 글이 나온다
- **로컬 마크다운** — 파일은 모두 여러분 것. LLM이 직접 편집할 수 있고, git으로 히스토리도 남는다
- **커스텀 디자인** — Tailwind나 테마에 갇히지 않고 처음부터 코드로 UI/UX를 짰다

## 앞으로 쓸 것들

몇 가지 축으로 정리 중이다:

1. **Rust로 얇은 서버 만들기** — Axum · SQLx · Tokio 스택으로 결제·크레딧처럼 정합성이 중요한 시스템을 어떻게 안전하게 굴리는지
2. **LLM 유닛 이코노믹스** — 프롬프트 캐싱을 안 쓰면 왜 마진이 붕괴하는지, heavy user를 어떻게 관리하는지
3. **PIPA와 개인정보 최소화** — 카톡 스크린샷을 서버로 보내지 않고 온디바이스 OCR로 처리하는 이유
4. **Expo · React Native의 크로스플랫폼 결정 트리** — 언제 Web을 별도로 만들고 언제 하나의 코드베이스로 커버할지

## 코드 블록은 이런 식으로 보인다

```rust
use axum::{Router, routing::get};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("not found")]
    NotFound,
    #[error(transparent)]
    Sqlx(#[from] sqlx::Error),
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let app = Router::new().route("/", get(|| async { "hello" }));
    axum::serve(tokio::net::TcpListener::bind("0.0.0.0:8080").await?, app).await?;
    Ok(())
}
```

## 대화형 요소들

> 인용문은 이렇게 보입니다. 좌측에 액센트 컬러 바가 붙고, 배경에는 은은한 톤이 들어갑니다.

일반 텍스트에 `inline code`를 섞으면 이렇게 처리됩니다. **강조**는 이렇게, *이탤릭*은 이렇게.

| 컬럼 A | 컬럼 B | 컬럼 C |
|--------|--------|--------|
| 값 1 | 값 2 | 값 3 |
| 값 4 | 값 5 | 값 6 |

---

읽어주셔서 감사합니다. 다음 글에서 뵙겠습니다.
