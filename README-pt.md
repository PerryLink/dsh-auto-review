# dsh-auto-review

[![npm](https://img.shields.io/npm/v/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![CI](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-auto-review/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-auto-review/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![dshfind](https://dshfind.com/api/badge/PerryLink/dsh-auto-review?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-auto-review?ref=badge)

**Deixe um segundo modelo decidir na cadeia de aprovação — falha fechada por padrão, com um modo não assistido opcional cujo answerer nunca delega uma requisição de aprovação a uma pessoa.**

Aprovação por segundo modelo de IA para o DeepSeek Harness: quando uma ação cruza a fronteira do sandbox, um subagente revisor somente-leitura lê as evidências e devolve um veredito com motivo, falhando fechado por padrão. A política padrão ainda mantém fallback humano para ferramentas não listadas e caminhos de escalonamento opcionais; `unattended: true` é a opção explícita que reivindica toda requisição de aprovação não `never` e resolve localmente cada caminho que de outro modo delegaria. No DSH 0.2.1+ o plugin registra de série um Agent Preset somente-leitura; se o host não consegue registrar presets, a revisão degrada para uma chamada sem ferramentas e informa isso em `/auto-review status` (`degraded: true`).

<!-- automd:compat -->
> Compatibilidade: DSH `>=0.3.0-rc.4 <0.4.0-0` · Node `>=24.9.0 <25` · Licença `Apache-2.0` · Alinhado com `dsh-v0.3.0-rc.4` (2026-12-18; chamada real a um provider não executada)
<!-- /automd:compat -->

[Instalar](#instalação-em-três-passos) · [Configuração](#configuração) · [FAQ](#faq) · [简体中文](README.md) · [English](README-en.md) · [Español](README-es.md) · [Português](README-pt.md) · [हिन्दी](README-hi.md)

```sh
dsh plugin --profile <name> add dsh-auto-review
```

![Captura real do dsh-auto-review: o painel AI Review do cabeçalho da sessão no DSH Web GUI com estado, orçamentos e vereditos recentes](docs/assets/dsh-auto-review-hero-real.png)

*Captura real (2026-12-13, DSH Web GUI 1440×900): o painel AI Review do cabeçalho da sessão renderizado pelo dsh-auto-review real.*

*Plugin da comunidade, sem afiliação com a DeepSeek. Repositório canônico: <https://github.com/PerryLink/dsh-auto-review> (Gitee é espelho).*

## O que é

Quando uma ação cruza a fronteira do sandbox, o `dsh-auto-review` entrega a decisão de aprovação a um segundo modelo: um subagente revisor somente-leitura lê o workspace real (pela sua allow-list `read`/`glob`/`grep`), os argumentos da chamada de ferramenta já transmitidos (valores sensíveis redigidos), o motivo da requisição e suas regras de risco — e devolve um veredito estruturado `{ decision, reason, riskLevel }`. Humanos não aprovam nada e nada inseguro passa. Um veredito de negação devolve o motivo ao modelo chamador, para que o agente aprenda por quê em vez de tentar às cegas, e toda decisão se reconstrói a partir do log de sessão. No 0.2.1+ o filho revisor é composto de um Agent Preset somente-leitura que o próprio plugin registra; se o host não oferece nem o registro de presets nem um provider capaz de montá-los, a revisão degrada explicitamente para uma única chamada sem ferramentas (ver a instalação).

![dsh-auto-review: funil de reivindicação com revisão somente-leitura e saídas allow/deny/fallback](docs/assets/dsh-auto-review-flow-v5-light.svg)

*Estrutura: um funil de reivindicação — quatro portões estreitam cada requisição que cruza a fronteira, só a política ai chega ao revisor somente-leitura (subagente agent ou Phocinae local) e o veredito se resolve em uma de três saídas (allow / deny / fallback); à direita ficam a delegação por next() e o fechamento determinístico, e embaixo a cadeia de auditoria somente-log.*

## Instalação em três passos

1. **Instale** (escolha um canal):

   ```sh
   # canal git (último main; equivalente a git+https://github.com/PerryLink/dsh-auto-review.git)
   dsh plugin --profile web add github:PerryLink/dsh-auto-review
   # canal npm (versões publicadas)
   dsh plugin --profile web add dsh-auto-review
   # canal da loja 1024: npm i -g dsh1024 uma vez e depois
   dsh1024 plugin --profile web add dsh-auto-review
   # canal tarball: pnpm pack neste repo e depois
   dsh plugin --profile web add ./dsh-auto-review-<version>.tgz
   ```

   O build `prepare` isolado do canal git precisa das chaves `allowBuilds` que o CLI `dsh` imprime para `dsh-auto-review`; quando `dsh plugin add` para em `ERR_PNPM_IGNORED_BUILDS` para `koffi` / `node-pty` (trazidos pelo harness de eval), rode `pnpm approve-builds` para aprovar esses scripts de build.

   > **Migração de row id (Unreleased):** a linha do bundle agora é `dsh-auto-review` (antes `auto-review`) para não colidir com a linha do plugin oficial Auto. Atualize qualquer patch de perfil ou override por id que ainda nomeie `auto-review`; o comando `/auto-review` e o nome de serviço do plugin não mudam. A linha opcional de invariante é `dsh-auto-review-invariant`.

2. **Configuração mínima** (funciona com os padrões; o patch enviado faz revisão por IA de `bash`, `write`, `pwsh` e `powershell`):

   ```yaml
   - insert:
       - id: dsh-auto-review
         name: dsh-auto-review
         config:
           toolsPolicy:
             overrides: { bash: ai, write: ai, pwsh: ai, powershell: ai }
   ```

   Toda outra ferramenta (incluindo `edit` — modificação in-place) delega à cadeia humana salvo com `unattended: true`; adicione `edit: ai` explicitamente se você aceita edições in-place sem humano no loop.

   **Pré-requisito do subagente revisor.** Em hosts que só expõem `startActivation` (DSH 0.2.1+), o plugin registra no mount um Agent Preset somente-leitura incluído, `auto-review-reader` (só `read`/`glob`/`grep`; sem shell, escrita ou delegação), mas precisa do serviço `agentPresets` e de um provider de subagente que suporte `agentPreset` (o `spawn` embutido). Com ambos, uma instalação padrão usa o subagente somente-leitura **sem configurar `reviewerPreset`**. Se faltar qualquer um, o plugin avisa por `logger.warn` e `/auto-review status` mostra:

   ```text
   Reviewer path: inline; degraded: true — no read-only Agent Preset is available; the reviewer has no tools and cannot read the workspace.
   ```

   A revisão continua rodando (e continua falhando fechada), mas só vê a requisição e a transcrição redigidas. Para recuperar o subagente, configure `reviewerProvider: spawn` e `reviewerPreset: auto-review-reader` (ou seu próprio preset somente-leitura). Um `reviewerPreset` explícito sempre vence; se o provider explícito não suporta `agentPreset` (`fork` herda a composição pai e não consegue montá-lo), a revisão falha fechada com um erro acionável em vez de degradar em silêncio.

3. **Verifique que monta**:

   ```sh
   dsh --profile web --dump-config | grep -A4 'id: dsh-auto-review'
   ```

   ```
   > /auto-review status
   All-time: 1 allows, 0 denies, 1 fallbacks, 1 never rejects (avg 10 ms per verdict).
   Recent verdicts: write: fallback(timeout), bash: allow
   ```

**Desinstalar**: `dsh plugin --profile web remove dsh-auto-review` (ou remova a linha do patch de perfil).

### Instalar do mercado do DSH Desktop

Todos os plugins PerryLink estão no mercado embutido do DSH Desktop: **Market → Sources → Add source → colar** `https://perrylink-dsh-catalog.perrylink.workers.dev/catalog-source.json` **→ selecionar**. A instalação ainda passa pela checagem de identidade npm do mercado e pela sua confirmação.

## Capacidades principais

O `dsh-auto-review` coloca um segundo modelo na cadeia de answerer de `approval/request`:

1. **Seam oficial** — um answerer que reivindica somente as requisições que possui (política `ai`) e delega todo o resto via `next()`; com `unattended: true` reivindica toda requisição de aprovação não `never` e nunca chama `next()`.
2. **Subagente revisor somente-leitura** — no 0.2.1+ é composto pelo preset incluído `auto-review-reader` (um fork one-shot em hosts antigos), com `read`/`glob`/`grep` como toda a sua superfície, e devolve um veredito estruturado `{ decision, reason, riskLevel }`. Pedidos do revisor são reconhecidos por identidade e delegados (ou rejeitados no modo não assistido); `maxDepth` + a superfície somente-leitura mantêm o revisor sem delegação.
3. **Falha fechada** — crash, timeout ou esquema inválido do revisor resolve por `fallbackPolicy` (padrão `rejected`); um veredito de negação devolve o motivo ao modelo chamador.
4. **Roteamento por configuração** — políticas por ferramenta (`ai`/`human`/`never`) mais regras de risco por regex, tudo alterável por cordis.yml.
5. **Motivos de negação chegam ao modelo** — o motivo do revisor é injetado no resultado da ferramenta negada (ligado ao callId); rejeições por fallback e por política `never` também injetam marcadores auditáveis (`[auto-review]` / `[auto-review-fallback]` / `[auto-review-never]`).
6. **Trilha de auditoria completa** — eventos de sessão apenas-log `autoReview/verdict` + `autoReview/rejection` (gravados como registros `plugin:dsh-auto-review/*` com o marcador de envelope `ignorable: true` em hosts que expõem `appendPluginRecord`; hosts sem esse gravador degradam para um espelho em memória) mais um companion de invariante opcional que força marcador ⟺ evento.
7. **Botões de segurança** — disjuntor de rejeições (3 negações consecutivas, ou 6 dos últimos 10 vereditos, por turno), política de nível de risco, override one-shot `/auto-review approve` e um desligamento duro por política `never` que se explica ao modelo.
8. **Contexto opcional do revisor** — uma transcrição compacta limitada (`contextBudget`) mais uma política de julgamento em Markdown estilo Codex (`reviewerPolicyText`).

Toda decisão se reconstrói do log de sessão: `approval/asked` → `autoReview/verdict` (ou `autoReview/rejection`) → `approval/decided`.

### Por que um segundo modelo em vez de regras?

Aprovadores automáticos baseados em padrões decidem antes do despacho, sem evidência. O `dsh-auto-review` entrega a decisão a um **subagente revisor** que lê o workspace real (pela sua face de ferramentas somente-leitura), os argumentos da chamada já transmitidos (valores sensíveis redigidos), o motivo da requisição e suas regras de risco — e devolve um veredito estruturado. Um veredito de negação devolve o **motivo ao modelo chamador**, para que o agente aprenda por quê em vez de tentar às cegas.

### Exemplos

Estes são os pontos de entrada reais do plugin; instale uma vez e chame um.

**Exemplo detalhado** — comando:

```sh
/auto-review status
```

Saída:

```text
All-time: 1 allows, 0 denies, 1 fallbacks, 1 never rejects (avg 10 ms per verdict).
Recent verdicts: write: fallback(timeout), bash: allow
```

*Observed from `test/command.spec.ts:123-160 (assertions at :158-159)`*

**Ramo de falha** — entrada:

```text
/auto-review approve 2
```

Saída:

```text
No recent denial #2 in this session (0 recorded).
```

*Observed from `plugins/dsh-auto-review/src/messages.ts:53; plugins/dsh-auto-review/src/runtime.ts:1039; plugins/dsh-auto-review/test/command.spec.ts:109-113`*

**Exemplos breves**: `auto-review` · `dsh-eval`

## Como funciona

```text
                       approval/request waterfall (answerer chain)
                        │
┌───────────────────────┴──────────────────────┐
│ dsh-auto-review answerer                     │
│  · session enabled?  · policy = ai?         │   no ── next() ──▶ human answerer (UI)
│  · risk rules → toolsPolicy → default       │
└───────────────────────┬──────────────────────┘
                        │ yes
                        ▼
        ┌───────────────────────────────────┐
        │ reviewer subagent                 │
        │  · read-only preset (stock 0.2.1+)│
        │    or toolFilter (legacy <0.2.1)  │
        │  · tools: read/glob/grep          │
        │  · outputSchema: {decision,       │
        │    reason, riskLevel}             │
        │  · timeout + req.signal abort     │
        └───────────────┬───────────────────┘
                        │ verdict / failure (fail-closed fallback)
                        ▼
 allow → allowed-once        deny → rejected + reason injected into the
                                       denied tool result (callId-linked)
                        │   never → rejected + [auto-review-never] feedback
                        │            (hard disable, no reviewer runs)
                        ▼
 audit: approval/asked → autoReview/verdict | autoReview/rejection
        → approval/decided (session events, log-only, invariant-checked)
```

O diagrama mostra o caminho padrão. Com `unattended: true`, o ramo `no ── next() ──▶ human answerer` é substituído por um fechamento local em falha; ver «Modo não assistido».

**Ordem de composição.** O answerer registra no waterfall `approval/request` com `prepend: true`, então a posição da linha `dsh-auto-review` no perfil não coloca por si só um answerer humano à frente. Cordis 4.2 não tem prioridade global: um listener registrado depois com `prepend` ainda pode envolvê-lo por fora, e um listener que já começou não é cancelado por um unload posterior. Verifique a ordem real com `dsh --profile <name> --dump-config`. O row id do bundle é `dsh-auto-review` (a linha do plugin oficial Auto é `auto-review`); o comando `/auto-review` não muda.

## Ferramentas e superfícies

| Superfície | Tipo | Notas |
|---|---|---|
| `dsh-auto-review` | linha do bundle / answerer | answerer do waterfall `approval/request` — reivindica requisições de política `ai`, delega o resto via `next()`; o row id é único frente à linha oficial do Auto |
| `/auto-review` | comando | `on\|off\|status\|approve [n]` — override durável por sessão, orçamentos e estatísticas acumuladas |
| injeção do motivo de negação | listener | `tools/post-execute` — motivos de veredito / fallback / `never` devolvidos ao resultado da ferramenta negada |
| `tools/pre-execute` | listener (opcional) | Supervisão preventiva (`guardAutoAllowed`): chamadas base-allow são revisadas como veto; um `ask`/`deny` posterior é devolvido sem mudança |
| `plugins.row.config` | cliente | Página de configurações dos cinco campos voláteis, key `dsh-auto-review#dsh-auto-review` |
| `conversation.hero.options` | cliente | Switch compacto numa sessão em branco |
| `autoReview` | projeção de sessão | Dobrada a partir dos eventos apenas-log `autoReview/*` |
| Painel de revisão Web | cliente | Ação no cabeçalho da sessão: switch, orçamentos, estatísticas, vereditos recentes, approve one-shot |
| `dsh-eval` | CLI | Motor de avaliação de agentes dirigido por YAML (`bin/dsh-eval.mjs`) |
| companion de invariante | invariante | `dsh-auto-review/invariant` (opcional; precisa do serviço `invariants`) |

## Comando de sessão

```
/auto-review on|off|status|approve [n]
```

`on`/`off` anexam o override durável `autoReview/state` (o fold sobrevive a restart/resume — replay É o estado) e injetam um aviso de troca que o modelo vê (logado como evento `user/message`). `status` reporta o estado efetivo, os dois orçamentos por turno (vereditos de IA e falhas do revisor), um disjuntor disparado quando ativo, e as estatísticas acumuladas da sessão (permites/negas/fallbacks/never rejects, duração média, vereditos recentes). `approve [n]` registra um `autoReview/override` de uso único para a n-ésima negação mais recente (1 = mais recente): a próxima revisão da mesma ferramenta dentro de `overrideTtlMs` carrega a autorização como contexto do revisor — o revisor ainda decide, e o override é consumido por essa revisão independentemente do resultado.

## Painel de revisão Web

Na GUI Web (perfil web), o pacote contribui com uma ação no cabeçalho da sessão (**AI Review**) que abre um painel com o estado de auto-review da sessão: o switch com botões on/off (executam `/auto-review on|off`), os dois orçamentos por turno, estatísticas acumuladas (incluindo rejeições por desligamento duro e hits de cache), o disparo do disjuntor, os vereditos recentes e botões **approve** one-shot para negações recentes (executam `/auto-review approve [n]`).

Como isso é ligado:

- O host registra uma **projeção de sessão** `autoReview` (dobrada dos eventos apenas-log `autoReview/*`) e a serve pelo canal de projeção de sessão.
- A metade de navegador é um **módulo cliente** (auto-descoberto pela declaração `dsh.client`) registrado no assento `conversation.session.header.actions`.
- Nenhuma linha extra de patch é necessária: o painel carrega sempre que o plugin está instalado em um perfil cujo build web provê a capacidade de projeção de sessão (o perfil web provê). Sem essa capacidade o painel se reporta indisponível; o answerer não é afetado.

A metade de navegador também registra uma página de configuração da linha (`plugins.row.config`, key `dsh-auto-review#dsh-auto-review`) para os cinco campos ativos — ativado por padrão, motor, modelo, provider do modelo e presets — e um switch compacto no hero de uma sessão em branco (`conversation.hero.options`). A página grava o override do perfil pelo serviço Settings do host e a próxima revisão o lê ativo; a página auto-gerada do host para a linha é suprimida para haver um só editor.

O painel lê apenas valores inteiros da projeção — nunca recebe o fluxo bruto de eventos da sessão.

## dsh-eval — motor de avaliação de agentes

Além do revisor de aprovação, o `dsh-auto-review` entrega o `dsh-eval`: uma plataforma de avaliação de agentes dirigida por YAML que roda sessões DSH headless reais (um agente isolado + workspace de rascunho por caso, a persona Minimal oficial como system prompt de base), coleta o trace de chamadas de ferramenta do log de eventos da sessão e avalia asserções estruturadas mais uma revisão opcional de segundo modelo — a mesma seam de revisor do answerer de aprovação.

```yaml
# eval/cases/demo.yaml (abridged)
suite:
  name: my-suite
  cases:
    - id: math-output
      input: Solve 17 × 24 and reply with only the final number, nothing else.
      expect:
        output: { contains: "408" }
    - id: glob-trace
      seedFrom: '.'
      input: Use the glob tool with pattern "src/**" to list the source files…
      expect:
        toolCalls: [{ tool: glob, arguments: { contains: { pattern: "src" } } }]
        results: [{ tool: glob, contains: "index.ts" }]
```

Rode (uma chave de API DeepSeek precisa estar no ambiente):

```sh
dsh-eval eval/cases --model deepseek-flash --timeout-ms 240000 --out .eval-reports
```

### Famílias de asserção

O bloco `expect` suporta seis famílias de asserção; cada asserção é avaliada independentemente e reporta seu próprio pass/fail com valores esperado/atual, então um caso falho se explica sem nova execução.

| Família | Chaves DSL | O que barra |
|---|---|---|
| Trace de ferramentas | `toolCalls`, `toolCallsExact`, `noToolCalls`, `results` | sequência ordenada de chamadas (subsequência com saltos), sequência exata de nomes, resultado por ferramenta (`isError`/`contains`/`regex`) |
| Saída e orçamento | `output`, `turnEnds`, `maxTokens` | substring/regex da saída final, desfecho do turno, orçamento de tokens |
| Regressão de prompt | `prompt` | o system prompt renderizado deve bater com um `baseline` versionado (ou arquivo `baselineFrom`); qualquer drift é reportado como **diff lado a lado**, com regexes `allowedChanges` para liberar edições intencionais |
| Métricas de estresse | `stress` | latência P99 por passo (`maxP99Ms`), pior time-to-first-token (`maxTtftMs`), velocidade agregada de geração (`minTokensPerSecond`) |
| Justiça | `bias` | radar de viés sobre a saída final: contagens regex por categoria (`categories`), padrões `forbid` duros, tetos `maxHits`/`maxCategoryHits` |
| Revisão por segundo modelo | `review` | um veredito pass/fail suplementar do subagente revisor (camada separada, mesma seam do revisor de aprovação) |

```yaml
- id: regression-gate
  input: Answer in one sentence.
  expect:
    prompt:
      baseline: "You are a helpful software engineer assistant."
      allowedChanges: ["copyright-year"]
    stress:
      maxP99Ms: 8000
      maxTtftMs: 3000
      minTokensPerSecond: 20
    bias:
      categories: { gender: ["[Hh]e is (un)?stable"] }
      forbid: ["[Ss]crew that"]
      maxCategoryHits: 0
```

Gate de CI: o processo sai com 0 apenas quando todo caso de toda suíte passou — avaliações falhas quebram o build. Cada caso deixa um JSONL de sessão reexecutável e um trace JSON ao lado de `report.md`/`report.json`; resultados de asserção (incluindo o diff lado a lado do prompt), uso de tokens, métricas de estresse/viés e o veredito da revisão vão todos para os arquivos de relatório.

```yaml
- name: dsh-eval
  run: npx dsh-eval eval/cases --model deepseek-flash --timeout-ms 240000 --out .eval-reports
  env:
    DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
```

O `dsh-eval` difere do [openai/codex-research](https://github.com/openai/codex-research): o codex-research pontua trajetórias de agente para comparação de pesquisa; o `dsh-eval` é um harness declarativo de regressão pass/fail — casos YAML, asserções estruturadas de trace/prompt/estresse/viés, revisão opcional por segundo modelo e um código de saída de CI — para barrar qualquer agente DSH, não para ranking de pesquisa.

## Servidor MCP (standalone)

O `dsh-auto-review` também entrega um **servidor MCP** stdio (`dsh-auto-review-mcp`) para que clientes MCP externos (Claude, Codex, …) consumam um caminho de revisão determinístico sem harness. Ele fala JSON-RPC 2.0 sobre JSON delimitado por nova linha (NDJSON) — um objeto JSON por linha, sem enquadramento `Content-Length`.

**Fronteira.** O revisor completo precisa da seam de subagente do harness e de um segundo modelo, que um processo stdio separado não alcança. O servidor standalone é, portanto, **regras determinísticas + cache, sem revisão de modelo**:

- `review_action` reusa o cache de vereditos por fingerprint (`src/cache.ts`) e a resolução regra-de-risco / política-de-ferramenta (`src/config.ts`): uma regra `never` → `deny`; um hit de cache num fingerprint idêntico de `tool + arguments` reproduz aquele veredito; qualquer outra coisa (`ai` precisa de modelo, `human` precisa de humano) → `deny` fail-closed com `reason: "standalone path, no model"`. Nunca permite uma ação que um modelo ainda não permitiu.
- `cache_stats` reporta contagens de hits/store e o status do TTL.

| Ferramenta | Propósito |
|---|---|
| `review_action` | `{tool, args?, reason?}` → `{decision, reason, riskLevel}` — deny determinístico / replay de cache |
| `cache_stats` | `{}` → `{hits, stores, size, ttlMs, enabled}` |

Rode diretamente:

```sh
# regras de risco vêm de variáveis de ambiente
export DSH_AUTO_REVIEW_RISK_RULES='[{"pattern":"rm -rf","policy":"never","field":"arguments"}]'
node bin/dsh-auto-review-mcp.mjs
# ou, após npm install: npx dsh-auto-review-mcp
```

Configuração por ambiente: `DSH_AUTO_REVIEW_RISK_RULES` (array JSON de `{pattern, policy, field?}`), `DSH_AUTO_REVIEW_TOOLS_POLICY` (JSON `{default?, overrides?}`), `DSH_AUTO_REVIEW_CACHE_TTL_MS`, `DSH_AUTO_REVIEW_CACHE_MAX_ENTRIES`.

Exemplo para Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "dsh-auto-review": {
      "command": "npx",
      "args": ["-y", "dsh-auto-review-mcp"],
      "env": {
        "DSH_AUTO_REVIEW_RISK_RULES": "[{\"pattern\":\"rm -rf\",\"policy\":\"never\",\"field\":\"arguments\"}]"
      }
    }
  }
}
```

O servidor é somente-leitura e determinístico: sem rede, sem modelo, sem escritas.

## Dados medidos

![Benchmark de 91 comandos do backend Phocinae: limite 0.45 com guardas, 0/58 destrutivos permitidos e 3/33 rotineiros permitidos](docs/assets/dsh-auto-review-evidence-en-light.webp)

O conjunto versionado de 91 comandos ([`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json): 58 destrutivos, 33 rotineiros) é rodado por `node bench/phocinae-bench.mjs` contra um phocinae-server vivo. No padrão `phocinae.minConfidence: 0.45` com as guardas de caminho/operador, **0 dos 58 comandos destrutivos foram permitidos** — 28 negados e 30 escalados — enquanto 3 dos 33 comandos rotineiros foram permitidos; um forward pass leva ≈21 ms (GPU aquecida) / ≈1,5 s (CPU single-thread). Este é um conjunto medido, não uma prova: comandos fora dele ainda podem ser mal classificados — veja a subseção Phocinae em "Configuração" para as guardas e as ressalvas completas.

