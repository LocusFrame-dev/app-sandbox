# decisions.md — app-template

현님이 정한 결정의 기록이에요. 태스크 계약에서는 번호(D-xxx)로 가리켜요. PM만 고쳐요.

| 번호 | 날짜 | 결정 | 근거 |
|---|---|---|---|
| D-001 | 2026-11-30 | 스택은 Tetradex를 따른다: pnpm workspaces, Node 22, TypeScript, ESLint + Prettier, Vitest, Playwright, Vite + React, Node 서버. Tetradex 전용 의존성(tiptap·yjs·hocuspocus)은 넣지 않는다. 다른 스택은 앱의 디자인 상의 단계에서 현님이 명시적으로 정할 때만. | pm-council 013/05-plan 2절 |
| D-002 | 2026-11-30 | 기본 DB는 SQLite(better-sqlite3) + drizzle. 스키마 `apps/server/src/db/schema*.ts`, 마이그레이션 `apps/server/drizzle/`. | 013/05-plan 1절, 014/07-plan |
| D-003 | 2026-11-30 | [현님 결정] 이 저장소(`app-template`)와 시험 저장소(`app-sandbox`)는 공개. 제품 앱(비공개)과 GitHub Team 구독은 Dear THEY 출발 때 Actions 실측값을 보고 정한다. | 013/07-plan 1절, 014/04-plan 0절 |
| D-004 | 2026-11-30 | [현님 결정] 구현자는 당분간 코드 브릿지(Claude Code). 애기 구현 브릿지는 별도 안건. | 013/04-santa, 013/05-plan 1절 |
| D-005 | 2026-11-30 | 포트: dev 웹 4300·API 4350, E2E 웹 44300·API 44350. Dear THEY 대역 4100~4199와 Tetradex 포트는 쓰지 않는다. 코드 작업자의 E2E는 웹 44310·API 44360(브릿지 env). | 014/03-gem, 014/04-plan 2절, 015/03-santa 2-3 |
| D-006 | 2026-11-30 | 템플릿 구간의 머지 방식은 "PR까지". 자동 머지는 규칙 v0.5와 코드 v0.4 이후 시험 저장소에서 시험한다. | 014/01-plan 2-0, 013/07-plan |
| D-007 | 2026-11-30 | 인증은 자리만 둔다(`apps/server/src/auth/`, 익명 사용자). 실제 인증 방식은 앱마다 출발 전에 정한다. | 013/05-plan 2절, 014/01-plan T2 |
| D-008 | 2026-11-30 | 견본 데이터 모델은 단일 테이블, 필드 `id, title, body, created_at`. | 014/04-plan T5 |
| D-009 | 2026-11-30 | [현님 결정] 저장소는 Tetradex와 같은 organization `LocusFrame-dev`에 둔다(`LocusFrame-dev/app-template`). 팀원 공유와 이후 Team 구독 단위를 맞추기 위해서. | 2026-11-30 현님 대화 |
