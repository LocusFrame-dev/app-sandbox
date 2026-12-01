# queue.md — app-template 태스크 대기열

<!--
양식: ~/.ai-bridges/plan-to-tasks.md (정본). 이 파일은 보호 파일이라 PM만 고쳐요.

구간 머리말 틀
# 구간 <이름> (<날짜>)
- 대상 저장소 / 기준 브랜치:
- 태스크 수·시간 상한 (현님): 기본 2개·4시간, 헌법 상한 3개
- 머지 방식: PR까지 | autopilot/<날짜> 자동 머지(규칙 v0.5 이후)
- 계약 ③ 보안 제외 승인 (현님): 태스크별 목록 또는 "없음"
- p0_policy (현님):
- 출발 전 끝난 결정: decisions.md D-xxx

태스크 항목 틀
## T<n> <제목>
- 상태: 대기 | 진행 | 검토 | PR | 머지 | blocked
  (실시간 상태의 단일 원천은 autopilot-<slug>.json의 current.step)
- 브랜치: feat/<task_id 소문자>-<slug>   (소문자만. 코드 브릿지가 대문자를 거부해요)
- 의존: 없음 | T<m>
- 고위험: 예(경로: ...) | 아니오
- 계약
  ① 불변식:
  ② 보장 시나리오:
  ③ 비목표·후속: (보안 제외는 [보안] 표시, 출발 때 승인)
- 완료 확인:
- 근거:
-->

# 구간 template-1 (출발일은 현님이 정함)
- 대상 저장소 / 기준 브랜치: app-template / main
- 태스크 수·시간 상한 (현님): **3개 (기본값 2개 초과 — 출발 때 여쭤요)**, 시간 상한은 출발 때
- 머지 방식: PR까지. T2는 T1 PR 머지 뒤, T3는 T2 PR 머지 뒤에 시작해요.
- 계약 ③ 보안 제외 승인 (현님): T2 "[보안] 인증은 자리만, 실제 인증 없음"
- p0_policy (현님): 계약 ③ 승인 항목은 [범위밖] 기록, 그 외 P0는 blocked
- 출발 전 끝난 결정: D-001, D-002, D-004, D-005, D-006, D-007

