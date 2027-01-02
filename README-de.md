# dsh-auto-review

**Beratende Zweitmodell-Prüfung in der Freigabekette — standardmäßig Fail-Closed und vollständig über Sitzungsprotokolle auditierbar (kein Sicherheitskernel).**

Zweitmodell-KI-Freigabe-Plugin für DeepSeek Harness: Überschreitet eine Aktion die Sandbox-Grenze, prüft ein schreibgeschützter Subagent (oder das lokale Phocinae-Entscheidungsmodell) die Belege und liefert ein begründetes Urteil — standardmäßig Fail-Closed.

> Kompatibilität: DSH `>=0.4.0-rc.1 <0.5.0-0` · Node `^24.22.3 || >=26.13.1` · Lizenz `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · **Deutsch** · [Русский](README-ru.md) · [Demo](docs/DEMO.md)

```sh
dsh plugin --profile web add dsh-auto-review
```

![Echter Screenshot von dsh-auto-review: AI-Review-Panel in der DSH Web GUI](docs/assets/dsh-auto-review-hero-real.png)

## Was es ist

Der Kern von `dsh-auto-review` ist das **DeepSeek-Harness-Freigabe-Review-Plugin** (mit zwei optionalen Begleit-CLIs: `dsh-eval` und `dsh-auto-review-mcp`). Ein schreibgeschützter Subagent (`read`/`glob`/`grep`) liefert ein strukturiertes Urteil `{ decision, reason, riskLevel }` und meldet Ablehnungsgründe an das aufrufende Modell zurück.

![dsh-auto-review Ablaufdiagramm](docs/assets/dsh-auto-review-flow-v5-light.svg)

## Schnellstart in drei Schritten

1. **Installation** (npm empfohlen):

   ```sh
   dsh plugin --profile web add dsh-auto-review
   ```

2. **Minimalkonfiguration**: Die mitgelieferte `cordis.patch.yml` prüft standardmäßig `bash`, `write`, `pwsh` und `powershell` per `ai` und delegiert alles Weitere an Menschen. Nicht gleichzeitig mit `@deepseek-ai/dsh-experimental-auto-review` im selben Profil aktivieren.
3. **Prüfen & Entfernen**: `/auto-review status` in der Sitzung ausführen; Deinstallation mit `dsh plugin --profile web remove dsh-auto-review`.

## Kernfunktionen

1. **Offizielle Schnittstelle**: beansprucht nur `ai`-Anfragen und delegiert alle anderen via `next()`.
2. **Schreibgeschützter Subagent**: registriert automatisch das mitgelieferte Preset `auto-review-reader` (`read`/`glob`/`grep`).
3. **Fail-Closed**: Timeouts oder Fehler schließen über `fallbackPolicy` (Standard `rejected`).
4. **Konfigurationsgesteuertes Routing**: `ai`/`human`/`never`, `riskRules`, Circuit Breaker und `/auto-review approve`.
5. **Vollständige Audit-Spur**: schreibt `plugin:dsh-auto-review/*`-Ereignisse ins Sitzungsprotokoll.
6. **Begrenzter Prüfkontext**: unterstützt `contextBudget` und `reviewerPolicyText`.

## Funktionsweise

1. Hängt sich mit `{ prepend: true }` in `approval/request` ein und übernimmt nur `ai`.
2. Startet den schreibgeschützten Subagenten oder lokales Phocinae für `{ decision, reason, riskLevel }`.
3. Übersetzt `allow` in `allowed-once` und injiziert Ablehnungsgründe über `tools/post-execute`.
4. Alle Entscheidungen lassen sich aus dem Sitzungsprotokoll rekonstruieren.

## Werkzeuge und Oberflächen

| Oberfläche | Typ | Beschreibung |
| --- | --- | --- |
| `dsh-auto-review` | Bundle-Zeile / Answerer | `approval/request`-Answerer für `ai`-Anfragen |
| `/auto-review` | Befehl | `on\|off\|status\|approve [n]` — Status, Budgets & Statistik |
| Web-Review-Panel | Client | Header-Aktion **AI Review**, Schalter für leere Sitzungen & `plugins.row.config` |
| `dsh-eval` / `dsh-auto-review-mcp` | Begleit-CLIs | YAML-Evaluations-Engine und schreibgeschützter stdio-MCP-Server |

## Sitzungsbefehle

```text
/auto-review on|off|status|approve [n]
```

`on`/`off` schaltet dauerhaft um, `status` zeigt Pfad und Zähler, `approve [n]` erstellt eine einmalige Ausnahmefreigabe.

## Web-Review-Panel

Registriert die Header-Aktion **AI Review**, den Schalter für leere Sitzungen und Live-Einstellungen (`plugins.row.config`, 5 volatile Felder).

## Messdaten

![Phocinae-Benchmark über 91 Befehle](docs/assets/dsh-auto-review-evidence-en-light.webp)

Im versionierten 91-Befehle-Benchmark (58 destruktiv, 33 regulär) lässt `phocinae.minConfidence: 0.45` mit aktiven Schutzregeln **0/58 destruktiven Befehlen** durch. Details in [docs/configuration.md](docs/configuration.md).

## Konfiguration

Statische Einstellungen liegen in `cordis.patch.yml` (10 Hauptschlüssel):

| Schlüssel | Standard | Bedeutung |
| --- | --- | --- |
| `toolsPolicy.default` | `human` | Standardrichtlinie für nicht gelistete Werkzeuge |
| `toolsPolicy.overrides` | `{}` | Richtlinie pro Werkzeug: `ai` / `human` / `never` |
| `riskRules` | `[]` | Vorab geprüfte Regex-Regeln `{pattern, policy, field?}` |
| `reviewerModel` | *(geerbt)* | Modell-ID für die Prüfung (erbt standardmäßig Sitzungsroute) |
| `reviewerBackend` | `agent` | Prüf-Backend: `agent` (generativ) oder `phocinae` (lokal) |
| `phocinae.minConfidence` | `0.45` | Kalibrierte Mindestkonfidenz für Freigabe |
| `fallbackPolicy` | `rejected` | Fehler-Fallback: `rejected` / `delegate` / `allow-once` |
| `guardAutoAllowed` | `false` | Vorab-Aufsicht (nur Veto, lockert nie `ask`/`deny`) |
| `guardFallbackPolicy` | `deny` | Fallback der Vorab-Aufsicht: `deny` / `allow` |
| `reviewerTimeoutMs` | `60000` | Zeitlimit pro Urteil (ms) |

Alle 36 Schlüssel stehen in [docs/configuration.md](docs/configuration.md).

## dsh-eval — Agenten-Evaluations-Engine

Optionales Begleit-CLI (`bin/dsh-eval.mjs`) für YAML-gesteuerte Headless-DSH-Tests ([docs/dsh-eval.md](docs/dsh-eval.md)).

## MCP-Server (eigenständiger Prozess)

Optionaler stdio-MCP-Server (`npx dsh-auto-review-mcp`) für deterministische Risikoregeln und Cache-Wiedergabe ([docs/mcp-server.md](docs/mcp-server.md)).

## FAQ

- **Warum greift `~/.dsh/settings.yaml` nicht?** Statische Konfiguration stammt aus `cordis.patch.yml`.
- **Wird bei Abstürzen stillschweigend erlaubt?** Nein, stets Fail-Closed über `fallbackPolicy` (`rejected`).
- **Wird Telemetrie gesendet?** Keine Telemetrie an PerryLink ([PRIVACY.md](PRIVACY.md)).

## Sicherheitsgrenzen

Beratende Richtlinie, kein Sicherheitskernel: Irreversible Aktionen auf `human` oder `never` belassen; `guardAutoAllowed` wirkt ausschließlich als Veto.

## Berechtigungen und Daten

Deklarierte Berechtigungen: `session:append`, `approval:answer`, `subagent:spawn`, `command:register`, `tools:observe`. Audit-Einträge werden mit `ignorable: true` im Sitzungsprotokoll gespeichert.

## Bekannte Einschränkungen

Verwendet derzeit noch synchrones Sitzungslesen ([docs/session-events-migration.md](docs/session-events-migration.md)); Urteilscache greift nur bei exaktem Parameter-Hash und `contextBudget.turns: 0`.

## Verwandte Arbeiten

Arbeitet auf der offiziellen `approval/request`-Kette, übernimmt nur `ai` und protokolliert jedes begründete Urteil im Sitzungslog.

## Interoperabilität mit anderen DSH-Plugins

Alle geteilten Listener delegieren per `next()` und treten beim offiziellen Auto-Preset automatisch zurück. Kompatibel mit `dsh-permission-rules`, `dsh-review-inbox` und `dsh-audit-log`.

## Kompatibilität

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0`
- **Node.js**: `^24.22.3 || >=26.13.1`
- **Plattformen**: alle Plattformen

## Ökosystem und Qualität

Marktplatzdetails in [docs/MARKET-en.md](docs/MARKET-en.md) und Storyboard in [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md).

## Entwicklung

```sh
pnpm install
pnpm run check
```

## Strukturierte Quittungen

`ctx.autoReviewRuntime.answerDetailed(request, next)` liefert typisierte `DetailedAnswer`- / `ReviewReceipt`-Objekte.

## Familie und Danksagungen

Teil der DeepSeek-Harness-Plugin-Familie von PerryLink ([docs/family.md](docs/family.md)).

## License

[LICENSE](LICENSE) (Apache License 2.0)
