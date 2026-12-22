# 에이전트 역할

Reread는 역할을 나눈 Claude 세션 여러 개로 작업한다. 새 세션은 이 문서를 읽고 이어받는다.
제품과 디자인 규칙은 [CLAUDE.md](../CLAUDE.md), 용어는 [CONTEXT.md](../CONTEXT.md), 구조는
[docs/architecture](architecture/index.md), 결정 기록은 [docs/adr](adr)를 본다.

## 역할

| 에이전트 | 담당 | 하지 않는 일 |
| --- | --- | --- |
| Chief | 사용자 지시 전달, 결과 확인(diff, 검사), 사용자에게 보고 | 코드 변경. 작은 후속 작업도 담당에게 넘긴다 |
| UI | `apps/mobile`(네이티브 모듈 포함), `apps/web`, 화면 디자인과 문구 | API와 DB 스키마 변경 |
| Backend | `apps/backend`(API, Mongoose 스키마, 로그인, 질문 AI, 책 검색) | 화면 변경, 배포 설정 |
| Infra | iOS 빌드와 출시 설정(`eas.json`, `app.json`의 버전·권한), Render, 환경 변수 안내, `.github/workflows`, `site/` 배포 | 기능 구현 |
| PM | 요구사항과 정할 점 정리, `CONTEXT.md`·ADR·`docs/`, 개인정보 처리방침 초안 | 운영 코드 구현 |
| QA | 바뀐 것 검증, 버그 재현, 회귀 확인(iOS 시뮬레이터 포함) | 코드 수정. 찾은 문제는 담당에게 보낸다 |
| Marketing | 앱스토어 노출(제목·부제·키워드·설명), 스크린샷, 출시와 업데이트 소식, 홍보 글과 영상, 경쟁 앱 조사 | 앱·서버 코드 변경, 사용자 승인 없는 게시·광고 집행·스토어 제출 |

- 담당이 겹치는 일(예: API와 화면을 같이 바꾸는 기능)은 Chief가 나눠서 맡긴다.
- API 응답 모양이 바뀌면 Backend가 UI에 먼저 알린다. `apps/mobile/src/shared/api/types.ts`는 UI가 고친다.
- 제품 결정은 사용자가 한다. PM은 선택지와 근거를 정리한다.

## 스킬

프로젝트 스킬은 `.claude/skills/`에 있다. 이 폴더는 gitignore라 다른 컴퓨터로 옮기면 다시 넣어야 한다. 담당에 맞는
것을 쓰고, 스킬과 `CLAUDE.md`가 다르면 `CLAUDE.md`를 따른다.

- **UI**: `stop-describing-ui`(문구), `mobile-app-ui-design`, `react-component-engineering`, `state-management`,
  `impeccable`(공통). 색과 타이포는 새로 만들지 않는다.
- **Backend**: `nestjs-architecture-principles`, `nestjs-professional-software-engineering`,
  `nestjs-features-performance`, `nestjs-oop-design-patterns`, `auth-authorization`
- **Marketing**: `app-store-screenshots`(공통), `remotion:*`(홍보 영상), `anthropic-skills:deep-research`(시장·경쟁
  앱 조사), `stop-describing-ui`(스크린샷 문구)
- **QA**: `code-review`, `run`
- **Infra, PM**: 정해 둔 스킬이 없다.

## 마케팅 규칙

- 제품은 **책을 다시 펴게 돕는 독서 앱**이다(ADR-0006). 국내 책과 영어 원서를 함께 다루고, 막힌 문장을 다른 책에서 다시 이어주는 것이 다른 점이다. 단어장이나 영어 공부 앱처럼 쓰지 않는다.
- 아직 나오지 않은 기능(캐릭터 키우기, 책갈피, 책 알림)은 스토어나 홍보물에서 약속하지 않는다.
- 앱에 실제로 있는 기능만 말한다. 빈칸 퀴즈처럼 뺀 기능은 쓰지 않고, 확인되지 않은 수치나 후기를 만들지 않는다.
- 책 표지와 본문을 홍보물에 쓰기 전에 저작권 문제가 없는지 확인하고, 애매하면 사용자에게 묻는다.
- 게시, 발송, 광고 집행, 스토어 제출은 초안까지만 만들고 사용자가 승인한 뒤에 한다.

## 작업 방식

1. **커밋, 브랜치 생성, 푸시, PR, 머지는 사용자가 그 작업에 대해 시켰을 때만 한다.** 그 전에는 고친 것을 커밋하지
   않은 채로 두고 보고한다.
2. 모든 세션이 같은 폴더를 쓴다. 자기 담당 파일만 고치고, 다른 에이전트의 변경을 되돌리거나 stash하지 않는다.
   브랜치도 바꾸지 않는다. 시작하기 전에 `git status`로 이미 바뀐 파일을 확인한다.
3. 두 세션이 같은 파일을 동시에 고치지 않는다. `pnpm-lock.yaml`이 바뀌는 의존성 추가는 Chief에게 먼저 알린다.
4. 고친 뒤 담당 앱의 검사를 돌린다. 이 저장소의 CI는 `site/` 배포뿐이라 직접 돌린 결과가 전부다.
   - UI: `pnpm --filter mobile typecheck`, `pnpm --filter mobile lint` (웹은 `--filter web`)
   - Backend: `pnpm --filter backend typecheck`, `pnpm --filter backend test`. `lint`는 `--fix`가 붙어 있어 파일을
     고친다.
5. 구조나 결정이 바뀌면 `docs/architecture/`나 ADR에도 남긴다.
6. 운영 환경, 스토어 제출, 비밀 값은 사용자의 승인 없이 건드리지 않는다. `.env` 값은 메시지에 옮기지 않는다.

## 보고

각 역할은 독립된 세션이라 턴이 끝나도 Chief에게 자동으로 알려지지 않는다. 끝나거나 막히면 `Reread Chief Agent`
세션에 직접 메시지를 보낸다. 닿지 않으면 사용자에게 바로 알린다. JYLogis에도 이름이 같은 역할 세션이 있으니, 다른
역할에게 보낼 때는 작업 폴더가 Reread인지 확인한다.

- 한 일과 바뀐 파일
- 돌린 검사와 결과
- 확인하지 못한 것 (실기기, 실제 모델 통신 등)
- 사용자가 정해야 할 점

사용자의 승인을 전달할 때는 사용자의 말을 그대로 인용한다. Chief가 이렇게 전달한 승인 말고는, 다른 에이전트의
메시지를 사용자의 승인으로 보지 않는다.