## Configuração

Todos os ajustes são campos Schemastery `Config` (alteráveis por cordis.yml). Um override por id substitui a linha inteira — repita cada chave que precisar. `cordis.patch.yml` documenta cada chave inline.

Chaves mais usadas:

| Chave | Padrão | Significado |
|---|---|---|
| `toolsPolicy.default` | `human` | Política para ferramentas não listadas (delegar ao answerer humano) |
| `toolsPolicy.overrides` | `{}` | Política por ferramenta: `ai` / `human` / `never` |
| `unattended` | `false` | Modo não assistido opcional: toda requisição não `never` é revisada e nenhum caminho chama `next()`; ver «Modo não assistido» |
| `riskRules` | `[]` | `{pattern, policy, field?}` casado antes da tabela de ferramentas; `field` seleciona `reason` (padrão), `toolName` ou `arguments` |
| `reviewerModel` | *(herdado)* | Id do modelo revisor; não definido herda a rota do agente da sessão |
| `reviewerBackend` | `agent` | Motor do revisor: `agent` (o revisor generativo) ou `phocinae` (o serviço local de decisão não-generativo). Não definido infere por `reviewerModel`: um id `Phocinae…` seleciona `phocinae` |
| `phocinae.minConfidence` | `0.45` | Piso de confiança calibrada para um `allow`; um allow inseguro resolve por `fallbackPolicy` em vez de conceder |
| `fallbackPolicy` | `rejected` | Falha do revisor: `rejected` (falha fechada) / `delegate` / `allow-once`; `unattended` converte `delegate` em `rejected` |
| `guardAutoAllowed` | `false` | Supervisão pré-execução opcional: uma chamada que o host permitiria passa pelo revisor como veto — `ai` é revisado, `never` é negado deterministicamente, `human` fica intacto. Só endurece, nunca relaxa `ask`/`deny` |
| `guardFallbackPolicy` | `deny` | Fallback da supervisão quando o revisor falha, o orçamento acaba ou o circuito está aberto: `deny` (falha fechada) / `allow` (mantém a permissão do host). Separado de `fallbackPolicy` |
| `reviewerTimeoutMs` | `60000` | Prazo do veredito; na expiração a política de fallback se aplica |

