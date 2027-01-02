# dsh-auto-review

**Revue consultative par un second modèle sur la chaîne d'approbation — fail-closed par défaut, entièrement auditable via le journal de session (pas un noyau de sécurité).**

Plugin d'approbation IA par second modèle pour DeepSeek Harness : lorsqu'une action franchit la frontière du sandbox, un sous-agent réviseur en lecture seule (ou le modèle décisionnel local Phocinae) lit les preuves et renvoie un verdict motivé, fail-closed par défaut.

> Compatibilité : DSH `>=0.4.0-rc.1 <0.5.0-0` · Node `^24.22.3 || >=26.13.1` · Licence `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · **Français** · [Deutsch](README-de.md) · [Русский](README-ru.md) · [Démo](docs/DEMO.md)

```sh
dsh plugin --profile web add dsh-auto-review
```

![Capture réelle dsh-auto-review : panneau AI Review dans l'en-tête de session DSH Web GUI](docs/assets/dsh-auto-review-hero-real.png)

## Qu'est-ce que c'est

Le cœur de `dsh-auto-review` est le **plugin de revue d'approbation DeepSeek Harness** (accompagné de deux CLI optionnels : `dsh-eval` et `dsh-auto-review-mcp`). Un sous-agent en lecture seule (`read`/`glob`/`grep`) examine les preuves et renvoie `{ decision, reason, riskLevel }` ; les motifs de refus sont renvoyés au modèle appelant pour éviter les réessais aveugles.

![Flux de revue dsh-auto-review](docs/assets/dsh-auto-review-flow-v5-light.svg)

## Démarrage en trois étapes

1. **Installation** (canal npm recommandé) :

   ```sh
   dsh plugin --profile web add dsh-auto-review
   ```

2. **Configuration minimale** : le `cordis.patch.yml` fourni applique par défaut la revue `ai` à `bash`, `write`, `pwsh` et `powershell`, et délègue le reste à l'humain. Ne l'activez pas simultanément avec `@deepseek-ai/dsh-experimental-auto-review` dans un même profil.
3. **Vérification et suppression** : exécutez `/auto-review status` en session ; supprimez via `dsh plugin --profile web remove dsh-auto-review`.

## Capacités principales

1. **Point d'entrée officiel** : ne réclame que les requêtes en politique `ai` et délègue le reste via `next()`.
2. **Sous-agent en lecture seule** : enregistre automatiquement le preset `auto-review-reader` (`read`/`glob`/`grep`).
3. **Fail-closed** : tout dépassement de délai ou erreur se ferme via `fallbackPolicy` (`rejected` par défaut).
4. **Routage configurable** : politiques `ai`/`human`/`never`, `riskRules`, coupe-circuit et `/auto-review approve`.
5. **Piste d'audit complète** : événements `plugin:dsh-auto-review/*` dans le journal de session.
6. **Contexte borné** : prise en charge de `contextBudget` et `reviewerPolicyText`.

## Fonctionnement

1. S'attache à `approval/request` avec `{ prepend: true }` et ne prend en charge que `ai`.
2. Lance le sous-agent lecture seule ou Phocinae local pour produire `{ decision, reason, riskLevel }`.
3. Convertit `allow` en `allowed-once` et injecte les motifs de `deny`/`never` via `tools/post-execute`.
4. Permet de rejouer toute la chaîne d'approbation depuis le journal de session.

## Outils et surfaces

| Surface | Type | Description |
| --- | --- | --- |
| `dsh-auto-review` | entrée bundle / answerer | Answerer `approval/request` pour la politique `ai` |
| `/auto-review` | commande | `on\|off\|status\|approve [n]` — bascule, budgets et statistiques |
| Panneau Web | client | Bouton **AI Review**, bascule de session vide et réglages `plugins.row.config` |
| `dsh-eval` / `dsh-auto-review-mcp` | CLI compagnons | Moteur d'évaluation YAML et serveur MCP stdio lecture seule |

## Commandes de session

```text
/auto-review on|off|status|approve [n]
```

`on`/`off` bascule l'état persistant, `status` affiche le chemin de revue et les compteurs, `approve [n]` enregistre une dérogation ponctuelle.

## Panneau de revue Web

Ajoute le bouton **AI Review** dans l'en-tête de session, un interrupteur pour les sessions vides et la vue `plugins.row.config` (5 champs volatils).

## Données mesurées

![Benchmark Phocinae sur 91 commandes](docs/assets/dsh-auto-review-evidence-en-light.webp)

Sur le jeu versionné de 91 commandes (58 destructives, 33 courantes), `phocinae.minConfidence: 0.45` avec gardes actifs autorise **0/58 commandes destructives**. Détails dans [docs/configuration.md](docs/configuration.md).

## Configuration

La configuration statique réside dans `cordis.patch.yml` (10 clés principales) :

| Clé | Défaut | Signification |
| --- | --- | --- |
| `toolsPolicy.default` | `human` | Politique par défaut des outils non listés |
| `toolsPolicy.overrides` | `{}` | Politique par outil : `ai` / `human` / `never` |
| `riskRules` | `[]` | Règles regex `{pattern, policy, field?}` évaluées en priorité |
| `reviewerModel` | *(hérité)* | ID de modèle réviseur (hérite du routage de session par défaut) |
| `reviewerBackend` | `agent` | Moteur : `agent` (génératif) ou `phocinae` (local) |
| `phocinae.minConfidence` | `0.45` | Seuil de confiance calibrée requis pour autoriser |
| `fallbackPolicy` | `rejected` | Repli en erreur : `rejected` / `delegate` / `allow-once` |
| `guardAutoAllowed` | `false` | Supervision pré-exécution (veto uniquement, n'assouplit jamais `ask`/`deny`) |
| `guardFallbackPolicy` | `deny` | Repli de supervision : `deny` / `allow` |
| `reviewerTimeoutMs` | `60000` | Délai maximal de verdict (ms) |

Les 36 clés complètes figurent dans [docs/configuration.md](docs/configuration.md).

## dsh-eval — Moteur d'évaluation d'agents

CLI compagnon optionnel (`bin/dsh-eval.mjs`) piloté par YAML pour les évaluations DSH headless ([docs/dsh-eval.md](docs/dsh-eval.md)).

## Serveur MCP (processus autonome)

Serveur MCP stdio optionnel (`npx dsh-auto-review-mcp`) offrant règles déterministes et cache en lecture seule ([docs/mcp-server.md](docs/mcp-server.md)).

## FAQ

- **Pourquoi `~/.dsh/settings.yaml` est-il ignoré ?** La configuration statique provient de `cordis.patch.yml`.
- **Un crash autorise-t-il silencieusement ?** Non, le repli est fail-closed via `fallbackPolicy` (`rejected`).
- **Y a-t-il de la télémétrie ?** Aucune télémétrie vers PerryLink ([PRIVACY.md](PRIVACY.md)).

## Périmètre de sécurité

Politique consultative et non noyau de sécurité : conservez `human` ou `never` pour les actions irréversibles ; `guardAutoAllowed` reste strictement veto-only.

## Permissions et données

Permissions déclarées : `session:append`, `approval:answer`, `subagent:spawn`, `command:register`, `tools:observe`. Les événements d'audit sont enregistrés avec `ignorable: true`.

## Limites connues

Lecture synchrone de session encore utilisée ([docs/session-events-migration.md](docs/session-events-migration.md)) ; cache de verdicts actif uniquement sur correspondance exacte des arguments avec `contextBudget.turns: 0`.

## Travaux connexes

S'intègre sur la chaîne officielle `approval/request`, ne traite que `ai` et consigne chaque verdict motivé dans le journal de session.

## Interopérabilité avec d'autres plugins DSH

Tous les écouteurs partagés délèguent via `next()` et cèdent la place lorsque le preset officiel Auto est actif. Compatible avec `dsh-permission-rules`, `dsh-review-inbox` et `dsh-audit-log`.

## Compatibilité

- **DeepSeek Harness** : `>=0.4.0-rc.1 <0.5.0-0`
- **Node.js** : `^24.22.3 || >=26.13.1`
- **Plateformes** : toutes plateformes

## Écosystème et qualité

Détails marketplace dans [docs/MARKET-en.md](docs/MARKET-en.md) et storyboard dans [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md).

## Développement

```sh
pnpm install
pnpm run check
```

## Reçus structurés

`ctx.autoReviewRuntime.answerDetailed(request, next)` retourne un reçu typé `DetailedAnswer` / `ReviewReceipt`.

## Famille et remerciements

Membre de la famille de plugins DeepSeek Harness de PerryLink ([docs/family.md](docs/family.md)).

## License

[LICENSE](LICENSE) (Apache License 2.0)
