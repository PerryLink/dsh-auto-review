# dsh-auto-review

**Консультативная проверка вторым моделем в цепочке согласования — fail-closed по умолчанию, полный аудит по журналу сессии (не является ядром безопасности).**

Плагин согласования со второй ИИ-моделью для DeepSeek Harness: когда действие выходит за пределы песочницы, субагент-рецензент в режиме только чтения (или локальная модель Phocinae) изучает данные и возвращает обоснованный вердикт с fail-closed по умолчанию.

> Совместимость: DSH `>=0.4.0-rc.1 <0.5.0-0` · Node `^24.22.3 || >=26.13.1` · Лицензия `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · **Русский** · [Демо](docs/DEMO.md)

```sh
dsh plugin --profile web add dsh-auto-review
```

![Реальный скриншот dsh-auto-review: панель AI Review в DSH Web GUI](docs/assets/dsh-auto-review-hero-real.png)

## Что это такое

Основа `dsh-auto-review` — **плагин проверки согласований для DeepSeek Harness** (плюс два опциональных CLI: `dsh-eval` и `dsh-auto-review-mcp`). Субагент с доступом только на чтение (`read`/`glob`/`grep`) возвращает `{ decision, reason, riskLevel }` и передаёт причину отказа вызывающей модели.

![Схема работы dsh-auto-review](docs/assets/dsh-auto-review-flow-v5-light.svg)

## Быстрый старт за три шага

1. **Установка** (рекомендуется npm):

   ```sh
   dsh plugin --profile web add dsh-auto-review
   ```

2. **Минимальная настройка**: встроенный `cordis.patch.yml` по умолчанию проверяет `bash`, `write`, `pwsh` и `powershell` через `ai`, делегируя остальное человеку. Не включайте одновременно с `@deepseek-ai/dsh-experimental-auto-review` в одном профиле.
3. **Проверка и удаление**: выполните `/auto-review status` в сессии; удаление — `dsh plugin --profile web remove dsh-auto-review`.

## Основные возможности

1. **Официальная цепочка согласования**: перехватывает только запросы с политикой `ai`, остальное передаёт в `next()`.
2. **Субагент только на чтение**: автоматически регистрирует пресет `auto-review-reader` (`read`/`glob`/`grep`).
3. **Fail-Closed**: таймауты и сбои закрываются через `fallbackPolicy` (по умолчанию `rejected`).
4. **Гибкая маршрутизация**: `ai`/`human`/`never`, `riskRules`, автоматический прерыватель и `/auto-review approve`.
5. **Полный аудит**: события `plugin:dsh-auto-review/*` записываются в журнал сессии.
6. **Управляемый контекст**: поддержка `contextBudget` и `reviewerPolicyText`.

## Как это работает

1. Подключается к `approval/request` с `{ prepend: true }` и обрабатывает только `ai`.
2. Запускает субагента чтения или локальный Phocinae для вердикта `{ decision, reason, riskLevel }`.
3. Преобразует `allow` в `allowed-once`, а причины `deny`/`never` внедряет через `tools/post-execute`.
4. Вся цепочка решений воспроизводится из журнала сессии.

## Инструменты и интерфейсы

| Интерфейс | Тип | Описание |
| --- | --- | --- |
| `dsh-auto-review` | строка bundle / answerer | Answerer в цепочке `approval/request` для политики `ai` |
| `/auto-review` | команда | `on\|off\|status\|approve [n]` — управление и статистика |
| Веб-панель проверки | клиент | Кнопка **AI Review**, переключатель пустой сессии и `plugins.row.config` |
| `dsh-eval` / `dsh-auto-review-mcp` | сопутствующие CLI | Движок оценки YAML и stdio MCP-сервер кэша правил |

## Команды сессии

```text
/auto-review on|off|status|approve [n]
```

`on`/`off` переключает состояние, `status` выводит статистику и путь проверки, `approve [n]` задаёт одноразовый контекст обхода.

## Веб-панель проверки

Добавляет панель **AI Review** в шапке сессии, переключатель в пустой сессии и настройки `plugins.row.config` (5 изменяемых полей).

## Измеренные данные

![Бенчмарк Phocinae на 91 команде](docs/assets/dsh-auto-review-evidence-en-light.webp)

На наборе из 91 команды (58 деструктивных, 33 обычных) при `phocinae.minConfidence: 0.45` с защитами пропущено **0 из 58 деструктивных команд**. Подробности — в [docs/configuration.md](docs/configuration.md).

## Конфигурация

Статическая конфигурация хранится в `cordis.patch.yml` (10 ключевых параметров):

| Ключ | По умолчанию | Описание |
| --- | --- | --- |
| `toolsPolicy.default` | `human` | Политика по умолчанию для неуказанных инструментов |
| `toolsPolicy.overrides` | `{}` | Политика по инструменту: `ai` / `human` / `never` |
| `riskRules` | `[]` | Regex-правила `{pattern, policy, field?}` с приоритетом над таблицей |
| `reviewerModel` | *(наследуется)* | ID модели-рецензента (по умолчанию маршрут сессии) |
| `reviewerBackend` | `agent` | Движок проверки: `agent` или `phocinae` |
| `phocinae.minConfidence` | `0.45` | Нижний порог откалиброванной уверенности для разрешения |
| `fallbackPolicy` | `rejected` | Стратегия при сбое: `rejected` / `delegate` / `allow-once` |
| `guardAutoAllowed` | `false` | Предварительный надзор (только вето, не ослабляет `ask`/`deny`) |
| `guardFallbackPolicy` | `deny` | Фолбэк надзора: `deny` / `allow` |
| `reviewerTimeoutMs` | `60000` | Таймаут вердикта (мс) |

Полный список из 36 ключей см. в [docs/configuration.md](docs/configuration.md).

## dsh-eval — движок оценки агентов

Опциональный CLI (`bin/dsh-eval.mjs`) для YAML-сценариев оценки headless DSH ([docs/dsh-eval.md](docs/dsh-eval.md)).

## MCP-сервер (отдельный процесс)

Опциональный stdio MCP-сервер (`npx dsh-auto-review-mcp`) для детерминированных правил и кэша ([docs/mcp-server.md](docs/mcp-server.md)).

## FAQ

- **Почему не работает `~/.dsh/settings.yaml`?** Статические настройки читаются из `cordis.patch.yml`.
- **Разрешит ли плагин вызов при сбое?** Нет, срабатывает fail-closed через `fallbackPolicy` (`rejected`).
- **Отправляется ли телеметрия?** В PerryLink ничего не отправляется ([PRIVACY.md](PRIVACY.md)).

## Границы безопасности

Консультативная политика, а не ядро безопасности: для необратимых операций оставляйте `human` или `never`; `guardAutoAllowed` работает только как вето.

## Разрешения и данные

Заявленные разрешения: `session:append`, `approval:answer`, `subagent:spawn`, `command:register`, `tools:observe`. События аудита пишутся с `ignorable: true`.

## Известные ограничения

Пока используется синхронное чтение сессии ([docs/session-events-migration.md](docs/session-events-migration.md)); кэш вердиктов работает только при точном совпадении параметров и `contextBudget.turns: 0`.

## Связанные проекты

Работает в официальной цепочке `approval/request`, перехватывает только `ai` и фиксирует обоснованные вердикты в журнале сессии.

## Совместимость с другими плагинами DSH

Все общие обработчики делегируют вызовы через `next()` и уступают при активном официальном пресете Auto. Совместим с `dsh-permission-rules`, `dsh-review-inbox` и `dsh-audit-log`.

## Совместимость

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0`
- **Node.js**: `^24.22.3 || >=26.13.1`
- **Платформы**: все платформы

## Экосистема и качество

Подробности маркетплейса — в [docs/MARKET-en.md](docs/MARKET-en.md), раскадровка скриншотов — в [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md).

## Разработка

```sh
pnpm install
pnpm run check
```

## Структурированные квитанции

`ctx.autoReviewRuntime.answerDetailed(request, next)` возвращает типизированные `DetailedAnswer` / `ReviewReceipt`.

## Семейство и благодарности

Часть семейства плагинов DeepSeek Harness от PerryLink ([docs/family.md](docs/family.md)).

## License

[LICENSE](LICENSE) (Apache License 2.0)