## T1 모노레포와 검사 도구
- 상태: 대기
- 브랜치: feat/t1-monorepo
- 의존: 없음
- 고위험: 예(경로: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`)
- 계약
  ① 불변식: pnpm workspaces만 쓴다(turbo·nx 없음). `packageManager`와 `.node-version`(22)을 고정한다. Tetradex 전용 의존성(tiptap·yjs·hocuspocus)을 넣지 않는다. 보호 파일과 `.github/`를 건드리지 않는다.
  ② 보장 시나리오: (a) `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm license:check`와 이 넷을 묶은 `pnpm check`가 통과한다. (b) `apps/web`, `apps/server`, `packages/contracts` 각각에 최소 테스트 1개가 있고 통과한다(`--passWithNoTests`를 쓰지 않는다). (c) `pnpm e2e:prepare`와 `pnpm e2e`는 자리 스크립트로 "E2E 없음 — T4에서 추가"를 출력하고 성공한다(CI `e2e` job이 이 순서로 부른다). (d) 결과적으로 이 PR의 CI `check`·`test`·`e2e`·`ci-gate`가 모두 초록이다.
  ③ 비목표·후속: 앱 코드(T2·T3), DB(T2), 실제 E2E(T4)는 하지 않는다.
- 완료 확인: `pnpm install --frozen-lockfile && pnpm check && pnpm e2e:prepare && pnpm e2e`
- 근거: 013/05-plan 2절, 014/01-plan T1, 014/04-plan T1

## T2 서버와 DB
- 상태: 대기
- 브랜치: feat/t2-server-db
- 의존: T1 (PR 머지 뒤 시작)
- 고위험: 예(경로: `apps/server/drizzle/**`, `apps/server/src/db/schema*`, `apps/server/src/auth/**`, `packages/contracts/**`, `package.json`, `pnpm-lock.yaml`)
- 계약
  ① 불변식: 마이그레이션은 `apps/server/drizzle/`에만, 스키마는 `apps/server/src/db/schema*.ts`에만 둔다(이 규칙이 T5·T6보다 우선). drizzle 설정의 `schema`는 `./src/db/schema*.ts` 글롭이다. HTTP는 Tetradex 서버와 같은 최소 스택을 쓰고 새 대형 프레임워크를 넣지 않는다. 포트와 DB 파일 경로는 env로 받고, API 기본 포트는 `4350`이다. T1의 검사는 계속 초록이다.
  ② 보장 시나리오: (a) 서버가 뜨고 `GET /health`가 200과 JSON을 준다. (b) 빈 DB에서 마이그레이션이 적용된다. (c) 요청·응답·에러 타입이 `packages/contracts/`에서 오고 서버가 그 타입을 쓴다. (d) 요청 사용자 컨텍스트 자리(`apps/server/src/auth/`)가 있고 지금은 익명 사용자를 돌려준다.
  ③ 비목표·후속: [보안] 실제 인증은 하지 않는다(익명만). 견본 데이터 모델은 T5. `.env.example`은 만들어도 된다.
- 완료 확인: `pnpm check && pnpm e2e` (서버 단위 테스트: health, 마이그레이션 적용)
- 근거: 013/05-plan 1·2절, 014/04-plan T2, 014/07-plan 1절, D-002, D-007

## T3 웹 앱 셸
- 상태: 대기
- 브랜치: feat/t3-web-shell
- 의존: T2 (PR 머지 뒤 시작)
- 고위험: 예(경로: `package.json`, `pnpm-lock.yaml`)
- 계약
  ① 불변식: API 호출은 `packages/contracts/` 타입을 거친다. 디자인 시스템·브랜드를 넣지 않는다(중립 기본 스타일). 웹 기본 포트는 `4300`이다. T1·T2의 검사는 계속 초록이다.
  ② 보장 시나리오: (a) Vite + React 앱이 뜨고 홈과 404 라우트가 동작한다. (b) 1280×800과 390×844에서 가로 스크롤(`overflow-x`)이 생기지 않고, 내비게이션과 본문이 렌더된다. (c) 홈이 서버 `/health` 결과를 표시하고, 서버가 꺼져 있으면 오류 상태를 표시한다.
  ③ 비목표·후속: E2E(T4), 견본 화면(T5)은 하지 않는다.
- 완료 확인: `pnpm check && pnpm e2e` (웹 단위 테스트: 라우팅, health 표시)
- 근거: 014/01-plan T3, 014/04-plan T3

# 구간 template-2 (template-1의 세 PR 머지 뒤)
- 대상 저장소 / 기준 브랜치: app-template / main
- 태스크 수·시간 상한 (현님): **3개 (출발 때 여쭤요)**
- 머지 방식: PR까지. T5는 T4 PR 머지 뒤, T6은 T5 PR 머지 뒤에 시작해요.
- 계약 ③ 보안 제외 승인 (현님): 없음
- p0_policy (현님): 모든 P0는 blocked
- 출발 전 끝난 결정: D-005, D-006, D-008

## T4 E2E 기반
- 상태: 대기
- 브랜치: feat/t4-e2e
- 의존: T3 (PR 머지 뒤 시작)
- 고위험: 예(경로: `package.json`, `pnpm-lock.yaml`)
- 계약
  ① 불변식: Playwright 버전은 Tetradex와 같다(1.65). 포트는 `E2E_WEB_PORT`(기본 `44300`)·`E2E_API_PORT`(기본 `44350`), 동시 실행 수는 `E2E_WORKERS`(기본 2)로 받는다. 스크린샷은 `e2e/screenshots/`에만 쓰고 git에 넣지 않는다.
  ② 보장 시나리오: (a) T1의 자리 스크립트 `e2e:prepare`는 `playwright install --with-deps chromium`으로, `e2e`는 실제 Playwright(`playwright test`)로 바뀐다. (b) smoke E2E가 서버와 웹을 띄워 홈의 health 표시를 확인한다. (c) 데스크톱(1280×800)·모바일(390×844) 두 뷰포트에서 화면마다 스크린샷을 남기는 도우미가 로컬에서 동작한다. (d) 테스트용 시드·로그인 훅 규약 자리가 있다(지금은 익명).
  ③ 비목표·후속: 견본 화면 E2E(T5). CI의 스크린샷 업로드는 `ci.yml`(사람 몫)에서 확인한다.
- 완료 확인: `pnpm check && pnpm e2e`
- 근거: 014/01-plan T4, 014/04-plan T4

## T5 견본 화면
- 상태: 대기
- 브랜치: feat/t5-examples
- 의존: T4 (PR 머지 뒤 시작)
- 고위험: 예(경로: `apps/server/src/db/schema.examples.ts`, `apps/server/drizzle/**`)
- 계약
  ① 불변식: 견본 UI·API 라우트·E2E는 `examples/`에 둔다. 견본 DB는 표준 위치(`apps/server/src/db/schema.examples.ts` + `apps/server/drizzle/`)에 둔다. `examples/manifest.json`이 견본에 속한 모든 파일(스키마·마이그레이션·라우트 등록 지점 포함)을 나열한다. 실제 web → api → SQLite 왕복이다(mock 없음). 데이터 모델은 단일 테이블, 필드 `id, title, body, created_at`(D-008).
  ② 보장 시나리오: (a) 목록 → 상세 → 입력 폼으로 항목을 만들고, 보고, 지운다. (b) 빈 목록 상태가 보인다. (c) 폼 검증 오류가 `role="alert"`로 보인다. (d) 없는 ID의 상세 화면에서 오류와 돌아가기가 보인다. 이 시나리오들이 두 뷰포트에서 E2E와 스크린샷으로 확인된다.
  ③ 비목표·후속: 수정 기능, 페이지 나누기, 사용자 구분은 하지 않는다. 수렴 신호에 걸리면 애기 design을 거쳐 T5a(DB·API) / T5b(UI·E2E)로 나눈다.
- 완료 확인: `pnpm check && pnpm e2e`
- 근거: 013/05-plan 2절, 014/04-plan T5, D-008

## T6 견본 제거와 사용 안내
- 상태: 대기
- 브랜치: feat/t6-examples-removal
- 의존: T5 (PR 머지 뒤 시작)
- 고위험: 예(경로: `apps/server/src/db/schema.examples.ts`, `apps/server/drizzle/**`)
- 계약
  ① 불변식: 이 태스크는 제거 스크립트와 임시 사본 테스트만 추가한다. `app-template` 저장소 자체의 견본(T5)은 지우지 않고 유지한다. 제거 뒤에도 T1~T4가 보장한 것이 그대로 유지된다.
  ② 보장 시나리오: (a) `pnpm examples:remove`가 `examples/manifest.json`의 파일과 drizzle 메타의 해당 항목을 지운다. (b) 직후 빈 DB에서 마이그레이션이 다시 적용되고 `pnpm check`와 smoke E2E가 통과한다. (c) 이 과정이 임시 사본에서 자동으로 확인된다(`pnpm test:examples-removal`). (d) `README.md`에 새 앱 시작 순서가 적혀 있다.
  ③ 비목표·후속: 이미 데이터가 있는 DB에서 견본 테이블을 되돌리는 마이그레이션은 하지 않는다. 시작 스크립트(인프라 산타 도구)는 하지 않는다.
- 완료 확인: `pnpm check && pnpm e2e && pnpm test:examples-removal`
- 근거: 014/04-plan T6

## 후속

(없음)