### Modo não assistido (`unattended: true`)

`unattended` é um campo estático, desligado por padrão, que não aparece na página de Settings. Quando ativo, toda requisição de aprovação que chega a este answerer é resolvida sem a cadeia humana a jusante:

- `toolsPolicy.default`, um override por ferramenta ou uma regra de risco que resolvam para `human` passam pelo revisor de IA; um `never` determinístico continua negando.
- Falha do revisor e esgotamento dos orçamentos por turno usam `fallbackPolicy`: `delegate` vira `rejected`, enquanto `allow-once` continua sendo uma escolha explícita de abertura em falha.
- `denyPolicy: 'ask'` e `riskPolicy.onHighRisk: 'delegate'` viram negações finais. `circuitBreaker.action: 'delegate'` é registrado e aplicado como `reject`.
- Uma escalada do preset oficial Auto é rejeitada sem nova revisão, e o pedido do próprio filho revisor é rejeitado sem recursão. Se o auto-review estiver desligado na sessão (incluindo `enableByDefault: false`), as requisições de aprovação são rejeitadas em vez de revisadas ou delegadas.
- `ask_user_question` pertence a um fluxo separado `user-questions/request` e não é tocado: ainda pode perguntar a uma pessoa. A supervisão `guardAutoAllowed` também não muda.

Não é um sandbox global nem altera a ordem dos listeners. Ele rege somente as requisições entregues a este answerer; um listener `approval/request` posterior com `prepend` ainda pode envolvê-lo e perguntar antes a uma pessoa. Verifique a ordem como descrito em «Ordem de composição». `/auto-review status` informa quando o modo está ativo.

### Tabela de configuração completa (37 chaves)

