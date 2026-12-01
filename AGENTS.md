# AGENTS.md — app-template 앱별 규칙

이 문서는 이 저장소에서 일하는 모든 에이전트(코드·덱스·애기·PM)가 읽는 **앱별 규칙**이에요.
공통 규칙은 같은 폴더의 `AGENTS.common.md`(헌법 사본)에 있어요. **두 문서가 부딪히면 `AGENTS.common.md`가 우선**이에요.
이 파일과 `AGENTS.common.md`는 보호 파일이라 작업자는 고치지 않아요. 바꿀 때는 PM이 제안하고 현님이 커밋해요.

## 0. 비대화형 세션

- MCP 브릿지나 헤드리스로 실행되는 세션은 **확인 입력을 기다리지 않아요.** 질문이 생기면 멈추지 말고, 판단 근거를 커밋 메시지나 작업 보고에 적은 뒤 계약 범위 안에서 가장 보수적인 쪽으로 진행해요.
- 계약 밖의 결정(DB 구조, 공개 API, 인증 방식, 새 외부 서비스, 새 대형 프레임워크)이 필요하면 진행하지 않고 보고해요.

## 1. 앱 정보

> 시작 스크립트는 새 앱을 만들 때 이 절의 값만 바꿔요.

| 항목 | 값 |
|---|---|
| 앱 이름 | app-template |
| slug | `app-template` |
| 브릿지 인스턴스 | `code-app-template`, `dex-app-template`, `agy-app-template` |
| dev 포트 | 웹 `4300`, API `4350` |
| E2E 포트 | 웹 `44300`, API `44350` |
| 작업자 E2E 포트 | 웹 `44310`, API `44360` (코드 브릿지 env로 지정, 사람·PM의 E2E와 겹치지 않게) |
| 기준 브랜치 | `main` |
| 헌법 사본 | `AGENTS.common.md` v1.2.0 (SHA-256 앞 16자 `e5cadb50aaeea75b`, LF 기준) |

- 포트는 env로 바꿀 수 있어요: `WEB_PORT`, `API_PORT`, `E2E_WEB_PORT`, `E2E_API_PORT`, `E2E_WORKERS`(기본 2).
- 예약 대역과 겹치지 않아요: Tetradex `1234`·`5173`·`41234`·`45173`, Dear THEY `4100~4199`.

## 2. 스택과 명령

- pnpm workspaces(`packageManager` 고정), Node 22(`.node-version`), TypeScript, ESLint + Prettier, Vitest, Playwright(Tetradex와 같은 1.65).
- 웹: `apps/web` (Vite + React). 서버: `apps/server` (Node + better-sqlite3 + drizzle). 공유 타입: `packages/contracts`.
- 명령
  - `pnpm check`: lint + typecheck + test + license:check
  - `pnpm e2e:prepare`: E2E 브라우저 준비(CI에서 `pnpm e2e` 앞에 실행).
  - `pnpm e2e`: Playwright E2E. 화면마다 데스크톱(1280×800)·모바일(390×844) 스크린샷을 `e2e/screenshots/`에 남겨요(git에 넣지 않아요).
  - `pnpm examples:remove`: 견본 화면 제거(T6 이후).
- 새 패키지를 추가하면 `pnpm license:check`를 통과해야 해요.

## 3. 경로 규칙

- DB 스키마는 `apps/server/src/db/schema*.ts`에만, 마이그레이션은 `apps/server/drizzle/`에만 둬요. drizzle 설정의 `schema`는 `./src/db/schema*.ts` 글롭이에요.
- API 요청·응답·에러 타입은 `packages/contracts/`에 두고, 웹과 서버가 모두 이것을 써요.
- 요청 사용자 컨텍스트(인증 자리)는 `apps/server/src/auth/`에 둬요. 지금은 익명 사용자만 있어요.
- 견본 화면의 UI·API 라우트·E2E는 `examples/`에 두고, 견본에 속한 모든 파일(표준 위치의 견본 스키마·마이그레이션 포함)은 `examples/manifest.json`에 나열해요.

## 4. 고위험 경로 (자동 머지 제외, 현님 검토)

- DB: `apps/server/drizzle/**`, `apps/server/src/db/schema*`, `*.sql`
- 의존성: 모든 `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`
- 계약·인증: `packages/contracts/**`, `apps/*/src/auth/**`
- 운영: `.github/**`, `.env*`(`.env.example` 제외), `AGENTS*.md`, `CLAUDE.md`, `.ai-collab/(handoff|decisions|report|queue).md`, `docs/feature-rules.md`

## 5. 하지 않는 것

- 보호 파일과 `.github/`, `.husky/`, `.claude/`, `.mcp.json`, `.env`, `.env.local`, `.env.*.local` 수정 (브릿지가 편집이나 올리기를 막아요).
- 디자인 시스템·브랜드 도입, 레퍼런스 앱의 디자인·문구·에셋 복사.
- 테스트를 지우거나 건너뛰게 바꿔서 검사를 통과시키기.
- `main` 직접 push, force-push, 브랜치 삭제, PR 머지(현님 몫. 자동 머지는 규칙 v0.5 이후 시험 저장소에서만).

## 6. 기록

- 작업 대기열: `.ai-collab/queue.md` (양식: `~/.ai-bridges/plan-to-tasks.md`)
- 결정: `.ai-collab/decisions.md`
- 구간 보고: `.ai-collab/report.md`
- 지금 태스크의 인수인계(50줄 이내): `.ai-collab/handoff.md`
