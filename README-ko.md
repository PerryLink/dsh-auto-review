# dsh-auto-review

**승인 체인에서 두 번째 모델이 근거와 함께 권고 검토를 수행 — 기본 페일-클로즈, 세션 로그 기반 완전 감사 가능(보안 커널 아님).**

DeepSeek Harness용 제2모델 AI 승인 플러그인입니다. 작업이 샌드박스 경계를 넘을 때 읽기 전용 검토 서브에이전트(또는 로컬 Phocinae 의사결정 모델)가 증거를 읽고 이유를 포함한 구조화 판정을 반환합니다.

> 호환성: DSH `>=0.4.0-rc.1 <0.5.0-0` · Node `^24.22.3 || >=26.13.1` · 라이선스 `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · **한국어** · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md) · [Demo 가이드](docs/DEMO.md)

```sh
dsh plugin --profile web add dsh-auto-review
```

![dsh-auto-review 실제 스크린샷: DSH Web GUI 세션 헤더 AI Review 패널](docs/assets/dsh-auto-review-hero-real.png)

## 개요

`dsh-auto-review`의 핵심은 **DeepSeek Harness 승인 검토 플러그인**이며 선택적 동반 CLI(`dsh-eval`, `dsh-auto-review-mcp`)를 함께 제공합니다. 읽기 전용 도구(`read`/`glob`/`grep`)로 증거를 확인해 `{ decision, reason, riskLevel }`을 반환하며 거부 사유를 호출 모델에 전달합니다.

![dsh-auto-review 흐름도](docs/assets/dsh-auto-review-flow-v5-light.svg)

## 3단계 빠른 시작

1. **설치** (npm 권장):

   ```sh
   dsh plugin --profile web add dsh-auto-review
   ```

2. **최소 설정**: 기본 `cordis.patch.yml`은 `bash`, `write`, `pwsh`, `powershell`을 `ai` 검토 대상으로 지정하고 나머지는 사용자 승인에 위임합니다. 동일 profile에서 공식 실험용 `@deepseek-ai/dsh-experimental-auto-review`와 함께 활성화하지 마세요.
3. **검증 및 제거**: 세션에서 `/auto-review status`를 실행하고, 제거는 `dsh plugin --profile web remove dsh-auto-review`를 사용합니다.

## 주요 기능

1. **공식 승인 체인 연동**: `ai` 정책 요청만 수령하고 나머지는 `next()`로 위임.
2. **읽기 전용 검토 서브에이전트**: 내장 `auto-review-reader` 프리셋을 자동 등록하여 재귀 위임 방지.
3. **페일-클로즈**: 타임아웃·오류 시 `fallbackPolicy`(기본 `rejected`)로 안전 종료.
4. **설정 기반 라우팅**: `ai`/`human`/`never`, `riskRules`, 서킷 브레이커, `/auto-review approve` 지원.
5. **완전한 감사 추적**: `plugin:dsh-auto-review/*` 이벤트를 세션 로그에 기록.
6. **검토 컨텍스트 제어**: `contextBudget` 및 `reviewerPolicyText` 지원.

## 동작 원리

1. `{ prepend: true }`로 `approval/request` 체인에 연결하여 `ai` 정책만 수령.
2. 읽기 전용 서브에이전트 또는 로컬 Phocinae가 구조화 판정 생성.
3. `allow`는 `allowed-once`로 변환, `deny`/`never`는 `tools/post-execute`로 사유 주입.
4. 세션 로그에서 전체 판정 이력 재구성 가능.

## 도구 및 UI

| 인터페이스 | 유형 | 설명 |
| --- | --- | --- |
| `dsh-auto-review` | bundle 행 / answerer | `approval/request` 체인 answerer |
| `/auto-review` | 명령어 | `on\|off\|status\|approve [n]` 세션 제어 및 통계 |
| Web 검토 패널 | 클라이언트 | 헤더 액션, 빈 세션 토글, `plugins.row.config` 실시간 설정 |
| `dsh-eval` / `dsh-auto-review-mcp` | 동반 CLI | YAML 평가 엔진 및 규칙 캐시 전용 stdio MCP 서버 |

## 세션 명령어

```text
/auto-review on|off|status|approve [n]
```

`on`/`off` 영구 토글, `status` 상태·통계 확인, `approve [n]` 최근 거부에 대한 일회성 예외 컨텍스트 기록.

## Web 검토 패널

Web GUI에서 **AI Review** 헤더 패널, 빈 세션 스위치, 5개 volatile 필드를 편집하는 `plugins.row.config` 설정 페이지를 제공합니다.

## 실측 데이터

![Phocinae 백엔드 91개 명령 벤치마크](docs/assets/dsh-auto-review-evidence-en-light.webp)

91개 명령 벤치마크(파괴적 58개·일반 33개)에서 기본 `phocinae.minConfidence: 0.45` 및 보호 규칙 적용 시 **파괴적 명령 58개 중 0개 허용**. 자세한 내용은 [docs/configuration.md](docs/configuration.md) 참조.

## 설정

정적 설정은 `cordis.patch.yml`에 작성합니다(주요 10개 키):

| 키 | 기본값 | 설명 |
| --- | --- | --- |
| `toolsPolicy.default` | `human` | 미지정 도구의 기본 정책 |
| `toolsPolicy.overrides` | `{}` | 도구별 정책(`ai` / `human` / `never`) |
| `riskRules` | `[]` | 도구 정책보다 먼저 평가되는 정규식 규칙 |
| `reviewerModel` | *(상속)* | 검토 모델 ID(미설정 시 세션 라우트 상속) |
| `reviewerBackend` | `agent` | 검토 엔진: `agent` 또는 `phocinae` |
| `phocinae.minConfidence` | `0.45` | 허용에 필요한 보정 신뢰도 하한 |
| `fallbackPolicy` | `rejected` | 검토 실패 정책: `rejected` / `delegate` / `allow-once` |
| `guardAutoAllowed` | `false` | 사전 실행 감독(거부 전용, `ask`/`deny` 완화 불가) |
| `guardFallbackPolicy` | `deny` | 감독 실패 시 폴백: `deny` / `allow` |
| `reviewerTimeoutMs` | `60000` | 판정 제한 시간(ms) |

전체 36개 키는 [docs/configuration.md](docs/configuration.md)를 참고하세요.

## dsh-eval —— 에이전트 평가 엔진

선택적 동반 CLI(`bin/dsh-eval.mjs`)로 YAML 기반 헤드리스 DSH 평가를 실행합니다([docs/dsh-eval.md](docs/dsh-eval.md)).

## MCP 서버(독립 프로세스)

선택적 stdio MCP 서버(`npx dsh-auto-review-mcp`)로 결정론적 규칙 및 캐시 재생을 제공합니다([docs/mcp-server.md](docs/mcp-server.md)).

## FAQ

- **`~/.dsh/settings.yaml`이 적용되지 않는 이유**: 정적 설정은 `cordis.patch.yml`에서 읽습니다.
- **검토기가 실패하면 자동 허용되나요?**: 아니요, `fallbackPolicy`(기본 `rejected`)로 페일-클로즈됩니다.
- **텔레메트리가 전송되나요?**: PerryLink로 전송되지 않습니다([PRIVACY.md](PRIVACY.md)).

## 보안 경계

권고 정책 계층이며 보안 커널이 아닙니다. 되돌릴 수 없는 고위험 작업은 `human` 또는 `never`로 유지하세요.

## 권한 및 데이터

선언 권한: `session:append`, `approval:answer`, `subagent:spawn`, `command:register`, `tools:observe`. 감사 기록은 `ignorable: true`로 세션 로그에 기록됩니다.

## 알려진 제한 사항

동기 세션 읽기를 사용 중이며([docs/session-events-migration.md](docs/session-events-migration.md)) 판정 캐시는 전체 인자 해시 일치 및 `contextBudget.turns: 0`에서만 작동합니다.

## 관련 프로젝트

공식 `approval/request` answerer 체인에서 `ai` 정책만 수령하고 제2모델 기반 이유付き 판정과 세션 감사를 제공합니다.

## 다른 DSH 플러그인과의 상호운용성

모든 공유 리스너는 `next()`로 위임하며 공식 Auto 프리셋 활성화 시 자동 양보합니다. `dsh-permission-rules`, `dsh-review-inbox`, `dsh-audit-log`와 함께 사용할 수 있습니다.

## 호환성

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0`
- **Node.js**: `^24.22.3 || >=26.13.1`
- **플랫폼**: 전 플랫폼

## 생태계 및 품질

마켓 상세는 [docs/MARKET-en.md](docs/MARKET-en.md), 스크린샷 스토리보드는 [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)를 참고하세요.

## 개발

```sh
pnpm install
pnpm run check
```

## 구조화 영수증

`ctx.autoReviewRuntime.answerDetailed(request, next)`를 통해 `DetailedAnswer` / `ReviewReceipt`를 받을 수 있습니다.

## 패밀리 및 감사의 말

PerryLink의 DeepSeek Harness 플러그인 패밀리 구성원입니다([docs/family.md](docs/family.md)).

## License

[LICENSE](LICENSE) (Apache License 2.0)