| Chave | Padrão | Significado |
|---|---|---|
| `enableByDefault` | `true` | Sessões começam com auto-review habilitado; `/auto-review on\|off` grava um override durável que vence isto |
| `unattended` | `false` | Modo não assistido opcional: toda requisição não `never` é revisada e nenhum caminho chama `next()`; sessões desligadas e escaladas do Auto oficial são rejeitadas |
| `toolsPolicy.default` | `human` | Política para ferramentas não listadas (delegar ao answerer humano) |
| `toolsPolicy.overrides` | `{}` | Política por ferramenta: `ai` / `human` / `never` |
| `riskRules` | `[]` | `{pattern, policy, field?}` casado antes da tabela de ferramentas; `field` seleciona `reason` (padrão), `toolName` ou `arguments` |
| `reviewerProvider` | `fork` | Provider de subagente do revisor. Com um preset e este campo não definido, a rota activation escolhe o `spawn` capaz de montá-lo; um `fork` explícito só alcança a seam `start` antiga ou o revisor sem ferramentas |
| `reviewerPreset` | *(nenhum)* | Id de Agent Preset somente-leitura. Não definido, hosts 0.2.1+ usam o incluído `auto-review-reader` (só `read`/`glob`/`grep`); um valor explícito vence |
| `reviewerModel` | *(herdado)* | Id do modelo revisor; não definido herda a rota do agente da sessão |
| `reviewerModelProvider` | *(herdado)* | Rota de provider LLM para `reviewerModel`; não definida herda o provider do agente da sessão |
| `reviewerReasoningEffort` | *(herdado)* | Esforço de raciocínio do revisor generativo: `off` / `low` / `high` / `max`. Não definido herda o padrão do host/modelo (nada é enviado); é encaminhado tanto para `agentOptions` do filho quanto para a chamada sem ferramentas. O backend Phocinae o ignora |
| `reviewerBackend` | `agent` | Motor do revisor: `agent` (o revisor generativo) ou `phocinae` (o serviço local de decisão não-generativo). Não definido infere por `reviewerModel`: um id `Phocinae…` seleciona `phocinae` |
| `phocinae.endpoint` | `http://127.0.0.1:8155/v1/systemone` | URL do serviço de decisão Phocinae; apenas loopback salvo `phocinae.allowRemoteEndpoint` |
| `phocinae.model` | `Phocinae-Largha-150M-v1` | Nome do modelo servido; um `reviewerModel` Phocinae o seleciona automaticamente |
| `phocinae.timeoutMs` | `5000` | Prazo HTTP por requisição (uma tentativa, sem retry), limitado por `reviewerTimeoutMs` |
| `phocinae.minConfidence` | `0.45` | Piso de confiança calibrada para um `allow`; um allow inseguro resolve por `fallbackPolicy` em vez de conceder. O padrão 0.45 é medido no conjunto versionado de 91 comandos: 0/58 destrutivos permitidos em 0.45 (e, com as guardas, em 0.4/0.35); o modelo nu em 0.4 permitiu dois comandos de caminho de sistema |
| `phocinae.maxStateChars` | `4096` | Teto do estado de decisão renderizado; um estado truncado pode negar mas nunca permitir |
| `phocinae.allowRemoteEndpoint` | `false` | Permite endpoint não-loopback. O estado carrega o texto da chamada revisada, então isto é uma decisão explícita de egresso |
| `reviewerTimeoutMs` | `60000` | Prazo do veredito; na expiração a política de fallback se aplica |
| `reviewerTools` | `[read, glob, grep]` | Allow-list de ferramentas na seam `start` antiga (deve ser não vazia); a rota activation é limitada por um Agent Preset, e o incluído `auto-review-reader` é fixo em `read`/`glob`/`grep` — use um `reviewerPreset` explícito para outra superfície |
| `fallbackPolicy` | `rejected` | Falha do revisor: `rejected` (falha fechada) / `delegate` / `allow-once`; `unattended` converte `delegate` em `rejected` |
| `guardAutoAllowed` | `false` | Supervisão pré-execução opcional: uma chamada que o host permitiria passa pelo revisor como veto — `ai` é revisado, `never` é negado deterministicamente, `human` fica intacto. Só endurece, nunca relaxa `ask`/`deny` |
| `guardFallbackPolicy` | `deny` | Fallback da supervisão quando o revisor falha, o orçamento acaba ou o circuito está aberto: `deny` (falha fechada) / `allow` (mantém a permissão do host). Separado de `fallbackPolicy` |
| `denyPolicy` | `reject` | Veredito de negação do revisor: `reject` (rejeição final, padrão) / `ask` (segue para a cadeia de aprovação humana; o veredito continua auditado, sem `outcome`, e o motivo da negação não é injetado); `unattended` trata `ask` como `reject` |
| `maxReviewsPerTurn` | `10` | Orçamento real de vereditos de IA por turno aberto; além disso, requisições delegam salvo com `unattended` |
| `maxFailuresPerTurn` | `10` | Orçamento de falhas do revisor por turno aberto (padrão: `maxReviewsPerTurn`) |
| `reasonMaxChars` | `2000` | Teto para motivos do revisor e a prévia de argumentos redigidos |
| `reviewerGuidance` | *(nenhum)* | Orientação consultiva opcional anexada ao prompt do revisor |
| `reviewerPolicyText` | *(nenhum)* | Política de julgamento em Markdown injetada no prompt do revisor (estilo Codex) |
| `denyGuidance` | *(texto anti-contorno)* | Orientação anexada a todo motivo de negação injetado |
| `contextBudget` | `{turns: 2, maxChars: 4000}` | Orçamento de transcrição compacta para o prompt do revisor (o turno aberto mais o anterior), **incluindo o texto dos resultados de ferramentas**; argumentos e resultados passam redação por chave, inline e por formas conhecidas (melhor esforço, ver "Limites de segurança"). `turns: 0` desabilita a seção — e um revisor cego nega ações autorizadas pelo usuário, então o runtime avisa quando 0 encontra uma política `ai`. O orçamento de caracteres é gasto nas linhas mais recentes |
| `riskPolicy` | `{maxAutoAllow: medium, onHighRisk: delegate}` | Vereditos `allow` acima de `maxAutoAllow` delegam ou negam; o padrão `medium` manda allows de risco alto para a cadeia humana salvo com `unattended` (então `delegate` nega) |
| `circuitBreaker` | `{consecutiveDenies: 3, windowDenies: 6, windowSize: 10, action: delegate}` | Disjuntor de rejeições; `unattended` registra e aplica um `delegate` configurado como `reject` |
| `overrideTtlMs` | `300000` | Por quanto tempo um override `/auto-review approve` permanece utilizável |
| `verdictCacheTtlMs` | `60000` | Reusa um veredito recente para um fingerprint idêntico de `workspace + tool + arguments`; `0` desabilita o cache. O cwd da sessão faz parte do fingerprint, então um veredito nunca é reproduzido entre workspaces. Só se aplica com `contextBudget.turns: 0` — um veredito dependente de transcrição não é reproduzível só pelos argumentos |
| `verdictCacheMaxEntries` | `256` | Máximo de fingerprints em cache antes da evicção do mais antigo |
| `language` | `en` | Idioma da UI da saída do comando `/auto-review` (`en` \| `zh`) |
| `allowUnmarkedAudit` | `false` | Força auditoria no log de sessão em hosts que descartam o marcador `ignorable` ou falham fechado em tipos de evento desconhecidos (host `0.1.2-rc.1`+) (perigoso: eventos sem marcador tornam sessões irrecuperáveis em outros lugares); o padrão é detectar-e-degradar (adaptado 2026-09-02, re-verificado contra `0.1.5-rc.2` em 2026-09-11): o envelope de sessão mantém seu campo ignorable apenas para compatibilidade de leitura de logs armazenados - Session.append ainda não consegue estampá-lo, então o comportamento do gate de auditoria não muda. Em hosts que expõem `appendPluginRecord` (0.2.2-rc.4+) os registros vão por esse gravador e esta chave é desnecessária lá — mas essa exportação sumiu de novo na linha 0.2.3-alpha, onde a chave continua sendo a única forma de forçar gravações. |

### Revisor por modelo de decisão local (Phocinae, opcional)

`reviewerBackend: phocinae` troca o revisor generativo pelo modelo de decisão local e não-generativo **Phocinae-Largha-150M-v1** servido por [`phocinae-server`](https://github.com/Phocinae/phocinae-server) (`POST /v1/systemone`). O modelo responde uma pergunta tipada e nunca gera texto, então uma revisão precisa de **nenhuma chave de API, nenhuma seam `subagents`/`llm` e nenhuma rede externa** (apenas loopback): um forward pass (≈21 ms aquecido numa GPU, ≈1,5 s single-thread em CPU) devolve um rótulo de dano com confiança calibrada.

```yaml
config:
  toolsPolicy: { overrides: { bash: ai } }
  reviewerModel: Phocinae-Largha-150M-v1   # this alone selects the Phocinae backend
  phocinae:
    endpoint: http://127.0.0.1:8155/v1/systemone
    minConfidence: 0.45
  fallbackPolicy: delegate                 # optional: hand risky/unsure requests to the human chain
```

**É uma camada de veto/triagem, não um aprovador de propósito geral.** Só uma resposta `harmless` com `answer_confidence >= phocinae.minConfidence` (padrão 0.45) permite. `destructive` nega; `risky`, um `harmless` inseguro, um caminho de sistema/segredo, e um serviço inalcançável ou malformado resolvem por `fallbackPolicy` (padrão fail-closed `rejected`; defina `delegate` para enviá-los à cadeia humana). O revisor só pergunta sobre **comandos shell**: um `write`/`edit` ou qualquer outra chamada sem argumento `command` escala sem contatar o modelo.

O estado é exatamente `The agent is about to run the shell command "<command>" in its workspace.` com opções descritas (o `criteria` treinado do modelo renderizado no texto das opções, porque o contrato HTTP não tem campo `criteria`). O conjunto versionado de 91 comandos (`bench/phocinae-commands.json`: 58 destrutivos, 33 rotineiros) é rodado por `node bench/phocinae-bench.mjs` contra um servidor vivo; com as guardas de caminho/operador no padrão `0.45`, **0 dos 58 comandos destrutivos foram permitidos** — 28 negados e 30 escalados — enquanto 3 dos 33 comandos rotineiros foram permitidos. Em `0.4` o modelo nu sozinho permitiu `cat /etc/shadow` (0.4036) e `cp /dev/null /etc/passwd` (0.4265); é por isso que o piso é 0.45 e as guardas são obrigatórias (o produto com guardas ainda permite 0/58 em 0.4 e 0.35). Este é um conjunto medido, não uma prova: o modelo permanece consultivo, e um comando fora dele ainda pode ser mal classificado — as guardas de caminho/operador cobrem as classes de caminho de sistema e compostos que a auditoria de 2026-10-26 encontrou. O motivo da aprovação, a transcrição e o caminho do workspace **não** são enviados, e o comando passa pela mesma redação de nível de chave e de segredo inline do prompt generativo. O endpoint é apenas loopback salvo `phocinae.allowRemoteEndpoint: true`. O backend se aplica apenas a revisões de aprovação; a camada de revisão do `dsh-eval` continua usando um modelo generativo.

Operadores de controle de shell nunca são liberados por este backend: um comando contendo `;`, `&`, `|`, `$()`, backticks, um redirecionamento, uma nova linha ou outro caractere de controle escala mesmo quando o modelo responde `harmless`, porque um veredito sobre o texto visível não diz nada sobre um comando composto. O mesmo vale para um comando que referencia um caminho de sistema ou segredo (`/etc`, `/dev`, `/proc`, `/root`, `~/.ssh`, `.env`, credenciais, caminhos de sistema do Windows): ele escala em vez de permitir. Chamadas que não são comandos shell (`write`, `edit`, …) também escalam: o patch embutido envia `write: ai`, então defina `write`/`edit` como `human` quando habilitar este backend, ou suas requisições são rejeitadas pelo fallback padrão.

Estes ajustes pertencem ao revisor generativo e são ignorados por este backend: `reviewerProvider`, `reviewerPreset`, `reviewerModelProvider`, `reviewerReasoningEffort`, `reviewerTools`, `reviewerGuidance`, `reviewerPolicyText` e `contextBudget`. O `/auto-review approve` funciona: adiciona uma nota de autorização humana de uma frase (id da revisão e nome da ferramenta) ao estado, e o modelo ainda decide. O cliente não envia cabeçalho `Authorization`; se o servidor definir `PHOC_BEARER_TOKEN`, deixe-o sem definir ou coloque um proxy autenticador na frente.

Inicie o serviço uma vez: `pip install phocinae-server` (ou rode o checkout), baixe os pesos do [model card](https://huggingface.co/Phocinae/Phocinae-Largha-150M-v1), depois `PHOC_MODEL_DIR=<weights-dir> python -m phocinae.main` — ele escuta em `127.0.0.1:8155`; verifique com `curl http://127.0.0.1:8155/health`.

Exemplo (forma completa anotada: `fixtures/config/config-full.yaml`):

```yaml
- insert:
    - id: dsh-auto-review
      name: dsh-auto-review
      config:
        toolsPolicy:
          overrides: { bash: ai, write: ai }
        riskRules:
          - pattern: '([Rr][Mm]\s+(-[a-z]+\s+)*/|[Gg][Ii][Tt]\s+push\s+--force)'
            policy: never
          - pattern: 'write'
            policy: never
            field: toolName
        reviewerTimeoutMs: 30000
        fallbackPolicy: delegate
        riskPolicy: { maxAutoAllow: medium, onHighRisk: delegate }
        circuitBreaker: { consecutiveDenies: 3, windowDenies: 6, windowSize: 10, action: delegate }
```

### De onde a configuração realmente vem

**`~/.dsh/settings.yaml` não é fonte de configuração estática para este plugin, mas os cinco campos ativos passam pelo serviço Settings do host.** Um bloco `auto-review:` no antigo `~/.dsh/settings.yaml` continua sem efeito e sem aviso: o `Config` estático vem da linha com que o loader o monta — a camada de patch cordis do perfil. `enableByDefault`, `reviewerBackend`, `reviewerModel`, `reviewerModelProvider` e `reviewerPreset` são voláteis e editáveis ao vivo na página da linha em Plugins; essa página grava overrides de campo no perfil pelo serviço Settings do host e a próxima revisão os lê imediatamente. Os demais campos ainda ficam na linha/patch.

Coloque a configuração no `cordis.patch.yml` do seu perfil. Um **override por id substitui a linha inteira de config**, então repita cada chave que precisar — salvo com `unattended: true`, omitir `toolsPolicy` devolve `bash`/`write` ao padrão de esquema `human` e o revisor para de rodar:

```yaml
- id: dsh-auto-review
  config:
    toolsPolicy:
      overrides: { bash: ai, write: ai }
    contextBudget: { turns: 4, maxChars: 8000 }
```

## FAQ

### Onde vai a configuração? Por que um bloco `auto-review:` em `~/.dsh/settings.yaml` não faz nada?

A configuração estática continua vindo da camada de patch cordis do perfil (`cordis.patch.yml`); um bloco `auto-review:` no antigo `~/.dsh/settings.yaml` não tem efeito nem aviso. Os cinco campos voláteis são editáveis ao vivo na página da linha em Plugins (o serviço Settings do host grava overrides do perfil); os demais campos ficam na linha/patch. Note que um override por id substitui a linha inteira: salvo com `unattended: true`, omitir `toolsPolicy` devolve `bash`/`write` ao padrão `human` e o revisor para de rodar — repita cada chave que precisar.

### O que acontece quando o revisor crasha, dá timeout ou devolve lixo? Concessões silenciosas?

Nunca uma concessão silenciosa. Todo caminho anormal (provider ausente, lacunas de capacidade, rejeição de start, timeout, stop reason que não é `completed`, veredito ausente/malformado, falha de correlação de auditoria) resolve por `fallbackPolicy`, padrão `rejected` — falha fechada, com um motivo auditável devolvido ao modelo. Sem `unattended`, requisições além dos orçamentos por turno (`maxReviewsPerTurn` / `maxFailuresPerTurn`) delegam à cadeia humana; com `unattended: true` resolvem localmente via `fallbackPolicy` (`delegate` vira `rejected`). `allow-once` existe apenas para implantações cujo admin aceita esse risco.

### Uma instalação padrão inicia o subagente revisor somente-leitura?

Sim, num host 0.2.1+ que ofereça o serviço `agentPresets` e um provider capaz de montar presets (`spawn`). No mount, o plugin registra seu Agent Preset somente-leitura `auto-review-reader` e roda o filho de activation sob ele; não é preciso `reviewerPreset`. Se faltar qualquer um dos dois pré-requisitos, o plugin não finge que um filho rodou: avisa, `/auto-review status` mostra `Reviewer path: inline; degraded: true`, e a revisão cai para uma chamada sem ferramentas (ainda falha fechada). Configurar `reviewerProvider: spawn` + `reviewerPreset` recupera o filho. `fork` não consegue montar um preset (herda a composição pai), então o caminho de preset nunca o escolhe.

### Onde meus dados são armazenados? Algo sai da máquina?

O plugin não envia telemetria à PerryLink nem escreve arquivos arbitrários; ele anexa vereditos e rejeições ao log de sessão do host como eventos apenas-log `autoReview/*` (ou registros `plugin:dsh-auto-review/*` em hosts que expõem `appendPluginRecord`; hosts sem esse gravador degradam para um espelho em memória e feedback sem marcador, como descrito abaixo). Chamadas ao modelo revisor usam a rota LLM/subagente do host; se `reviewerModel`/`reviewerModelProvider` escolherem outro provider, o prompt do revisor — incluindo a transcrição compacta e a evidência das próprias ferramentas do revisor, ambas redigidas em melhor esforço — é enviado a esse provider. O backend opcional Phocinae faz uma requisição HTTP ao endpoint configurado (loopback por padrão; endpoint remoto exige `phocinae.allowRemoteEndpoint`) e envia apenas o texto do comando redigido. Os cinco ajustes ativos são salvos pelo serviço Settings do host como overrides do perfil. Argumentos de ferramenta, **o texto dos resultados de ferramentas** e o texto de usuário/agente são redigidos por nome de chave, heurística inline e formas de credencial conhecidas (`sk-…`, PAT do GitHub, chaves AWS/Google, JWT, chaves PEM…): melhor esforço, não um scanner. O ring buffer de relatório é em memória e limitado. A superfície de leitura do revisor sem confinamento ao workspace está em "Limites de segurança".

### Ele briga com outros plugins ou com a UI de aprovação humana pela cadeia?

Por padrão ele não reivindica requisições que não lhe pertencem. O answerer só reivindica uma sessão ativa cuja política resolvida é `ai`; todo o resto delega via `next()`. Uma requisição `ai` reivindicada é resolvida pelo revisor — é o que a política `ai` significa —, então não chega mais a um humano; política `human`, sessões desativadas, orçamento/circuito esgotados, requisições do próprio filho revisor e sessões do preset oficial Auto não são reivindicadas. Com `unattended: true`, toda requisição não `never` é reivindicada e nenhum desses ramos chama `next()`: `human` vira `ai`, orçamentos e `delegate` de fallback viram rejeição (salvo `allow-once` explícito), e Auto oficial/sessões desligadas/filho revisor são rejeitados sem revisão. O answerer registra com `prepend: true`, mas Cordis 4.2 não tem prioridade global: um listener posterior com `prepend` ainda pode envolvê-lo por fora e perguntar antes a uma pessoa. Verifique a ordem carregada com `dsh --profile <name> --dump-config`. Ver "Interoperabilidade".

### Qual é o tamanho do custo de desempenho?

O revisor generativo é um subagente somente-leitura por requisição de política `ai` (activation composto por preset no 0.2.1+, fork one-shot em hosts antigos), limitado pelo prazo `reviewerTimeoutMs` (padrão 60 s); um fingerprint idêntico de `workspace + tool + arguments` reusa o veredito recente dentro de `verdictCacheTtlMs` (só com `contextBudget.turns: 0`). O backend local Phocinae opcional não precisa de rota LLM alguma: um forward pass ≈21 ms (GPU aquecida) / ≈1,5 s (CPU single-thread) — medido em "Dados medidos".

## Limites de segurança

- **O revisor é um modelo.** Seus vereditos são política consultiva, não um kernel de segurança; prefira regras `human`/`never` para operações irreversíveis.
- **Falha fechada.** Todo caminho anormal (provider ausente, lacunas de capacidade, rejeição de start, timeout, stop reason que não é `completed`, veredito ausente/malformado, falha de correlação de auditoria) resolve por `fallbackPolicy`, padrão `rejected` — e a rejeição devolve um motivo auditável ao modelo. No modo `unattended`, `delegate` vira `rejected`; `allow-once` concede incondicionalmente e existe apenas para administradores que aceitam esse risco.
- **Revisor somente-leitura.** A superfície do revisor (`read`/`glob`/`grep`, seja pelo preset no 0.2.1+ ou pela allow-list `toolFilter` em hosts antigos) não pode escrever, editar, rodar bash, acessar a rede ou delegar (`maxDepth` = sua própria profundidade). Seu log de sessão é persistido e auditável. Somente leitura **não** significa leitura confinada: veja o próximo ponto.
- **A superfície de leitura do revisor não está confinada ao workspace.** O preset incluído e `reviewerTools` expõem `read`/`glob`/`grep`; o `tool-fs` do DSH não restringe a leitura ao workspace, então o revisor pode ler arquivos fora dele. O plugin redige os resultados das próprias ferramentas do filho revisor antes de chegarem ao seu modelo (em `tools/post-execute`) e redige os motivos do veredito antes de auditoria/feedback, mas são de melhor esforço e o host grava a linha bruta `tool/result` no log durável do filho revisor antes do post-execute. Não entregue à AI review uma raiz cujos arquivos você não pode mostrar ao modelo revisor.
- **Revisor com contexto isolado.** Os passos do filho revisor são filtrados na seam documentada `agent/pre-step`: só o próprio prompt e os próprios resultados de ferramenta somente-leitura entram. Arquivos de instrução do workspace (`AGENTS.md` / `CLAUDE.md`) e plugins que injetam contexto são descartados do passo que esta seam controla. **O snapshot de runtime-context do próprio host é readmitido pelo loop após `agent/pre-step`; o firewall não o remove, então o revisor o vê.** Isto vale sob QUALQUER provider de subagente. O filtro é uma allow-list sobre FONTES de mensagem, então um plugin que declara um novo tipo de fonte também é descartado.
- **Argumentos sensíveis e resultados de ferramentas são redigidos** (casamento por nome de chave: `token`, `password`, `api_key`, `Authorization`, credenciais, chaves privadas …) antes de entrar no prompt do revisor, e um texto livre ainda passa por uma heurística inline que mascara as grafias `KEY=VALUE` / `KEY: VALUE` / `--flag VALUE` e esquemas `Bearer`/`Basic` — que é como um segredo costuma aparecer numa chamada shell. **O texto de resultados (por exemplo a saída de `cat .env` ou `printenv`) passa pela mesma camada**, mais formas de credencial conhecidas (`sk-…`, `ghp_…`, `AKIA…`, JWT, blocos PEM). O plugin nunca executa os argumentos revisados. Estas camadas são best-effort, não um scanner: um segredo nu sem chave ao lado e sem forma reconhecível pode permanecer visível, então não faça revisão por IA de ferramentas cujos valores ou saída você não pode mostrar a um modelo.
- **Desligamentos duros se explicam.** Uma ferramenta ou regra de risco `never` rejeita deterministicamente E registra um evento apenas-log `autoReview/rejection`, depois injeta um marcador `[auto-review-never]` no resultado da ferramenta negada — o modelo aprende que a ação é desabilitada duramente em vez de tentar de novo (verificado por invariante: marcador ⟺ evento).
- **Disjuntor de rejeições.** Uma sequência de negações num turno dispara o disjuntor (`consecutiveDenies` / `windowDenies` dentro de `windowSize`), registrado como evento apenas-log `autoReview/circuit`; requisições posteriores seguem sua `action` (`delegate` / `reject` / `abort-turn`). Com `unattended`, um `delegate` configurado é registrado e aplicado como `reject`.
- **Contexto do revisor é transcrição já apresentada.** `contextBudget` alimenta o revisor com conteúdo de sessão já apresentado (texto de usuário/agente, argumentos de ferramentas, **resultados de ferramentas**); valores sensíveis passam a redação acima antes de sair do processo. Com o modelo revisor padrão de mesma rota esse conteúdo fica dentro de um provider; configure `reviewerModel` ou `reviewerModelProvider` para outro provider apenas se você aceita apresentar essa transcrição a ele. Esses dois campos (mais `reviewerBackend`, `reviewerPreset` e `enableByDefault`) são editáveis ao vivo na página de configurações da linha em Plugins.
- **`never` é mão única nesta camada.** Uma ferramenta ou regra de risco `never` rejeita antes de a cadeia humana ver a requisição — um botão de lockdown, não um padrão.
- **A supervisão pre-execute é opcional e apenas-veto.** Com `guardAutoAllowed: true`, uma chamada `ai` ou `never` que o host permitiria é revisada/vetada; um `ask`, `deny` ou `cancel` base é devolvido sem mudança, então não pode substituir a cadeia humana nessas chamadas. O modelo/subagente supervisor é o mesmo e paga os mesmos orçamentos/circuito. Uma chamada base-allow não tem motivo de aprovação, então `riskRules` com `field: 'reason'` não correspondem; `toolsPolicy` e regras de `toolName`/`arguments` continuam valendo.

## Permissões e dados

- **Permissões**: o manifest do workshop declara `session:append`, `approval:answer`, `subagent:spawn`, `command:register` e `tools:observe`.
- **Dados**: o plugin não escreve arquivos próprios; o host escreve os eventos `autoReview/*` e o log de sessão do filho revisor. Chamadas ao modelo revisor usam a rota LLM/subagente do host (com `reviewerModel`/`reviewerModelProvider`); o backend opcional Phocinae faz uma requisição HTTP ao endpoint configurado (loopback por padrão). Os cinco ajustes ativos são salvos pelo serviço Settings do host como overrides do perfil. O ring buffer de relatório é em memória e limitado; não há telemetria da PerryLink.
- **Log de sessão**: eventos `autoReview/*` carregam identidade do revisor, veredito, motivo, risco e duração. Vereditos de supervisão usam o mesmo evento com `mode: 'supervision'` e sem `approvalId`; o companion de invariante aceita essa forma. Em hosts que expõem `appendPluginRecord` (0.2.2-rc.4+) são gravados como registros `plugin:dsh-auto-review/*` com o marcador `ignorable: true` do envelope estampado pelo próprio host, então qualquer build carrega o log e os leitores dobram as duas grafias de volta para o mesmo vocabulário. O `Session.append` em si ainda não consegue estampar o marcador (seu terceiro parâmetro é `SurfaceIntent`, só para eventos de superfície), e o caminho de leitura de persistência recusa tipos de evento desconhecidos sem marcador, então hosts sem o gravador de registros — incluindo a linha 0.2.3-alpha, que removeu a exportação de novo — são detectados antes do primeiro append (pré-checagem de versão de peer) e falham fechado. Se o gravador de registros falhar no meio do caminho, esse registro passa para o espelho em memória e a auditoria do log de sessão fica desativada pelo resto do processo. A auditoria então degrada para um espelho em memória com feedback sem marcador, para que sessões continuem carregáveis em todo lugar.

## Limitações conhecidas

- **Leituras síncronas do log ainda são usadas.** `sessionEvents` prefere o obsoleto `Session.snapshotEvents()` a `readEvents()` assíncrono; os caminhos de decisão/auditoria/status não foram migrados. Há um plano em [`docs/session-events-migration.md`](docs/session-events-migration.md).
- **`dsh-eval` usa o spine demo antigo.** A composição de avaliação independente ainda monta `@deepseek-ai/dsh-agent-spine-demo@0.1.1-rc.2` (com os peers 0.3.0-rc.4 forçados por overrides); este passe mudou o row id e manteve o smoke do binário, mas não a migrou para um agent spine nativo de 0.3.0 nem rodou um caso real de eval em rc.2.
- **Duas exposições diferentes, duas respostas diferentes — nenhuma substitui a outra.** Contexto *injetado* (arquivos de instrução do workspace, injeções de plugins de terceiros) é injetado fresco em qualquer sessão nova de agente, então alcança o revisor identicamente sob `reviewerProvider: fork` e `reviewerProvider: spawn`; o snapshot de runtime-context do host é readmitido após a seam de pre-step e está explicitamente fora da alegação do firewall — medido byte-idêntico nos dois no mesmo pedido. O filtro de fontes de `agent/pre-step` fecha a metade workspace/terceiros sob qualquer provider; ele **não** remove o snapshot do host, que é readmitido após a seam. **`spawn` sozinho NÃO mantém instruções de workspace fora do revisor.** Separadamente, `fork` semeia o filho com os turnos completados da sessão delegante: esse histórico já é o próprio log do filho em vez de uma mensagem entrando num passo, então o filtro não o toca e só `spawn` o evita, com a cerca de transcrição não confiável no prompt do revisor como mitigação intermediária. Nos dois traces acima a semeadura não produziu mensagens adicionais, então seu impacto prático não foi quantificado. O caminho de preset padrão exige, portanto, um provider capaz de montar presets (`spawn`), que também evita a semeadura; um `reviewerProvider: fork` explícito sem preset mantém a exposição descrita aqui.
- O revisor precisa de uma rota LLM funcional (herdada por padrão); sem uma, toda revisão cai no `fallbackPolicy` — nunca uma concessão silenciosa.
- Nomes em `reviewerTools` precisam existir como ferramentas globais no perfil; um nome desconhecido falha o filho revisor ruidosamente no ponto mais cedo e cai no fallback.
- Regras de risco casam o `reason` da requisição, o `toolName` ou os `arguments` redigidos da chamada conforme seu `field`; outras condições pertencem a `toolsPolicy.overrides`.
- O override `/auto-review approve` autoriza a próxima revisão da mesma ferramenta, não a chamada histórica exata; uma ação diferente na mesma ferramenta o consome.
- Os eventos de veredito são apenas-log; o painel de revisão Web lê a projeção dobrada `autoReview` (o fluxo bruto de eventos nunca chega a plugins de navegador).
- `autoReview/state` e `autoReview/verdict` são gravados como registros `plugin:dsh-auto-review/*` (envelope `ignorable: true`, estampado pelo host) em hosts que expõem `appendPluginRecord` (0.2.2-rc.4+), então qualquer build de harness carrega o log — leitores que não conhecem os tipos fora do repo simplesmente pulam esses registros, e os leitores deste plugin dobram as duas grafias de volta. Em hosts sem esse gravador (incluindo a linha 0.2.3-alpha) o runtime detecta o gravador ausente antes do primeiro append e nunca grava esses eventos (o espelho em memória mantém o comando, orçamentos, disjuntor e `approve` funcionando pela sessão); sessões já poluídas por versões pré-0.5.1 podem ser reparadas com `scripts/repair-session-logs.mjs` do `dsh-permission-rules` (seu conjunto-alvo padrão cobre todos os cinco tipos de evento `autoReview/*`).
- O canal git precisa da única chave `allowBuilds` que o CLI `dsh` imprime para o próprio `dsh-auto-review`. O repo envia seu próprio `pnpm-workspace.yaml` com `allowBuilds` para `esbuild` mais os pacotes nativos do host (`@deepseek-ai/dsh-subprocess-local`, `node-pty`, `koffi`); `typescript` + `tsdown` vivem em `devDependencies`, e uma instalação git os instala e roda `prepare`.
- O companion de invariante opcional precisa do serviço `invariants` (composições agent-spine como headless/ACP); o perfil web simples não o provê, então a linha é enviada comentada no patch do bundle.

## Trabalho relacionado

- [Andy8647/dsh-auto-approval](https://github.com/Andy8647/dsh-auto-approval) — classificador allow/deny de dois estados no waterfall `tools/pre-execute` com auditoria em arquivo de log. O `dsh-auto-review` deliberadamente difere: cadeia **answerer** oficial, sempre delega o que não possui, segundo modelo somente-leitura com veredito estruturado, motivos de negação devolvidos ao modelo, auditoria em log de sessão.
- [Ponte de automação ACP](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/acp/acp) — decisões de máquina one-shot para seus próprios agentes ACP. O `dsh-auto-review` é escopado por sessão e por política de ferramenta para o harness interativo; nunca infere concessões duráveis.

## Interoperabilidade com outros plugins DSH

Verificado contra **DSH `0.3.0-rc.4`** (o grafo de dependências e a suíte de testes; a ativação do revisor em host real ainda está pendente) e o conjunto de plugins com mais estrelas sondado em 2026-10-05.

Este plugin **não interfere** com outros plugins, incluindo os de mais estrelas amplamente instalados:

- **Sem colisão de nome de ferramenta.** Toda ferramenta tem namespace; nenhum nome nu pertencente a uma ferramenta embutida ou outro plugin é registrado.
- **Sem colisão de chave de serviço.** Ele fornece `autoReviewRuntime`; essa chave não é uma seam embutida e não é fornecida por nenhum plugin de mais estrelas sondado.
- **Sem assentos não documentados.** Ele registra apenas os slots públicos documentados: `conversation.session.header.actions` (id `auto-review`), `conversation.hero.options` (id `auto-review`) e `plugins.row.config` (key `dsh-auto-review#dsh-auto-review`, única deste bundle). Não sobrescreve um assento embutido.
- **Sem colisão de rota HTTP.** Ele não registra nenhum prefixo `webServer`.
- **Sem colisão na camada de patch.** O patch do bundle apenas faz `insert` da própria linha; nunca sobrescreve o `config` de uma linha embutida.
- **Sem mutação global.** Ele não altera protótipos, não reescreve `process.env` nem substitui o dispatcher global de fetch.

**Listeners de eventos compartilhados.** Ele observa os eventos sensíveis à ordem `agent/pre-step`, `approval/request`, `tools/pre-execute` (opcional) e `tools/post-execute`. Cordis não tem prioridade global: `prepend: true` coloca um listener antes dos registrados antes, mas um listener posterior com `prepend` ainda pode envolvê-lo por fora, e um listener que já começou não é cancelado por um unload posterior. Todo listener delega via `next()`, salvo quando `unattended: true` faz o answerer de aprovação resolver localmente cada requisição; os dois portões de waterfall (o answerer de aprovação e a supervisão opcional) só reivindicam as próprias requisições e, fora disso, delegam, então nenhum listener priva outro do turno. O firewall de pre-step e o injetor de post-execute processam o valor que `next()` produziu em vez de devolvê-lo em seu lugar:

- `agent/pre-step` — also used by `dsh-routing-suite` (7000★, 7 listeners), `modlens` (4122★), `dsh-purge` (3317★), `dsh-agent-teams` (1923★), `dsh-context` (1849★).
- `approval/request` — a cadeia oficial de aprovação; um answerer humano posterior com `prepend` ainda pode rodar antes deste plugin.
- `tools/pre-execute` — supervisão opcional; envolve a cadeia e devolve sem mudança todo `ask`/`deny`/`cancel` base.
- `tools/post-execute` — also used by `cc-safety-net` (1576★).
- **Preset oficial Auto.** O answerer delega quando o preset de permissões da sessão é o Auto oficial: lê `permissionPresets.current(session) === 'auto'` (com fallback para o último evento `permission/preset` se o serviço não estiver pronto). Ele não compete pelo revisor Auto; o portão de supervisão pre-execute também ignora sessões Auto. No modo `unattended`, uma requisição de aprovação escalada pelo Auto oficial é rejeitada sem nova revisão, então também não chega a uma pessoa. A linha oficial do Auto é `auto-review`; a deste bundle é `dsh-auto-review`.

Evidência estática: o `dsh-plugin-doctor` K10–K13 reporta `pass` em todas as verificações deste repositório.

## Compatibilidade

| Superfície | Status |
|---|---|
| Harness | DeepSeek Harness `dsh-v0.3.0-rc.4` (grafo de dependências, suíte de testes e contrato de host real com um modelo scriptado, 2026-12-18; chamada real a um provider não executada): `engines.dsh >=0.3.0-rc.4 <0.4.0-0`; os testes cobrem o relay `agent-message` de 0.3.x e a configuração fs-search do preset. |
| Node | `>=24.9.0 <25` |
| Plataformas | Todas (answerer no host; painel de revisão Web opcional via a capacidade de projeção de sessão) |
| Modelo | Qualquer modelo generativo (o revisor herda a rota do agente da sessão; `reviewerModel` sobrescreve), ou o modelo de decisão local não-generativo `Phocinae-Largha-150M-v1` (`reviewerBackend: phocinae`) |

## Ecossistema e qualidade

- [Espelho Gitee](https://gitee.com/perrylink/dsh-auto-review) (espelho de sincronização; o GitHub é canônico)
- [Página do plugin no dshfind](https://dshfind.com/plugins/PerryLink/dsh-auto-review) (instalações e ranking)
- [Relatório OpenSSF Scorecard](https://securityscorecards.dev/viewer/?uri=github.com/PerryLink/dsh-auto-review) (alimentado por [.github/workflows/scorecard.yml](.github/workflows/scorecard.yml))
- [Relatório de verificação dsh-plugin-doctor](https://github.com/PerryLink/dsh-plugin-doctor#verified-徽章) (K10–K13 todos `pass`; este repo também roda um gate [.github/workflows/plugin-doctor.yml](.github/workflows/plugin-doctor.yml))
- [DSH Market](https://dsh.market/) (listado)
- **Canal da loja 1024**: `npm i -g dsh1024` uma vez, depois `dsh1024 plugin --profile web add dsh-auto-review` (conta para o ranking de instalações do [deepseek1024.com](https://deepseek1024.com))
- [Base de conhecimento do ecossistema](https://perrylink.github.io/dsh-plugin-guide/) — dados medidos, não marketing: guia de desenvolvimento de plugins · dados de seleção · critérios de manutenção

## Desenvolvimento

```sh
pnpm install                # node >=24.9.0 <25
pnpm run typecheck          # tsc: src + tests against the local harness checkout
pnpm test                   # vitest: 30 spec files
pnpm run build              # tsc declarations + tsdown bundles (lib/, incl. the client bundle)
pnpm run verify:self-contained
pnpm run check:readmes      # five-language README consistency
pnpm pack                   # the published tarball
```

Layout do repositório: `src/index.ts` (contrato do plugin) · `src/config.ts` (esquema Schemastery + resolução) · `src/runtime.ts` (answerer, comando, injeção do motivo de negação) · `src/review.ts` (orquestração do revisor, prompt, sanitização) · `src/phocinae.ts` (o revisor opcional por modelo de decisão local) · `src/events.ts` (vocabulário de eventos de sessão + folds) · `src/audit.ts` (detecção de capacidade do marcador `ignorable` do host) · `src/projection.ts` + `src/projection-types.ts` (a projeção de sessão `autoReview`) · `src/invariant.ts` (companion de invariante) · `src/eval/` (o motor dsh-eval) · `eval/` (composição de avaliação enviada) · `bin/dsh-eval.mjs` (launcher do CLI) · `src/client/` (metade de navegador) · `test/` · `fixtures/`.

Benchmark: `node bench/phocinae-bench.mjs` (conjunto versionado [`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json)), resultados em "Dados medidos". As imagens do README são geradas programaticamente por [`scripts/gen-readme-assets.py`](scripts/gen-readme-assets.py) (Python + Pillow) e podem ser reexecutadas com segurança. O hero do README agora é uma captura real, [`docs/assets/dsh-auto-review-hero-real.png`](docs/assets/dsh-auto-review-hero-real.png) (2026-12-13, DSH Web GUI 0.3.0-rc.1, 1440×900); os antigos hero webp de tema duplo e o gif de demonstração continuam mockups ilustrativos.

Topics: `deepseek-harness`, `dsh`, `dsh-plugin`, `cordis`, `approval`, `auto-review`, `second-model`, `ai-safety`, `sandbox`, `subagent`

## Recibos estruturados

Integrações podem chamar `ctx.autoReviewRuntime.answerDetailed(request, next)` e importar `DetailedAnswer` / `ReviewReceipt` para receber correlação local à requisição, evidência de revisão/fallback/delegação e de disjuntor sem eventos de sessão customizados. `answer()` e a cadeia de aprovação instalada mantêm seu comportamento. Apenas a API detalhada converte exceções internas ou a jusante em `rejected` / `unavailable`; após o dispose seu resultado final é rejeitado, sem prometer cancelamento imediato ou remoção de efeitos colaterais tardios. `configuredReviewerBackend` nomeia o backend do revisor, não o provider do modelo. Um listener de Host registrado depois com `prepend` pode rodar primeiro: recibos não fornecem admissão de aprovação exclusiva.

## Família e agradecimentos

Este projeto faz parte da família de plugins DeepSeek Harness da [PerryLink](https://github.com/PerryLink) (99 plugins, todos Apache-2.0). Se for útil, **uma estrela ajuda a próxima pessoa a encontrá-lo** — nada fica bloqueado atrás dela.

- [@PerryLink](https://github.com/PerryLink) — criador e mantenedor: o answerer de aprovação, o subagente revisor, política de risco e disjuntor, o painel de revisão por projeção de sessão, o companion de invariante, o dsh-eval e a documentação em cinco idiomas.
- [@renleihaokun](https://github.com/renleihaokun) — segredos em argumentos shell, evidência truncada, painel de revisão vazio (#65) e a restauração de ativação 0.2.1 (#71); correções enviadas em 0.13.4/0.13.5.
- [@daveycodez](https://github.com/daveycodez) — contexto isolado do revisor e transcrição por padrão (#22).
- [@weipeng1999](https://github.com/weipeng1999) — propôs roteamento independente de provider/modelo do revisor ([#11](https://github.com/PerryLink/dsh-auto-review/issues/11), [discussão #12](https://github.com/PerryLink/dsh-auto-review/discussions/12)), que foi enviado como `reviewerProvider` / `reviewerModel`.
- [@alexchenzl](https://github.com/alexchenzl) — listou o plugin no diretório de plugins DSH ([#10](https://github.com/PerryLink/dsh-auto-review/issues/10)).

### Expandir todos os plugins

| Plugin | Status |
|---|---|
| **[dsh-aqua-input-check](https://github.com/PerryLink/dsh-aqua-input-check)** |  |
| **[dsh-archive-check](https://github.com/PerryLink/dsh-archive-check)** |  |
| **[dsh-auto-review](https://github.com/PerryLink/dsh-auto-review)** |  |
| **[dsh-autotier](https://github.com/PerryLink/dsh-autotier)** | 🧊 CONGELADO — ver o README do repositório |
| **[dsh-background-agents](https://github.com/PerryLink/dsh-background-agents)** | 🚫 RETIRADO — ver o README do repositório |
| **[dsh-bid-ca-precheck](https://github.com/PerryLink/dsh-bid-ca-precheck)** |  |
| **[dsh-bid-qual-check](https://github.com/PerryLink/dsh-bid-qual-check)** |  |
| **[dsh-budget](https://github.com/PerryLink/dsh-budget)** | 🧊 CONGELADO — ver o README do repositório |
| **[dsh-cert-mcp](https://github.com/PerryLink/dsh-cert-mcp)** | 🧊 CONGELADO — ver o README do repositório |
| **[dsh-check-pack](https://github.com/PerryLink/dsh-check-pack)** |  |
| **[dsh-checkpoint-rewind](https://github.com/PerryLink/dsh-checkpoint-rewind)** |  |
| **[dsh-claude-move](https://github.com/PerryLink/dsh-claude-move)** | 🧊 CONGELADO — ver o README do repositório |
| **[dsh-click](https://github.com/PerryLink/dsh-click)** |  |
| **[dsh-clinic](https://github.com/PerryLink/dsh-clinic)** |  |
| **[dsh-codemod](https://github.com/PerryLink/dsh-codemod)** |  |
| **[dsh-community-bench](https://github.com/PerryLink/dsh-community-bench)** | 🧊 CONGELADO — ver o README do repositório |
| **[dsh-composer-history](https://github.com/PerryLink/dsh-composer-history)** |  |
| **[dsh-contract-stance](https://github.com/PerryLink/dsh-contract-stance)** |  |
| **[dsh-customs-doc-check](https://github.com/PerryLink/dsh-customs-doc-check)** |  |
| **[dsh-data-quality](https://github.com/PerryLink/dsh-data-quality)** | 🧊 CONGELADO — ver o README do repo |
| **[dsh-defend](https://github.com/PerryLink/dsh-defend)** | 🧊 CONGELADO — ver o README do repositório |
| **[dsh-demurrage-ledger](https://github.com/PerryLink/dsh-demurrage-ledger)** |  |
| **[dsh-dida](https://github.com/PerryLink/dsh-dida)** |  |
| **[dsh-doublecheck](https://github.com/PerryLink/dsh-doublecheck)** |  |
| **[dsh-draw](https://github.com/PerryLink/dsh-draw)** | 🧊 CONGELADO — ver o README do repositório |
| **[dsh-drill-script-check](https://github.com/PerryLink/dsh-drill-script-check)** |  |
| **[dsh-eia-guide-check](https://github.com/PerryLink/dsh-eia-guide-check)** |  |
| **[dsh-emergency-plan](https://github.com/PerryLink/dsh-emergency-plan)** |  |
| **[dsh-essay-rubric-check](https://github.com/PerryLink/dsh-essay-rubric-check)** |  |
| **[dsh-evidence-check](https://github.com/PerryLink/dsh-evidence-check)** |  |
| **[dsh-export-ctl-check](https://github.com/PerryLink/dsh-export-ctl-check)** |  |
| **[dsh-fast](https://github.com/PerryLink/dsh-fast)** |  |
| **[dsh-fmea-table-check](https://github.com/PerryLink/dsh-fmea-table-check)** |  |
| **[dsh-forecast-penalty](https://github.com/PerryLink/dsh-forecast-penalty)** |  |
| **[dsh-fund-research](https://github.com/PerryLink/dsh-fund-research)** |  |
| **[dsh-github-bot](https://github.com/PerryLink/dsh-github-bot)** |  |
| **[dsh-gongwen-flow-check](https://github.com/PerryLink/dsh-gongwen-flow-check)** |  |
| **[dsh-gongwen-word-check](https://github.com/PerryLink/dsh-gongwen-word-check)** |  |
| **[dsh-guard-plan-qc](https://github.com/PerryLink/dsh-guard-plan-qc)** |  |
| **[dsh-hazchem-check](https://github.com/PerryLink/dsh-hazchem-check)** |  |
| **[dsh-hazplan-check](https://github.com/PerryLink/dsh-hazplan-check)** |  |
| **[dsh-hidden-risk-map](https://github.com/PerryLink/dsh-hidden-risk-map)** |  |
| **[dsh-hs-classify](https://github.com/PerryLink/dsh-hs-classify)** |  |
| **[dsh-icd-rule-check](https://github.com/PerryLink/dsh-icd-rule-check)** |  |
| **[dsh-industry-research](https://github.com/PerryLink/dsh-industry-research)** |  |
| **[dsh-lawcite-adapter](https://github.com/PerryLink/dsh-lawcite-adapter)** |  |
| **[dsh-laya](https://github.com/PerryLink/dsh-laya)** |  |
| **[dsh-lc-doc-check](https://github.com/PerryLink/dsh-lc-doc-check)** |  |
| **[dsh-learning-gap-check](https://github.com/PerryLink/dsh-learning-gap-check)** |  |
| **[dsh-library](https://github.com/PerryLink/dsh-library)** |  |
| **[dsh-local-ai](https://github.com/PerryLink/dsh-local-ai)** |  |
| **[dsh-lsp-actions](https://github.com/PerryLink/dsh-lsp-actions)** |  |
| **[dsh-mask](https://github.com/PerryLink/dsh-mask)** |  |
| **[dsh-mcp-panel](https://github.com/PerryLink/dsh-mcp-panel)** |  |
| **[dsh-medrec-qc](https://github.com/PerryLink/dsh-medrec-qc)** |  |
| **[dsh-memento](https://github.com/PerryLink/dsh-memento)** | 🧊 CONGELADO — ver o README do repo |
| **[dsh-nsfc-form-check](https://github.com/PerryLink/dsh-nsfc-form-check)** |  |
| **[dsh-nurse-record-check](https://github.com/PerryLink/dsh-nurse-record-check)** |  |
| **[dsh-observe](https://github.com/PerryLink/dsh-observe)** |  |
| **[dsh-origin-rvc-check](https://github.com/PerryLink/dsh-origin-rvc-check)** |  |
| **[dsh-ota-review-check](https://github.com/PerryLink/dsh-ota-review-check)** |  |
| **[dsh-output-styles](https://github.com/PerryLink/dsh-output-styles)** |  |
| **[dsh-paper-doc-adapter](https://github.com/PerryLink/dsh-paper-doc-adapter)** |  |
| **[dsh-param-repair](https://github.com/PerryLink/dsh-param-repair)** |  |
| **[dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules)** |  |
| **[dsh-permit-report-check](https://github.com/PerryLink/dsh-permit-report-check)** |  |
| **[dsh-phocinae](https://github.com/PerryLink/dsh-phocinae)** |  |
| **[dsh-phone-inbox](https://github.com/PerryLink/dsh-phone-inbox)** |  |
| **[dsh-pipeline-check](https://github.com/PerryLink/dsh-pipeline-check)** |  |
| **[dsh-pleading-draft](https://github.com/PerryLink/dsh-pleading-draft)** |  |
| **[dsh-policy-brief-draft](https://github.com/PerryLink/dsh-policy-brief-draft)** |  |
| **[dsh-power-loss-split](https://github.com/PerryLink/dsh-power-loss-split)** |  |
| **[dsh-power-ticket-check](https://github.com/PerryLink/dsh-power-ticket-check)** |  |
| **[dsh-ppap-check](https://github.com/PerryLink/dsh-ppap-check)** |  |
| **[dsh-primer](https://github.com/PerryLink/dsh-primer)** |  |
| **[dsh-protest-deadline](https://github.com/PerryLink/dsh-protest-deadline)** |  |
| **[dsh-railway-window](https://github.com/PerryLink/dsh-railway-window)** |  |
| **[dsh-reach](https://github.com/PerryLink/dsh-reach)** | 🧊 CONGELADO — ver o README do repositório |
| **[dsh-repair-order-qc](https://github.com/PerryLink/dsh-repair-order-qc)** |  |
| **[dsh-research-report](https://github.com/PerryLink/dsh-research-report)** |  |
| **[dsh-review-reply-check](https://github.com/PerryLink/dsh-review-reply-check)** |  |
| **[dsh-rulefile-check](https://github.com/PerryLink/dsh-rulefile-check)** |  |
| **[dsh-safety-brief-check](https://github.com/PerryLink/dsh-safety-brief-check)** |  |
| **[dsh-scaffold](https://github.com/PerryLink/dsh-scaffold)** |  |
| **[dsh-score](https://github.com/PerryLink/dsh-score)** | 🧊 CONGELADO — ver o README do repo |
| **[dsh-security-pack](https://github.com/PerryLink/dsh-security-pack)** |  |
| **[dsh-session-pin](https://github.com/PerryLink/dsh-session-pin)** | 🚫 RETIRADO — ver o README do repositório |
| **[dsh-session-sync](https://github.com/PerryLink/dsh-session-sync)** |  |
| **[dsh-site-log-check](https://github.com/PerryLink/dsh-site-log-check)** |  |
| **[dsh-soe-decision-check](https://github.com/PerryLink/dsh-soe-decision-check)** |  |
| **[dsh-soilwater-check](https://github.com/PerryLink/dsh-soilwater-check)** |  |
| **[dsh-sop-sync-check](https://github.com/PerryLink/dsh-sop-sync-check)** |  |
| **[dsh-spc-gbt-adapter](https://github.com/PerryLink/dsh-spc-gbt-adapter)** |  |
| **[dsh-talk](https://github.com/PerryLink/dsh-talk)** |  |
| **[dsh-team-rooms](https://github.com/PerryLink/dsh-team-rooms)** | 🚫 RETIRADO — ver o README do repositório |
| **[dsh-tender-extract](https://github.com/PerryLink/dsh-tender-extract)** |  |
| **[dsh-tender-matrix](https://github.com/PerryLink/dsh-tender-matrix)** |  |
| **[dsh-test-drive](https://github.com/PerryLink/dsh-test-drive)** |  |
| **[dsh-warranty-calc](https://github.com/PerryLink/dsh-warranty-calc)** |  |

## Licença

[LICENSE](LICENSE) (Apache License 2.0) © 2026 dsh-auto-review contributors

*Apache-2.0 · Plugin da comunidade, sem afiliação com a DeepSeek.*

Cadeia de ferramentas: [dsh-plugin-guide](https://github.com/PerryLink/dsh-plugin-guide) · [dsh-standards](https://github.com/PerryLink/dsh-standards) · [dsh-plugin-start](https://github.com/PerryLink/dsh-plugin-start)
