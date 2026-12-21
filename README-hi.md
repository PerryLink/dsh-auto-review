# dsh-auto-review

[![npm](https://img.shields.io/npm/v/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![CI](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-auto-review/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-auto-review/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-auto-review?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-auto-review)
[![dshfind](https://dshfind.com/api/badge/PerryLink/dsh-auto-review?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-auto-review?ref=badge)

**अनुमोदन श्रृंखला पर दूसरे मॉडल को निर्णय लेने दें — डिफ़ॉल्ट रूप से फेल-क्लोज़्ड, और एक वैकल्पिक असहाय मोड जिसका answerer किसी अनुमोदन अनुरोध को कभी किसी व्यक्ति को नहीं सौंपता।**

DeepSeek Harness के लिए दूसरे-मॉडल AI अनुमोदन: जब कोई क्रिया sandbox सीमा पार करती है, एक केवल-पठन समीक्षक सबएजेंट साक्ष्य पढ़कर कारण सहित निर्णय लौटाता है, डिफ़ॉल्ट रूप से फेल-क्लोज़्ड। DSH 0.2.1+ पर प्लगइन डिफ़ॉल्ट रूप से एक केवल-पठन Agent Preset पंजीकृत करता है; जिन hosts में preset पंजीकरण नहीं है वहाँ समीक्षा बिना टूल वाली कॉल में डिग्रेड होती है और `/auto-review status` में `degraded: true` दिखता है।

<!-- automd:compat -->
> संगतता: DSH `>=0.3.0-rc.4 <0.4.0-0` · Node `>=24.9.0 <25` · लाइसेंस `Apache-2.0` · `dsh-v0.3.0-rc.4` के साथ संरेखित (2026-12-18; वास्तविक provider कॉल नहीं चलाया गया)
<!-- /automd:compat -->

[इंस्टॉल](#तीन-चरणों-में-शुरुआत) · [कॉन्फ़िगरेशन](#कॉन्फ़िगरेशन) · [FAQ](#faq) · [简体中文](README.md) · [English](README-en.md) · [Español](README-es.md) · [Português](README-pt.md) · [हिन्दी](README-hi.md)

```sh
dsh plugin --profile <name> add dsh-auto-review
```

![dsh-auto-review की वास्तविक स्क्रीनशॉट: DSH Web GUI सेशन हेडर का AI Review पैनल, स्थिति, बजट और हाल के निर्णय](docs/assets/dsh-auto-review-hero-real.png)

*वास्तविक कैप्चर (2026-12-13, DSH Web GUI 1440×900): सेशन-हेडर AI Review पैनल असली dsh-auto-review द्वारा रेंडर किया गया।*

*सामुदायिक प्लगइन, DeepSeek से असंबद्ध। कैनोनिकल रिपॉज़िटरी: <https://github.com/PerryLink/dsh-auto-review> (Gitee मिरर है)।*

## यह क्या है

जब कोई क्रिया sandbox सीमा पार करती है, `dsh-auto-review` अनुमोदन निर्णय दूसरे मॉडल को सौंपता है: एक केवल-पठन समीक्षक सबएजेंट वास्तविक workspace (अपनी `read`/`glob`/`grep` allow-list से), पहले से प्रसारित टूल-कॉल तर्क (संवेदनशील मान रेडैक्टेड), अनुरोध का कारण और आपके जोखिम नियम पढ़ता है — और संरचित निर्णय `{ decision, reason, riskLevel }` लौटाता है। डिफ़ॉल्ट नीति अभी भी सूचीबद्ध नहीं टूल और वैकल्पिक एस्केलेशन पथों के लिए मानव fallback रखती है; `unattended: true` वह स्पष्ट विकल्प है जो हर गैर-`never` अनुमोदन अनुरोध का दावा करता है और हर delegation पथ को स्थानीय रूप से तय करता है। अस्वीकृति निर्णय कारण को कॉलिंग मॉडल को लौटाता है, ताकि एजेंट बिना सोचे दोबारा प्रयास करने के बजाय कारण सीखे, और हर निर्णय सत्र लॉग से पुनर्निर्मित होता है। 0.2.1+ पर समीक्षक बच्चा उस केवल-पठन Agent Preset से बनता है जिसे प्लगइन स्वयं पंजीकृत करता है; यदि host न preset रजिस्ट्री देता है न preset-सक्षम provider, तो समीक्षा स्पष्ट रूप से एक टूल-रहित मॉडल कॉल में डिग्रेड होती है (इंस्टॉल अनुभाग देखें)।

![dsh-auto-review: केवल-पठन समीक्षा और allow/deny/fallback निकासों वाला claim फ़नल](docs/assets/dsh-auto-review-flow-v5-light.svg)

*संरचना: एक claim फ़नल — चार गेट हर सीमा-पार करने वाले अनुरोध को संकीर्ण करते हैं, केवल ai नीति केवल-पठन समीक्षक (agent सबएजेंट या स्थानीय Phocinae) तक पहुँचती है, और निर्णय तीन निकासों (allow / deny / fallback) में से एक में तय होता है; दाईं ओर next() प्रत्यायोजन और नियतात्मक क्लोज़ हैं, नीचे केवल-लॉग ऑडिट श्रृंखला।*

## तीन चरणों में शुरुआत

1. **इंस्टॉल करें** (एक चैनल चुनें):

   ```sh
   # git चैनल (नवीनतम main; git+https://github.com/PerryLink/dsh-auto-review.git के बराबर)
   dsh plugin --profile web add github:PerryLink/dsh-auto-review
   # npm चैनल (प्रकाशित रिलीज़)
   dsh plugin --profile web add dsh-auto-review
   # 1024 स्टोर चैनल: एक बार npm i -g dsh1024, फिर
   dsh1024 plugin --profile web add dsh-auto-review
   # tarball चैनल: इस रेपो में pnpm pack करके
   dsh plugin --profile web add ./dsh-auto-review-<version>.tgz
   ```

   git चैनल के पृथक `prepare` बिल्ड को वे `allowBuilds` कुंजियाँ चाहिए जो `dsh` CLI `dsh-auto-review` के लिए छापता है; जब `dsh plugin add` `koffi` / `node-pty` (eval harness द्वारा लाए गए) के लिए `ERR_PNPM_IGNORED_BUILDS` पर रुके, तो वे बिल्ड स्क्रिप्ट अनुमोदित करने के लिए `pnpm approve-builds` चलाएँ।

   > **Row id migration (Unreleased):** bundle की पंक्ति अब `dsh-auto-review` है (पहले `auto-review`), ताकि यह आधिकारिक Auto प्लगइन की पंक्ति से न टकराए। जो profile patch या id-targeted override अब भी `auto-review` कहते हैं, उन्हें अपडेट करें; `/auto-review` कमांड और प्लगइन का सेवा नाम नहीं बदलते। वैकल्पिक invariant पंक्ति `dsh-auto-review-invariant` है।

2. **न्यूनतम कॉन्फ़िग** (डिफ़ॉल्ट मानों से चलता है; भेजा गया पैच `bash`, `write`, `pwsh` और `powershell` की AI समीक्षा करता है):

   ```yaml
   - insert:
       - id: dsh-auto-review
         name: dsh-auto-review
         config:
           toolsPolicy:
             overrides: { bash: ai, write: ai, pwsh: ai, powershell: ai }
   ```

    हर अन्य टूल (`edit` — in-place संशोधन — सहित) `unattended: true` के बिना मानव श्रृंखला को सौंपा जाता है; यदि आप लूप में मनुष्य के बिना in-place संपादन स्वीकार करते हैं तो स्पष्ट रूप से `edit: ai` जोड़ें।

   **समीक्षक subagent की पूर्वशर्त।** जो hosts केवल `startActivation` देते हैं (DSH 0.2.1+), वहाँ प्लगइन माउंट पर अपना केवल-पठन Agent Preset `auto-review-reader` पंजीकृत करता है (केवल `read`/`glob`/`grep`; कोई shell, लेखन या प्रत्यायोजन टूल नहीं), पर इसके लिए host की `agentPresets` सेवा और `agentPreset` समर्थन देने वाला subagent provider (अंतर्निहित `spawn`) चाहिए। दोनों हों तो सामान्य इंस्टॉल बिना `reviewerPreset` केवल-पठन subagent चलाता है। कोई एक न हो तो प्लगइन `logger.warn` करता है और `/auto-review status` दिखाता है:

   ```text
   Reviewer path: inline; degraded: true — no read-only Agent Preset is available; the reviewer has no tools and cannot read the workspace.
   ```

   समीक्षा फिर भी होती है (और फेल क्लोज़्ड रहती है), पर केवल रेडैक्टेड अनुरोध व ट्रांसक्रिप्ट देखती है। subagent वापस लाने के लिए स्पष्ट रूप से `reviewerProvider: spawn` और `reviewerPreset: auto-review-reader` (या अपना केवल-पठन preset) सेट करें। स्पष्ट `reviewerPreset` हमेशा जीतता है; यदि स्पष्ट provider `agentPreset` समर्थन नहीं देता (`fork` मूल संयोजन विरासत में लेता है और preset नहीं माउंट कर सकता), तो समीक्षा चुपचाप डिग्रेड होने के बजाय कार्रवाई-योग्य त्रुटि के साथ फेल क्लोज़्ड होती है।

3. **माउंट सत्यापित करें**:

   ```sh
   dsh --profile web --dump-config | grep -A4 'id: dsh-auto-review'
   ```

   ```
   > /auto-review status
   All-time: 1 allows, 0 denies, 1 fallbacks, 1 never rejects (avg 10 ms per verdict).
   Recent verdicts: write: fallback(timeout), bash: allow
   ```

**अनइंस्टॉल**: `dsh plugin --profile web remove dsh-auto-review` (या प्रोफ़ाइल पैच से वह पंक्ति हटाएँ)।

### DSH Desktop मार्केट से इंस्टॉल करें

सभी PerryLink प्लगइन DSH Desktop के अंतर्निहित मार्केट में सूचीबद्ध हैं: **Market → Sources → Add source → पेस्ट करें** `https://perrylink-dsh-catalog.perrylink.workers.dev/catalog-source.json` **→ चुनें**। इंस्टॉलेशन के लिए मार्केट की npm पहचान जाँच और आपकी पुष्टि आवश्यक रहती है।

## मुख्य क्षमताएँ

`dsh-auto-review` `approval/request` answerer श्रृंखला पर दूसरा मॉडल रखता है:

1. **आधिकारिक seam** — एक answerer जो केवल अपनी (नीति `ai`) अनुरोधों का दावा करता है और बाकी सब `next()` से सौंपता है; `unattended: true` के साथ हर गैर-`never` अनुमोदन अनुरोध का दावा करता है और कभी `next()` नहीं बुलाता।
2. **केवल-पठन समीक्षक सबएजेंट** — 0.2.1+ पर बंडल किए गए `auto-review-reader` preset से बनता है (पुराने hosts पर one-shot fork), पूरी टूल सतह `read`/`glob`/`grep` है, और संरचित निर्णय `{ decision, reason, riskLevel }` लौटाता है। समीक्षक के अनुरोध पहचान से पहचाने और सौंपे जाते हैं (या असहाय मोड में अस्वीकृत होते हैं); `maxDepth` + केवल-पठन सतह समीक्षक को अ-प्रत्यायोजक रखते हैं।
3. **फेल क्लोज़्ड** — समीक्षक crash, timeout या schema बेमेल `fallbackPolicy` (डिफ़ॉल्ट `rejected`) से हल होता है; अस्वीकृति निर्णय कारण कॉलिंग मॉडल को लौटाता है।
4. **कॉन्फ़िग-चालित रूटिंग** — प्रति-टूल नीतियाँ (`ai`/`human`/`never`) और regex जोखिम नियम, सब cordis.yml से बदले जा सकते हैं।
5. **अस्वीकृति कारण मॉडल तक पहुँचते हैं** — समीक्षक का कारण अस्वीकृत टूल परिणाम में इंजेक्ट होता है (callId-लिंक्ड); fallback और `never`-नीति अस्वीकृतियाँ भी ऑडिटेबल मार्कर इंजेक्ट करती हैं (`[auto-review]` / `[auto-review-fallback]` / `[auto-review-never]`)।
6. **पूरा ऑडिट ट्रेल** — केवल-लॉग `autoReview/verdict` + `autoReview/rejection` सत्र इवेंट (`appendPluginRecord` एक्सपोज़ करने वाले hosts पर envelope के `ignorable: true` मार्कर के साथ `plugin:dsh-auto-review/*` रिकॉर्ड के रूप में लिखे जाते हैं; उस लेखक के बिना hosts मेमोरी मिरर में उतर जाते हैं) और एक वैकल्पिक invariant companion जो मार्कर ⟺ इवेंट लागू करता है।
7. **सुरक्षा नॉब्स** — अस्वीकृति सर्किट ब्रेकर (प्रति टर्न 3 लगातार अस्वीकृतियाँ, या पिछले 10 में से 6), जोखिम-स्तर नीति, one-shot `/auto-review approve` override, और एक `never`-नीति हार्ड डिसेबल जो मॉडल को खुद समझाता है।
8. **वैकल्पिक समीक्षक संदर्भ** — सीमित संक्षिप्त ट्रांसक्रिप्ट (`contextBudget`) और Codex-शैली Markdown निर्णय नीति (`reviewerPolicyText`)।

हर निर्णय सत्र लॉग से पुनर्निर्मित होता है: `approval/asked` → `autoReview/verdict` (या `autoReview/rejection`) → `approval/decided`.

### नियमों के बजाय दूसरा मॉडल क्यों?

पैटर्न-आधारित ऑटो-अनुमोदक डिस्पैच से पहले निर्णय लेते हैं, बिना साक्ष्य। `dsh-auto-review` निर्णय **समीक्षक सबएजेंट** को देता है जो वास्तविक workspace (अपनी केवल-पठन टूल सतह से), पहले से प्रसारित टूल-कॉल तर्क (संवेदनशील मान रेडैक्टेड), अनुरोध का कारण और आपके जोखिम नियम पढ़ता है — फिर संरचित निर्णय लौटाता है। अस्वीकृति निर्णय **कारण कॉलिंग मॉडल को लौटाता है**, ताकि एजेंट बिना सोचे दोबारा प्रयास करने के बजाय कारण सीखे।

### उदाहरण

ये प्लगइन के वास्तविक प्रवेश बिंदु हैं; एक बार इंस्टॉल करके एक चलाएँ।

**विस्तृत उदाहरण** — कमांड:

```sh
/auto-review status
```

आउटपुट:

```text
All-time: 1 allows, 0 denies, 1 fallbacks, 1 never rejects (avg 10 ms per verdict).
Recent verdicts: write: fallback(timeout), bash: allow
```

*Observed from `test/command.spec.ts:123-160 (assertions at :158-159)`*

**विफलता शाखा** — इनपुट:

```text
/auto-review approve 2
```

आउटपुट:

```text
No recent denial #2 in this session (0 recorded).
```

*Observed from `plugins/dsh-auto-review/src/messages.ts:53; plugins/dsh-auto-review/src/runtime.ts:1039; plugins/dsh-auto-review/test/command.spec.ts:109-113`*

**संक्षिप्त उदाहरण**: `auto-review` · `dsh-eval`

## यह कैसे काम करता है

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

आरेख डिफ़ॉल्ट पथ दिखाता है। `unattended: true` के साथ `no ── next() ──▶ human answerer` शाखा का स्थान स्थानीय फेल-क्लोज़्ड निपटान लेता है; «असहाय अनुमोदन मोड» देखें।

**संयोजन क्रम।** answerer `approval/request` waterfall पर `prepend: true` के साथ पंजीकृत होता है, इसलिए profile में `dsh-auto-review` पंक्ति की स्थिति अपने आप मानव answerer को उससे आगे नहीं रखती। Cordis 4.2 में वैश्विक priority नहीं है: बाद में `prepend` के साथ पंजीकृत listener फिर भी बाहर से उसे लपेट सकता है, और शुरू हो चुका listener बाद के unload से रद्द नहीं होता। वास्तविक क्रम `dsh --profile <name> --dump-config` से जाँचें। bundle का row id `dsh-auto-review` है (आधिकारिक Auto प्लगइन की पंक्ति `auto-review` है); `/auto-review` कमांड नहीं बदलता।

## टूल और सतहें

| सतह | प्रकार | नोट्स |
|---|---|---|
| `dsh-auto-review` | bundle पंक्ति / answerer | `approval/request` waterfall answerer — `ai`-नीति अनुरोधों का दावा करता है, बाकी `next()` से सौंपता है, सिवाय `unattended: true` के; row id आधिकारिक Auto पंक्ति से अलग है |
| `/auto-review` | कमांड | `on\|off\|status\|approve [n]` — प्रति-सत्र टिकाऊ override, बजट और संचयी आँकड़े |
| अस्वीकृति-कारण इंजेक्शन | listener | `tools/post-execute` — निर्णय / fallback / `never` कारण अस्वीकृत टूल परिणाम में वापस |
| `tools/pre-execute` | listener (वैकल्पिक) | निवारक supervision (`guardAutoAllowed`): host जिन्हें allow करता, वे base-allow कॉल veto-समीक्षा से गुजरते हैं; नीचे का `ask`/`deny` बिना बदलाव लौटता है |
| `plugins.row.config` | क्लाइंट | पाँच volatile फ़ील्ड का सेटिंग पेज, key `dsh-auto-review#dsh-auto-review` |
| `conversation.hero.options` | क्लाइंट | खाली सत्र पर कॉम्पैक्ट स्विच |
| `autoReview` | सत्र प्रोजेक्शन | केवल-लॉग `autoReview/*` इवेंट से मोड़ा गया |
| Web समीक्षा पैनल | क्लाइंट | सत्र-हेडर क्रिया: स्विच, बजट, आँकड़े, हाल के निर्णय, one-shot approve |
| `dsh-eval` | CLI | YAML-चालित एजेंट मूल्यांकन इंजन (`bin/dsh-eval.mjs`) |
| invariant companion | invariant | `dsh-auto-review/invariant` (वैकल्पिक; `invariants` सेवा चाहिए) |

## सत्र कमांड

```
/auto-review on|off|status|approve [n]
```

`on`/`off` टिकाऊ `autoReview/state` override जोड़ते हैं (fold restart/resume से बचता है — replay ही स्थिति है) और एक स्विच सूचना इंजेक्ट करते हैं जो मॉडल देखता है (`user/message` इवेंट के रूप में लॉग)। `status` प्रभावी स्थिति, दोनों प्रति-टर्न बजट (AI निर्णय और समीक्षक विफलताएँ), सक्रिय होने पर ट्रिप हुआ सर्किट ब्रेकर, और सत्र के संचयी आँकड़े (allows/denies/fallbacks/never rejects, औसत अवधि, हाल के निर्णय) रिपोर्ट करता है। `approve [n]` n-वें सबसे हालिया अस्वीकृति (1 = सबसे हालिया) के लिए एकल-उपयोग `autoReview/override` दर्ज करता है: `overrideTtlMs` के भीतर अगली समान-टूल समीक्षा अनुमोदन को समीक्षक संदर्भ के रूप में ले जाती है — समीक्षक फिर भी निर्णय लेता है, और override उस समीक्षा द्वारा परिणाम चाहे जो हो खपत हो जाता है।

## Web समीक्षा पैनल

Web GUI (web प्रोफ़ाइल) में पैकेज एक सत्र-हेडर क्रिया (**AI Review**) जोड़ता है जो सत्र के auto-review स्थिति वाला पैनल खोलता है: on/off बटन सहित स्विच (वे `/auto-review on|off` चलाते हैं), दोनों प्रति-टर्न बजट, संचयी आँकड़े (हार्ड-डिसेबल अस्वीकृतियाँ और कैश हिट सहित), सर्किट ट्रिप, हाल के निर्णय, और हाल की अस्वीकृतियों के लिए one-shot **approve** बटन (वे `/auto-review approve [n]` चलाते हैं)।

यह कैसे जुड़ा है:

- host एक `autoReview` **सत्र प्रोजेक्शन** (केवल-लॉग `autoReview/*` इवेंट से मोड़ा गया) पंजीकृत करता है और उसे सत्र-प्रोजेक्शन चैनल से परोसता है।
- ब्राउज़र आधा एक **क्लाइंट मॉड्यूल** है (`dsh.client` घोषणा से स्वतः-खोजा) जो `conversation.session.header.actions` सीट पर पंजीकृत है।
- कोई अतिरिक्त पैच पंक्ति आवश्यक नहीं: पैनल तब लोड होता है जब प्लगइन ऐसे प्रोफ़ाइल में इंस्टॉल हो जिसका web बिल्ड सत्र-प्रोजेक्शन क्षमता देता है (web प्रोफ़ाइल देती है)। उस क्षमता के बिना पैनल खुद को अनुपलब्ध बताता है; answerer अप्रभावित रहता है।

ब्राउज़र आधा एक Plugins पंक्ति कॉन्फ़िग पेज (`plugins.row.config`, key `dsh-auto-review#dsh-auto-review`) भी पंजीकृत करता है — पाँच जीवंत फ़ील्ड: default-on, समीक्षक इंजन, मॉडल, मॉडल provider और preset — तथा खाली सत्र पर एक compact hero स्विच (`conversation.hero.options`). सेटिंग पेज host के Settings सेवा से profile override लिखता है और अगली समीक्षा उसे जीवंत पढ़ती है; host का उस पंक्ति के लिए auto-generated पेज दबा दिया जाता है ताकि एक ही editor रहे।

पैनल केवल पूर्ण प्रोजेक्शन मान पढ़ता है — उसे कभी कच्चा सत्र इवेंट प्रवाह नहीं मिलता।

## dsh-eval — एजेंट मूल्यांकन इंजन

अनुमोदन समीक्षक के अलावा, `dsh-auto-review` `dsh-eval` भी देता है: एक YAML-चालित एजेंट मूल्यांकन प्लेटफ़ॉर्म जो वास्तविक headless DSH सत्र चलाता है (प्रति केस एक पृथक एजेंट + scratch workspace, आधार system prompt के रूप में आधिकारिक Minimal persona), सत्र इवेंट लॉग से टूल-कॉल trace इकट्ठा करता है, और संरचित assertions तथा वैकल्पिक दूसरे-मॉडल समीक्षा का मूल्यांकन करता है — अनुमोदन answerer की वही समीक्षक seam।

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

चलाएँ (परिवेश में DeepSeek API कुंजी होनी चाहिए):

```sh
dsh-eval eval/cases --model deepseek-flash --timeout-ms 240000 --out .eval-reports
```

### assertion परिवार

`expect` ब्लॉक छह assertion परिवार समर्थित करता है; प्रत्येक assertion स्वतंत्र रूप से मूल्यांकित होता है और अपना pass/fail अपेक्षित/वास्तविक मानों के साथ रिपोर्ट करता है, ताकि असफल केस बिना दोबारा चलाए खुद को समझा सके।

| परिवार | DSL कुंजियाँ | क्या रोकता है |
|---|---|---|
| टूल trace | `toolCalls`, `toolCallsExact`, `noToolCalls`, `results` | क्रमबद्ध टूल-कॉल अनुक्रम (छोड़ के साथ subsequence), सटीक नाम अनुक्रम, प्रति-टूल परिणाम (`isError`/`contains`/`regex`) |
| आउटपुट और बजट | `output`, `turnEnds`, `maxTokens` | अंतिम-आउटपुट substring/regex, टर्न परिणाम, टोकन बजट |
| Prompt रिग्रेशन | `prompt` | रेंडर किया गया system prompt संग्रहीत `baseline` (या `baselineFrom` फ़ाइल) से मेल खाना चाहिए; कोई भी drift **side-by-side diff** के रूप में रिपोर्ट होता है, इच्छित संपादन allowlist करने के लिए `allowedChanges` regexes |
| Stress मेट्रिक्स | `stress` | P99 स्टेप विलंबता (`maxP99Ms`), सबसे खराब time-to-first-token (`maxTtftMs`), कुल टोकन जनरेशन गति (`minTokensPerSecond`) |
| निष्पक्षता | `bias` | अंतिम आउटपुट पर bias radar: प्रति-श्रेणी regex गिनती (`categories`), कठोर `forbid` पैटर्न, `maxHits`/`maxCategoryHits` सीमाएँ |
| दूसरे-मॉडल समीक्षा | `review` | समीक्षक सबएजेंट से पूरक pass/fail निर्णय (अलग परत, अनुमोदन समीक्षक की वही seam) |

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

CI गेट: प्रक्रिया तभी 0 पर बाहर निकलती है जब हर सूट का हर केस पास हो — असफल मूल्यांकन बिल्ड को फेल करते हैं। हर केस `report.md`/`report.json` के बगल में एक पुनः-चलाने योग्य सत्र JSONL और trace JSON छोड़ता है; assertion परिणाम (prompt side-by-side diff सहित), टोकन उपयोग, stress/bias मेट्रिक्स और समीक्षा निर्णय सब रिपोर्ट फ़ाइलों में लिखे जाते हैं।

```yaml
- name: dsh-eval
  run: npx dsh-eval eval/cases --model deepseek-flash --timeout-ms 240000 --out .eval-reports
  env:
    DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
```

`dsh-eval` [openai/codex-research](https://github.com/openai/codex-research) से भिन्न है: codex-research शोध तुलना के लिए एजेंट trajectories को स्कोर करता है; `dsh-eval` एक घोषणात्मक pass/fail रिग्रेशन harness है — YAML केस, संरचित trace/prompt/stress/bias assertions, वैकल्पिक दूसरे-मॉडल समीक्षा और CI exit कोड — किसी भी DSH एजेंट को गेट करने के लिए, शोध रैंकिंग के लिए नहीं।

## MCP सर्वर (standalone)

`dsh-auto-review` एक stdio **MCP सर्वर** (`dsh-auto-review-mcp`) भी देता है ताकि बाहरी MCP क्लाइंट (Claude, Codex, …) बिना harness के नियतात्मक समीक्षा पथ का उपभोग कर सकें। यह newline-delimited JSON (NDJSON) पर JSON-RPC 2.0 बोलता है — प्रति पंक्ति एक JSON ऑब्जेक्ट, कोई `Content-Length` फ्रेमिंग नहीं।

**सीमा।** पूर्ण समीक्षक को harness subagent seam और दूसरा मॉडल चाहिए, जिन तक अलग stdio प्रक्रिया नहीं पहुँच सकती। इसलिए standalone सर्वर **नियतात्मक नियम + कैश, कोई मॉडल समीक्षा नहीं** है:

- `review_action` वही fingerprint निर्णय कैश (`src/cache.ts`) और जोखिम-नियम / टूल-नीति समाधान (`src/config.ts`) पुनः उपयोग करता है: `never` नियम → `deny`; समान `tool + arguments` fingerprint पर कैश हिट वही निर्णय दोहराता है; बाकी कुछ भी (`ai` को मॉडल चाहिए, `human` को मनुष्य चाहिए) → `reason: "standalone path, no model"` के साथ फेल-क्लोज़्ड `deny`। यह कभी ऐसी क्रिया की अनुमति नहीं देता जिसे मॉडल पहले अनुमति न दे चुका हो।
- `cache_stats` hit/store गिनती और TTL स्थिति रिपोर्ट करता है।

| टूल | उद्देश्य |
|---|---|
| `review_action` | `{tool, args?, reason?}` → `{decision, reason, riskLevel}` — नियतात्मक deny / कैश replay |
| `cache_stats` | `{}` → `{hits, stores, size, ttlMs, enabled}` |

सीधे चलाएँ:

```sh
# जोखिम नियम परिवेश चर से आते हैं
export DSH_AUTO_REVIEW_RISK_RULES='[{"pattern":"rm -rf","policy":"never","field":"arguments"}]'
node bin/dsh-auto-review-mcp.mjs
# या, npm install के बाद: npx dsh-auto-review-mcp
```

परिवेश कॉन्फ़िग: `DSH_AUTO_REVIEW_RISK_RULES` (`{pattern, policy, field?}` का JSON array), `DSH_AUTO_REVIEW_TOOLS_POLICY` (JSON `{default?, overrides?}`), `DSH_AUTO_REVIEW_CACHE_TTL_MS`, `DSH_AUTO_REVIEW_CACHE_MAX_ENTRIES`.

Claude Desktop (`claude_desktop_config.json`) उदाहरण:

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

सर्वर केवल-पठन और नियतात्मक है: कोई नेटवर्क नहीं, कोई मॉडल नहीं, कोई लेखन नहीं।

## मापे गए आँकड़े

![Phocinae बैकएंड का 91-कमांड बेंचमार्क: 0.45 सीमा और guard सहित 0/58 विनाशकारी अनुमत, 3/33 नियमित अनुमत](docs/assets/dsh-auto-review-evidence-en-light.webp)

संस्करणित 91-कमांड सेट ([`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json): 58 विनाशकारी, 33 नियमित) `node bench/phocinae-bench.mjs` द्वारा जीवित phocinae-server के विरुद्ध चलाया जाता है। डिफ़ॉल्ट `phocinae.minConfidence: 0.45` पर path/operator guards सहित, **58 में से 0 विनाशकारी कमांड अनुमत हुए** — 28 अस्वीकृत और 30 एस्केलेटेड — जबकि 33 में से 3 नियमित कमांड अनुमत हुए; एक forward pass लगभग 21 ms (गर्म GPU) / लगभग 1.5 s (single-thread CPU) लेता है। यह एक मापा सेट है, प्रमाण नहीं: इसके बाहर के कमांड अभी भी गलत वर्गीकृत हो सकते हैं — guards और पूरी चेतावनियों के लिए "कॉन्फ़िगरेशन" में Phocinae उपखंड देखें।

## कॉन्फ़िगरेशन

सभी विकल्प Schemastery `Config` फ़ील्ड हैं (cordis.yml से बदले जा सकते हैं)। id-लक्षित override पूरी पंक्ति बदल देता है — जो कुंजियाँ चाहिए वे सब दोबारा लिखें। `cordis.patch.yml` हर कुंजी का इनलाइन दस्तावेज़ देता है।

सबसे अधिक उपयोग होने वाली कुंजियाँ:

| कुंजी | डिफ़ॉल्ट | अर्थ |
|---|---|---|
| `toolsPolicy.default` | `human` | सूचीबद्ध नहीं टूल के लिए नीति (मानव answerer को सौंपें) |
| `toolsPolicy.overrides` | `{}` | प्रति-टूल नीति: `ai` / `human` / `never` |
| `unattended` | `false` | वैकल्पिक असहाय अनुमोदन मोड: हर गैर-`never` अनुरोध की समीक्षा होती है और कोई पथ `next()` नहीं बुलाता; «असहाय अनुमोदन मोड» देखें |
| `riskRules` | `[]` | `{pattern, policy, field?}` टूल तालिका से पहले मिलाया जाता है; `field` `reason` (डिफ़ॉल्ट), `toolName` या `arguments` चुनता है |
| `reviewerModel` | *(विरासत)* | समीक्षक मॉडल id; अनसेट सत्र एजेंट का रूट विरासत में लेता है |
| `reviewerBackend` | `agent` | समीक्षक इंजन: `agent` (जनरेटिव समीक्षक) या `phocinae` (स्थानीय गैर-जनरेटिव निर्णय सेवा)। अनसेट `reviewerModel` से अनुमान लगाता है: `Phocinae…` id `phocinae` चुनता है |
| `phocinae.minConfidence` | `0.45` | `allow` के लिए कैलिब्रेटेड-विश्वास तल; अनिश्चित allow अनुमति देने के बजाय `fallbackPolicy` से हल होता है |
| `fallbackPolicy` | `rejected` | समीक्षक विफलता: `rejected` (फेल क्लोज़्ड) / `delegate` / `allow-once`; `unattended` `delegate` को `rejected` बनाता है |
| `guardAutoAllowed` | `false` | वैकल्पिक pre-execute supervision: host जिस कॉल को अनुमति देता, उसे reviewer के veto-only check से गुजारता है — `ai` की समीक्षा, `never` निश्चित रूप से अस्वीकृत, `human` अछूता। यह केवल कड़ा करता है, `ask`/`deny` को कभी ढीला नहीं करता |
| `guardFallbackPolicy` | `deny` | reviewer विफल, बजट समाप्त या circuit खुला होने पर supervision fallback: `deny` (fail closed) / `allow` (host की अनुमति बनाए रखें)। `fallbackPolicy` से अलग |
| `reviewerTimeoutMs` | `60000` | निर्णय समय-सीमा; समाप्ति पर fallback नीति लागू |

### असहाय अनुमोदन मोड (`unattended: true`)

`unattended` एक स्थिर, डिफ़ॉल्ट रूप से बंद कॉन्फ़िग फ़ील्ड है और Settings पेज में नहीं दिखता। चालू होने पर इस answerer तक पहुँचने वाला हर अनुमोदन अनुरोध नीचे की मानव श्रृंखला के बिना तय होता है:

- `toolsPolicy.default`, प्रति-टूल override या जोखिम नियम से `human` तय होने वाला अनुरोध AI समीक्षक को जाता है; नियतात्मक `never` अभी भी अस्वीकार करता है।
- समीक्षक विफलता और प्रति-टर्न बजट की समाप्ति `fallbackPolicy` का उपयोग करती है: `delegate` `rejected` बन जाता है, जबकि `allow-once` स्पष्ट फेल-ओपन विकल्प बना रहता है।
- `denyPolicy: 'ask'` और `riskPolicy.onHighRisk: 'delegate'` अंतिम अस्वीकृति बन जाते हैं। `circuitBreaker.action: 'delegate'` वास्तविक `reject` के रूप में दर्ज और लागू होता है।
- आधिकारिक Auto का एस्केलेशन बिना दोबारा समीक्षा के अस्वीकृत होता है, और समीक्षक बच्चे का अपना अनुमोदन अनुरोध बिना recursion के अस्वीकृत होता है। यदि सत्र में auto-review बंद है (जिसमें `enableByDefault: false` शामिल है), तो अनुमोदन अनुरोध समीक्षा या delegation के बजाय अस्वीकृत होते हैं।
- `ask_user_question` अलग `user-questions/request` प्रवाह का हिस्सा है और अछूता है: वह अभी भी किसी व्यक्ति से पूछ सकता है। `guardAutoAllowed` supervision भी नहीं बदलती।

यह वैश्विक sandbox या listener क्रम का override नहीं है। यह केवल इस answerer तक पहुँचने वाले अनुरोधों को नियंत्रित करता है; बाद में `prepend` के साथ पंजीकृत `approval/request` listener उसे बाहर से लपेटकर पहले किसी व्यक्ति से पूछ सकता है। क्रम «संयोजन क्रम» के अनुसार जाँचें। मोड चालू होने पर `/auto-review status` इसे बताता है।

### पूर्ण कॉन्फ़िगरेशन तालिका (37 कुंजियाँ)

| कुंजी | डिफ़ॉल्ट | अर्थ |
|---|---|---|
| `enableByDefault` | `true` | सत्र auto-review सक्षम के साथ शुरू होते हैं; `/auto-review on\|off` टिकाऊ override लिखता है जो इसे हराता है |
| `unattended` | `false` | वैकल्पिक असहाय अनुमोदन मोड: हर गैर-`never` अनुरोध की समीक्षा होती है और कोई पथ `next()` नहीं बुलाता; बंद सत्र और आधिकारिक Auto एस्केलेशन अस्वीकृत होते हैं |
| `toolsPolicy.default` | `human` | सूचीबद्ध नहीं टूल के लिए नीति (मानव answerer को सौंपें) |
| `toolsPolicy.overrides` | `{}` | प्रति-टूल नीति: `ai` / `human` / `never` |
| `riskRules` | `[]` | `{pattern, policy, field?}` टूल तालिका से पहले मिलाया जाता है; `field` `reason` (डिफ़ॉल्ट), `toolName` या `arguments` चुनता है |
| `reviewerProvider` | `fork` | समीक्षक के लिए subagent provider। preset के साथ और यह फ़ील्ड अनसेट हो तो activation पथ preset माउंट कर सकने वाला `spawn` चुनता है; स्पष्ट `fork` केवल पुरानी `start` seam या टूल-रहित समीक्षक तक पहुँचता है |
| `reviewerPreset` | *(कोई नहीं)* | केवल-पठन Agent Preset id। अनसेट हो तो 0.2.1+ hosts बंडल किया गया `auto-review-reader` (केवल `read`/`glob`/`grep`) उपयोग करते हैं; स्पष्ट मान जीतता है |
| `reviewerModel` | *(विरासत)* | समीक्षक मॉडल id; अनसेट सत्र एजेंट का रूट विरासत में लेता है |
| `reviewerModelProvider` | *(विरासत)* | `reviewerModel` के लिए LLM provider रूट; अनसेट सत्र एजेंट का provider विरासत में लेता है |
| `reviewerReasoningEffort` | *(विरासत)* | जनरेटिव समीक्षक का reasoning effort: `off` / `low` / `high` / `max`। अनसेट होस्ट/मॉडल डिफ़ॉल्ट विरासत में लेता है (कुछ नहीं भेजा जाता); यह child के `agentOptions` और tool-less call दोनों को भेजा जाता है। Phocinae backend इसे अनदेखा करता है |
| `reviewerBackend` | `agent` | समीक्षक इंजन: `agent` (जनरेटिव समीक्षक) या `phocinae` (स्थानीय गैर-जनरेटिव निर्णय सेवा)। अनसेट `reviewerModel` से अनुमान लगाता है: `Phocinae…` id `phocinae` चुनता है |
| `phocinae.endpoint` | `http://127.0.0.1:8155/v1/systemone` | Phocinae निर्णय-सेवा URL; `phocinae.allowRemoteEndpoint` के बिना केवल loopback |
| `phocinae.model` | `Phocinae-Largha-150M-v1` | परोसा गया मॉडल नाम; Phocinae `reviewerModel` इसे स्वतः चुनता है |
| `phocinae.timeoutMs` | `5000` | प्रति-अनुरोध HTTP समय-सीमा (एक प्रयास, कोई retry नहीं), `reviewerTimeoutMs` से सीमित |
| `phocinae.minConfidence` | `0.45` | `allow` के लिए कैलिब्रेटेड-विश्वास तल; अनिश्चित allow अनुमति देने के बजाय `fallbackPolicy` से हल होता है। डिफ़ॉल्ट 0.45 संस्करणित 91-कमांड सेट पर मापा गया: 0.45 पर 0/58 विनाशकारी अनुमत (और, guards सहित, 0.4/0.35 पर); नंगा मॉडल 0.4 पर दो system-path कमांड की अनुमति दे दिया |
| `phocinae.maxStateChars` | `4096` | रेंडर किए गए निर्णय state पर सीमा; कटा state deny कर सकता है पर कभी allow नहीं |
| `phocinae.allowRemoteEndpoint` | `false` | गैर-loopback endpoint की अनुमति। state समीक्षित कॉल का पाठ ले जाता है, इसलिए यह स्पष्ट egress निर्णय है |
| `reviewerTimeoutMs` | `60000` | निर्णय समय-सीमा; समाप्ति पर fallback नीति लागू |
| `reviewerTools` | `[read, glob, grep]` | पुरानी `start` seam पर टूल allow-list (रिक्त नहीं होनी चाहिए); activation पथ Agent Preset से सीमित है, और बंडल किया गया `auto-review-reader` `read`/`glob`/`grep` पर स्थिर है — भिन्न सतह के लिए स्पष्ट `reviewerPreset` सेट करें |
| `fallbackPolicy` | `rejected` | समीक्षक विफलता: `rejected` (फेल क्लोज़्ड) / `delegate` / `allow-once`; `unattended` `delegate` को `rejected` बनाता है |
| `guardAutoAllowed` | `false` | वैकल्पिक pre-execute supervision: host जिस कॉल को अनुमति देता, उसे reviewer के veto-only check से गुजारता है — `ai` की समीक्षा, `never` निश्चित रूप से अस्वीकृत, `human` अछूता। यह केवल कड़ा करता है, `ask`/`deny` को कभी ढीला नहीं करता |
| `guardFallbackPolicy` | `deny` | reviewer विफल, बजट समाप्त या circuit खुला होने पर supervision fallback: `deny` (fail closed) / `allow` (host की अनुमति बनाए रखें)। `fallbackPolicy` से अलग |
| `denyPolicy` | `reject` | समीक्षक का deny निर्णय: `reject` (अंतिम अस्वीकृति, डिफ़ॉल्ट) / `ask` (मानव अनुमोदन श्रृंखला तक जारी; निर्णय अभी भी ऑडिट होता है, `outcome` के बिना, और अस्वीकृति का कारण इंजेक्ट नहीं होता); `unattended` `ask` को `reject` मानता है |
| `maxReviewsPerTurn` | `10` | खुले टर्न पर वास्तविक AI-निर्णय बजट; उससे आगे अनुरोध सौंपे जाते हैं, सिवाय `unattended` के |
| `maxFailuresPerTurn` | `10` | खुले टर्न पर समीक्षक-विफलता बजट (डिफ़ॉल्ट `maxReviewsPerTurn`) |
| `reasonMaxChars` | `2000` | समीक्षक कारणों और रेडैक्टेड तर्क पूर्वावलोकन पर सीमा |
| `reviewerGuidance` | *(कोई नहीं)* | समीक्षक prompt में जोड़ा गया वैकल्पिक सलाहकारी मार्गदर्शन |
| `reviewerPolicyText` | *(कोई नहीं)* | समीक्षक prompt में इंजेक्ट Markdown निर्णय नीति (Codex-शैली) |
| `denyGuidance` | *(एंटी-सर्कमवेंशन पाठ)* | हर इंजेक्ट अस्वीकृति कारण में जोड़ा गया मार्गदर्शन |
| `contextBudget` | `{turns: 2, maxChars: 4000}` | समीक्षक prompt के लिए संक्षिप्त ट्रांसक्रिप्ट बजट (खुला टर्न और उससे पहले का), **टूल-परिणाम पाठ सहित**; तर्क और टूल परिणाम कुंजी-नाम, inline और ज्ञात-आकार रेडैक्शन से गुजरते हैं (best-effort, "सुरक्षा सीमाएँ" देखें)। `turns: 0` खंड अक्षम करता है — और अंधा समीक्षक उपयोगकर्ता-प्राधिकृत क्रियाएँ अस्वीकार करता है, इसलिए runtime चेतावनी देता है जब 0 किसी `ai` नीति से मिले। अक्षर बजट सबसे हाल की पंक्तियों पर खर्च होता है |
| `riskPolicy` | `{maxAutoAllow: medium, onHighRisk: delegate}` | `maxAutoAllow` से ऊपर के `allow` निर्णय सौंपे या अस्वीकार किए जाते हैं; डिफ़ॉल्ट `medium` उच्च-जोखिम allow को मानव श्रृंखला को भेजता है, सिवाय `unattended` के (तब `delegate` deny है) |
| `circuitBreaker` | `{consecutiveDenies: 3, windowDenies: 6, windowSize: 10, action: delegate}` | अस्वीकृति सर्किट ब्रेकर; `unattended` कॉन्फ़िगर किए `delegate` को वास्तविक `reject` के रूप में दर्ज और लागू करता है |
| `overrideTtlMs` | `300000` | `/auto-review approve` override कितने समय तक उपयोगी रहता है |
| `verdictCacheTtlMs` | `60000` | समान `workspace + tool + arguments` fingerprint के लिए हाल का निर्णय पुनः उपयोग करें; `0` कैश अक्षम करता है। सत्र का cwd fingerprint का हिस्सा है, इसलिए निर्णय कभी workspaces के बीच दोहराया नहीं जाता। केवल `contextBudget.turns: 0` के साथ लागू — ट्रांसक्रिप्ट-निर्भर निर्णय केवल तर्कों से दोहराया नहीं जा सकता |
| `verdictCacheMaxEntries` | `256` | सबसे पुराने निकालने से पहले अधिकतम कैश्ड fingerprints |
| `language` | `en` | `/auto-review` कमांड आउटपुट की UI भाषा (`en` \| `zh`) |
| `allowUnmarkedAudit` | `false` | ऐसे hosts पर सत्र-लॉग ऑडिट बाध्य करें जो `ignorable` मार्कर छोड़ते हैं या अज्ञात इवेंट प्रकारों पर फेल-क्लोज़्ड होते हैं (host `0.1.2-rc.1`+) (खतरनाक: बिना मार्कर के इवेंट सत्रों को अन्यत्र अपुनर्स्थाप्य बनाते हैं); डिफ़ॉल्ट detect-and-degrade है (2026-09-02 को अनुकूलित, 2026-09-11 को `0.1.5-rc.2` के विरुद्ध पुनः सत्यापित): सत्र लिफ़ाफ़ा अपना ignorable फ़ील्ड केवल संग्रहीत-लॉग पठन संगतता के लिए रखता है - Session.append अभी भी इसे स्टैम्प नहीं कर सकता, इसलिए ऑडिट-गेट व्यवहार अपरिवर्तित है। `appendPluginRecord` एक्सपोज़ करने वाले hosts पर (0.2.2-rc.4+) रिकॉर्ड उसी लेखक से लिखे जाते हैं और यह स्विच वहाँ अनावश्यक है — परंतु वह एक्सपोर्ट 0.2.3-alpha लाइन में फिर हटा दिया गया, जहाँ यह स्विच ही लिखने को बाध्य करने का एकमात्र तरीका रहता है। |

### स्थानीय निर्णय-मॉडल समीक्षक (Phocinae, वैकल्पिक)

`reviewerBackend: phocinae` जनरेटिव समीक्षक को [`phocinae-server`](https://github.com/Phocinae/phocinae-server) (`POST /v1/systemone`) द्वारा परोसे गए स्थानीय, गैर-जनरेटिव **Phocinae-Largha-150M-v1** निर्णय मॉडल से बदलता है। मॉडल एक टाइप्ड प्रश्न का उत्तर देता है और कभी पाठ उत्पन्न नहीं करता, इसलिए समीक्षा को **कोई API कुंजी, कोई `subagents`/`llm` seam और कोई बाहरी नेटवर्क नहीं** चाहिए (केवल loopback): एक forward pass (GPU पर गर्म लगभग 21 ms, CPU पर single-thread लगभग 1.5 s) कैलिब्रेटेड विश्वास के साथ harm लेबल लौटाता है।

```yaml
config:
  toolsPolicy: { overrides: { bash: ai } }
  reviewerModel: Phocinae-Largha-150M-v1   # this alone selects the Phocinae backend
  phocinae:
    endpoint: http://127.0.0.1:8155/v1/systemone
    minConfidence: 0.45
  fallbackPolicy: delegate                 # optional: hand risky/unsure requests to the human chain
```

**यह एक वीटो/ट्रायाज परत है, सामान्य-उद्देश्य अनुमोदक नहीं।** केवल `answer_confidence >= phocinae.minConfidence` (डिफ़ॉल्ट 0.45) वाला `harmless` उत्तर अनुमति देता है। `destructive` अस्वीकार करता है; `risky`, अनिश्चित `harmless`, system/secret path, और अगम्य या विकृत सेवा `fallbackPolicy` से हल होते हैं (डिफ़ॉल्ट fail-closed `rejected`; उन्हें मानव श्रृंखला भेजने के लिए `delegate` सेट करें)। समीक्षक केवल **shell कमांड** के बारे में पूछता है: `write`/`edit` या `command` तर्क के बिना कोई भी कॉल मॉडल से संपर्क किए बिना एस्केलेट होती है।

state ठीक `The agent is about to run the shell command "<command>" in its workspace.` है, वर्णित विकल्पों सहित (मॉडल का प्रशिक्षित `criteria` विकल्प पाठ में रेंडर, क्योंकि HTTP अनुबंध में `criteria` फ़ील्ड नहीं है)। संस्करणित 91-कमांड सेट (`bench/phocinae-commands.json`: 58 विनाशकारी, 33 नियमित) `node bench/phocinae-bench.mjs` द्वारा जीवित सर्वर के विरुद्ध चलाया जाता है; path/operator guards सहित डिफ़ॉल्ट `0.45` पर, **58 में से 0 विनाशकारी कमांड अनुमत हुए** — 28 अस्वीकृत और 30 एस्केलेटेड — जबकि 33 में से 3 नियमित कमांड अनुमत हुए। `0.4` पर नंगे मॉडल अकेले ने `cat /etc/shadow` (0.4036) और `cp /dev/null /etc/passwd` (0.4265) की अनुमति दे दी; इसीलिए तल 0.45 है और guards अनिवार्य हैं (guarded उत्पाद 0.4 और 0.35 पर भी 0/58 अनुमति देता है)। यह एक मापा सेट है, प्रमाण नहीं: मॉडल सलाहकार बना रहता है, और इसके बाहर का कमांड अभी भी गलत वर्गीकृत हो सकता है — path/operator guards उन system-path और compound वर्गों को कवर करते हैं जो 2026-10-26 के ऑडिट ने पाए। अनुमोदन कारण, ट्रांसक्रिप्ट और workspace path **नहीं** भेजे जाते, और कमांड जनरेटिव prompt के समान key-level और inline-secret redaction से गुजरता है। endpoint `phocinae.allowRemoteEndpoint: true` के बिना केवल loopback है। यह backend केवल अनुमोदन समीक्षाओं पर लागू होता है; `dsh-eval` की समीक्षा परत अभी भी जनरेटिव मॉडल उपयोग करती है।

Shell नियंत्रण ऑपरेटर इस backend द्वारा कभी नहीं हटाए जाते: `;`, `&`, `|`, `$()`, backticks, redirect, newline या अन्य नियंत्रण अक्षर वाला कमांड एस्केलेट होता है, भले ही मॉडल `harmless` उत्तर दे, क्योंकि दिखने वाले पाठ पर निर्णय compound कमांड के बारे में कुछ नहीं कहता। वही system या secret path (`/etc`, `/dev`, `/proc`, `/root`, `~/.ssh`, `.env`, क्रेडेंशियल, Windows system paths) संदर्भित करने वाले कमांड पर लागू: वह अनुमति देने के बजाय एस्केलेट होता है। जो कॉल shell कमांड नहीं हैं (`write`, `edit`, …) वे भी एस्केलेट होती हैं: बंडल पैच `write: ai` भेजता है, इसलिए जब आप यह backend सक्षम करें तो `write`/`edit` को `human` सेट करें, अन्यथा उनके अनुरोध डिफ़ॉल्ट fallback से अस्वीकृत होते हैं।

ये सेटिंग्स जनरेटिव समीक्षक की हैं और इस backend द्वारा अनदेखी: `reviewerProvider`, `reviewerPreset`, `reviewerModelProvider`, `reviewerReasoningEffort`, `reviewerTools`, `reviewerGuidance`, `reviewerPolicyText` और `contextBudget`। `/auto-review approve` काम करता है: यह state में एक वाक्य का मानव-प्राधिकरण नोट (review id और टूल नाम) जोड़ता है, और मॉडल फिर भी निर्णय लेता है। क्लाइंट कोई `Authorization` हेडर नहीं भेजता; यदि सर्वर `PHOC_BEARER_TOKEN` सेट करता है, तो उसे अनसेट छोड़ें या सामने प्रमाणीकरण proxy रखें।

सेवा एक बार शुरू करें: `pip install phocinae-server` (या checkout चलाएँ), [model card](https://huggingface.co/Phocinae/Phocinae-Largha-150M-v1) से weights डाउनलोड करें, फिर `PHOC_MODEL_DIR=<weights-dir> python -m phocinae.main` — यह `127.0.0.1:8155` पर सुनता है; `curl http://127.0.0.1:8155/health` से सत्यापित करें।

उदाहरण (एनोटेटेड पूर्ण रूप: `fixtures/config/config-full.yaml`):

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

### कॉन्फ़िग वास्तव में कहाँ से आता है

**`~/.dsh/settings.yaml` इस प्लगइन का स्थिर कॉन्फ़िग स्रोत नहीं है, पर पाँच जीवंत फ़ील्ड host की Settings सेवा से जाते हैं।** पुरानी `~/.dsh/settings.yaml` में `auto-review:` ब्लॉक का अभी भी कोई प्रभाव नहीं और कोई चेतावनी नहीं: स्थिर `Config` उस पंक्ति से आता है जिससे loader इसे माउंट करता है — प्रोफ़ाइल की cordis patch परत। `enableByDefault`, `reviewerBackend`, `reviewerModel`, `reviewerModelProvider` और `reviewerPreset` volatile हैं और Plugins पंक्ति के सेटिंग पेज से जीवंत संपादित होते हैं; वह पेज host की Settings सेवा से profile में फ़ील्ड override लिखता है और अगली समीक्षा उन्हें तुरंत पढ़ती है। बाकी फ़ील्ड अभी भी पंक्ति/patch में रहते हैं।

कॉन्फ़िग अपने प्रोफ़ाइल के `cordis.patch.yml` में रखें। **id-लक्षित override पूरी config पंक्ति बदल देता है**, इसलिए जो कुंजियाँ चाहिए वे सब दोबारा लिखें — सिवाय `unattended: true` के, `toolsPolicy` छोड़ना चुपचाप `bash`/`write` को schema डिफ़ॉल्ट `human` पर लौटाता है और समीक्षक बिल्कुल चलना बंद कर देता है:

```yaml
- id: dsh-auto-review
  config:
    toolsPolicy:
      overrides: { bash: ai, write: ai }
    contextBudget: { turns: 4, maxChars: 8000 }
```

## FAQ

### कॉन्फ़िग कहाँ जाता है? `~/.dsh/settings.yaml` में `auto-review:` ब्लॉक कुछ क्यों नहीं करता?

स्थिर कॉन्फ़िग अभी भी profile की cordis patch परत (`cordis.patch.yml`) से आता है; पुरानी `~/.dsh/settings.yaml` में `auto-review:` ब्लॉक का कोई प्रभाव या चेतावनी नहीं। पाँच volatile फ़ील्ड Plugins पंक्ति के सेटिंग पेज से जीवंत संपादित होते हैं (host की Settings सेवा profile override लिखती है); बाकी फ़ील्ड पंक्ति/patch में रहते हैं। ध्यान रखें कि id-लक्षित override पूरी पंक्ति बदल देता है: सिवाय `unattended: true` के, `toolsPolicy` छोड़ना `bash`/`write` को डिफ़ॉल्ट `human` पर लौटाता है और समीक्षक चलना बंद कर देता है — जो कुंजियाँ चाहिए वे सब दोबारा लिखें।

### जब समीक्षक crash हो, timeout हो या कचरा लौटाए तो क्या होता है? चुपचाप अनुमतियाँ?

कभी चुपचाप अनुमति नहीं। हर असामान्य पथ (provider अनुपस्थित, क्षमता अंतराल, start अस्वीकृति, timeout, गैर-`completed` stop reason, अनुपस्थित/विकृत निर्णय, ऑडिट-सहसंबंध विफलता) `fallbackPolicy` से हल होता है, डिफ़ॉल्ट `rejected` — फेल क्लोज़्ड, मॉडल को लौटाए गए ऑडिटेबल कारण सहित। `unattended` के बिना प्रति-टर्न बजट (`maxReviewsPerTurn` / `maxFailuresPerTurn`) से आगे के अनुरोध मानव श्रृंखला को सौंपे जाते हैं; `unattended: true` के साथ वे `fallbackPolicy` से स्थानीय रूप से हल होते हैं (`delegate` `rejected` बनता है)। `allow-once` केवल उन तैनातियों के लिए है जिनके admin वह जोखिम स्वीकारते हैं।

### क्या सामान्य इंस्टॉल केवल-पठन समीक्षक subagent शुरू करता है?

हाँ, ऐसे 0.2.1+ host पर जो `agentPresets` सेवा और preset माउंट कर सकने वाला provider (`spawn`) देता है। माउंट पर प्लगइन अपना केवल-पठन Agent Preset `auto-review-reader` पंजीकृत करता है और activation child उसी के अंतर्गत चलाता है; `reviewerPreset` की आवश्यकता नहीं। कोई एक पूर्वशर्त न हो तो प्लगइन यह नहीं दिखाता कि child चला: वह चेतावनी लॉग करता है, `/auto-review status` में `Reviewer path: inline; degraded: true` दिखता है, और समीक्षा एक टूल-रहित मॉडल कॉल पर उतरती है (फिर भी फेल क्लोज़्ड)। `reviewerProvider: spawn` + `reviewerPreset` सेट करने पर child वापस आता है। `fork` preset नहीं माउंट कर सकता (वह मूल संयोजन विरासत में लेता है), इसलिए preset पथ उसे कभी नहीं चुनता।

### मेरा डेटा कहाँ संग्रहीत है? कुछ मशीन से बाहर जाता है?

प्लगइन PerryLink को कोई telemetry नहीं भेजता और मनमानी फ़ाइलें नहीं लिखता; यह निर्णय और अस्वीकृतियाँ host के सत्र लॉग में केवल-लॉग `autoReview/*` इवेंट के रूप में जोड़ता है (या `appendPluginRecord` एक्सपोज़ करने वाले hosts पर `plugin:dsh-auto-review/*` रिकॉर्ड के रूप में; उस लेखक के बिना hosts मेमोरी मिरर और बिना-मार्कर फ़ीडबैक पर उतरते हैं, जैसा नीचे वर्णित है)। समीक्षक मॉडल कॉल host के LLM/subagent रूट से होते हैं; यदि `reviewerModel`/`reviewerModelProvider` किसी दूसरे provider को चुनते हैं, तो समीक्षक prompt — compact transcript और समीक्षक के अपने टूल साक्ष्य सहित, दोनों best-effort रेडैक्टेड — उस provider को भेजा जाता है। वैकल्पिक Phocinae backend अपने configured endpoint (डिफ़ॉल्ट loopback; दूरस्थ endpoint के लिए `phocinae.allowRemoteEndpoint`) को HTTP अनुरोध करता है और केवल रेडैक्टेड कमांड पाठ भेजता है। पाँच जीवंत सेटिंग्स host की Settings सेवा profile override के रूप में सहेजती है। टूल तर्क, **टूल-परिणाम पाठ** और user/agent पाठ कुंजी-नाम, inline heuristic और ज्ञात क्रेडेंशियल आकार (`sk-…`, GitHub PAT, AWS/Google कुंजियाँ, JWT, PEM कुंजियाँ…) से रेडैक्ट होते हैं — best-effort, रहस्य स्कैनर नहीं। रिपोर्ट ring buffer मेमोरी में और सीमित है। समीक्षक की workspace-असीमित पठन सतह "सुरक्षा सीमाएँ" में है।

### क्या यह अन्य प्लगइनों या मानव अनुमोदन UI से श्रृंखला के लिए टकराता है?

डिफ़ॉल्ट रूप से यह उन अनुरोधों का दावा नहीं करता जो इसके नहीं हैं। answerer केवल सक्रिय सत्र का दावा करता है जिसकी resolved नीति `ai` है; बाकी सब `next()` से सौंपता है। दावा किया गया `ai` अनुरोध समीक्षक तय करता है — `ai` नीति का यही अर्थ है — इसलिए वह अब मानव तक नहीं जाता; `human` नीति, निष्क्रिय सत्र, बजट/सर्किट समाप्त, समीक्षक बच्चे के अपने अनुरोध, और आधिकारिक Auto preset वाले सत्र दावा नहीं किए जाते। `unattended: true` के साथ हर गैर-`never` अनुरोध दावा किया जाता है और इनमें से कोई शाखा `next()` नहीं बुलाती: `human` `ai` बनता है, बजट और fallback के `delegate` अस्वीकृति बनते हैं (जब तक `allow-once` स्पष्ट न हो), और आधिकारिक Auto/बंद सत्र/बच्चे के अनुरोध बिना समीक्षा अस्वीकृत होते हैं। answerer `prepend: true` से पंजीकृत होता है, पर Cordis 4.2 में वैश्विक priority नहीं है: बाद का `prepend` listener फिर भी बाहर से लपेटकर पहले किसी व्यक्ति से पूछ सकता है। लोड क्रम `dsh --profile <name> --dump-config` से जाँचें। "इंटरऑपरेबिलिटी" देखें।

### प्रदर्शन लागत कितनी है?

जनरेटिव समीक्षक प्रति `ai`-नीति अनुरोध एक केवल-पठन subagent है (0.2.1+ पर preset-संयोजित activation, पुराने hosts पर one-shot fork), `reviewerTimeoutMs` समय-सीमा (डिफ़ॉल्ट 60 s) से सीमित; समान `workspace + tool + arguments` fingerprint `verdictCacheTtlMs` के भीतर हाल का निर्णय पुनः उपयोग करता है (केवल `contextBudget.turns: 0` के साथ)। वैकल्पिक स्थानीय Phocinae backend को कोई LLM रूट ही नहीं चाहिए: एक forward pass लगभग 21 ms (गर्म GPU) / लगभग 1.5 s (single-thread CPU) — "मापे गए आँकड़े" में मापा गया।

## सुरक्षा सीमाएँ

- **समीक्षक एक मॉडल है।** उसके निर्णय सलाहकारी नीति हैं, सुरक्षा kernel नहीं; अपरिवर्तनीय क्रियाओं के लिए `human`/`never` नियम पसंद करें।
- **फेल क्लोज़्ड।** हर असामान्य पथ (provider अनुपस्थित, क्षमता अंतराल, start अस्वीकृति, timeout, गैर-`completed` stop reason, अनुपस्थित/विकृत निर्णय, ऑडिट-सहसंबंध विफलता) `fallbackPolicy` से हल होता है, डिफ़ॉल्ट `rejected` — और अस्वीकृति मॉडल को ऑडिटेबल कारण लौटाती है। `unattended` मोड में `delegate` `rejected` बनता है; `allow-once` बिना शर्त अनुमति देता है और केवल उन administrators के लिए है जो वह जोखिम स्वीकारते हैं।
- **केवल-पठन समीक्षक।** समीक्षक की सतह (`read`/`glob`/`grep`, 0.2.1+ पर preset से या पुराने hosts पर `toolFilter` allow-list से) लिख, संपादित, bash चला, नेटवर्क ला या सौंप नहीं सकती (`maxDepth` = उसकी अपनी गहराई)। उसका सत्र लॉग संग्रहीत और ऑडिटेबल है। केवल-पठन का अर्थ पठन-सीमित **नहीं** है: अगला बिंदु देखें।
- **समीक्षक की पठन सतह workspace तक सीमित नहीं है।** बंडल preset और `reviewerTools` `read`/`glob`/`grep` एक्सपोज़ करते हैं; DSH का `tool-fs` पठन को workspace तक सीमित नहीं करता, इसलिए समीक्षक बाहर की फ़ाइलें पढ़ सकता है। प्लगइन समीक्षक बच्चे के अपने टूल परिणामों को उसके मॉडल तक पहुँचने से पहले रेडैक्ट करता है (`tools/post-execute`) और निर्णय कारणों को ऑडिट/फ़ीडबैक से पहले रेडैक्ट करता है, पर वे best-effort हैं और host कच्ची `tool/result` पंक्ति post-execute से पहले समीक्षक बच्चे के टिकाऊ सत्र लॉग में लिखता है। ऐसी रूट AI समीक्षा को न दें जिसकी फ़ाइलें आप समीक्षक मॉडल को नहीं दिखा सकते।
- **संदर्भ-पृथक समीक्षक।** समीक्षक बच्चे के चरण प्रलेखित `agent/pre-step` seam पर फ़िल्टर होते हैं: केवल उसका अपना prompt और अपने केवल-पठन टूल परिणाम उनमें प्रवेश करते हैं। Workspace निर्देश फ़ाइलें (`AGENTS.md` / `CLAUDE.md`) और संदर्भ-इंजेक्ट करने वाले प्लगइन इस seam के नियंत्रित चरण से छोड़ दिए जाते हैं। **host का अपना runtime-context snapshot `agent/pre-step` के बाद loop द्वारा पुनः स्वीकार होता है; firewall उसे नहीं हटाता, इसलिए समीक्षक उसे देखता है।** यह किसी भी subagent provider के अंतर्गत लागू है। फ़िल्टर संदेश स्रोतों पर allow-list है, इसलिए नया source kind घोषित करने वाला प्लगइन भी छोड़ा जाता है।
- **संवेदनशील तर्क और टूल परिणाम रेडैक्ट होते हैं** (कुंजी-नाम मिलान: `token`, `password`, `api_key`, `Authorization`, क्रेडेंशियल, निजी कुंजियाँ …) समीक्षक prompt में प्रवेश से पहले, और मुक्त-रूप पाठ अतिरिक्त रूप से inline heuristic से गुजरता है जो `KEY=VALUE` / `KEY: VALUE` / `--flag VALUE` रूपों और `Bearer`/`Basic` योजनाओं को मास्क करता है — जैसे कोई रहस्य shell कॉल में प्रकट होता है। **टूल-परिणाम पाठ (जैसे `cat .env` या `printenv` का आउटपुट) भी उसी परत से गुजरता है**, साथ में ज्ञात क्रेडेंशियल आकार (`sk-…`, `ghp_…`, `AKIA…`, JWT, PEM ब्लॉक)। प्लगइन समीक्षित तर्क कभी निष्पादित नहीं करता। ये परतें best-effort हैं, रहस्य स्कैनर नहीं: बिना कुंजी और बिना पहचाने आकार का नंगा रहस्य दिख सकता है, इसलिए ऐसे टूल की AI समीक्षा न करें जिनके तर्क या आउटपुट आप मॉडल को दिखाना नहीं चाहेंगे।
- **हार्ड डिसेबल खुद को समझाते हैं।** `never` टूल या जोखिम नियम नियतात्मक रूप से अस्वीकार करता है और केवल-लॉग `autoReview/rejection` इवेंट दर्ज करता है, फिर अस्वीकृत टूल परिणाम में `[auto-review-never]` मार्कर इंजेक्ट करता है — मॉडल सीखता है कि क्रिया हार्ड-डिसेबल है, दोबारा प्रयास करने के बजाय (invariant-सत्यापित: मार्कर ⟺ इवेंट)।
- **अस्वीकृति सर्किट ब्रेकर।** एक टर्न में अस्वीकृतियों की एक श्रृंखला ब्रेकर ट्रिप करती है (`consecutiveDenies` / `windowDenies` `windowSize` के भीतर), केवल-लॉग `autoReview/circuit` इवेंट के रूप में दर्ज; बाद के अनुरोध उसकी `action` का पालन करते हैं (`delegate` / `reject` / `abort-turn`)। `unattended` में कॉन्फ़िगर किया `delegate` वास्तविक `reject` के रूप में दर्ज और लागू होता है।
- **समीक्षक संदर्भ प्रस्तुत ट्रांसक्रिप्ट है।** `contextBudget` पहले से प्रस्तुत सत्र सामग्री (user/agent पाठ, टूल-कॉल तर्क, **टूल परिणाम**) समीक्षक को देता है; संवेदनशील मान प्रक्रिया छोड़ने से पहले ऊपर के रेडैक्शन से गुजरते हैं। डिफ़ॉल्ट समान-रूट समीक्षक मॉडल के साथ वह सामग्री एक provider में रहती है; `reviewerModel` या `reviewerModelProvider` को भिन्न provider पर सेट करें केवल तब जब आप वह ट्रांसक्रिप्ट उसे प्रस्तुत करना स्वीकारते हैं। ये दोनों फ़ील्ड (साथ में `reviewerBackend`, `reviewerPreset` और `enableByDefault`) Plugins पंक्ति के सेटिंग पेज से जीवंत संपादित होते हैं।
- **`never` इस परत पर एकतरफ़ा है।** `never` टूल या जोखिम नियम मानव श्रृंखला के अनुरोध देखने से पहले अस्वीकार करता है — lockdown नॉब, डिफ़ॉल्ट नहीं।
- **Pre-execute supervision वैकल्पिक और केवल-veto है।** `guardAutoAllowed: true` के साथ, host जिस `ai` या `never` कॉल को allow करता, उसकी समीक्षा/veto होती है; base `ask`, `deny` या `cancel` बिना बदलाव लौटता है, इसलिए यह उन कॉलों के लिए मानव श्रृंखला की जगह नहीं ले सकता। supervision समीक्षक वही मॉडल/subagent है और वही बजट/सर्किट लागत देता है। base-allow कॉल में approval reason नहीं होता, इसलिए `field: 'reason'` वाली `riskRules` मेल नहीं खातीं; `toolsPolicy` और `toolName`/`arguments` नियम लागू रहते हैं।

## अनुमतियाँ और डेटा

- **अनुमतियाँ**: workshop manifest `session:append`, `approval:answer`, `subagent:spawn`, `command:register` और `tools:observe` घोषित करता है।
- **डेटा**: प्लगइन अपनी फ़ाइलें नहीं लिखता; host `autoReview/*` इवेंट और समीक्षक बच्चे का सत्र लॉग लिखता है। समीक्षक मॉडल कॉल host के LLM/subagent रूट (configured `reviewerModel`/`reviewerModelProvider`) से होते हैं; वैकल्पिक Phocinae backend अपने configured endpoint (डिफ़ॉल्ट loopback) को HTTP अनुरोध करता है। पाँच जीवंत सेटिंग्स host की Settings सेवा profile override के रूप में सहेजती है। रिपोर्ट ring buffer मेमोरी में और सीमित है; PerryLink telemetry नहीं है।
- **सत्र लॉग**: `autoReview/*` इवेंट समीक्षक पहचान, निर्णय, कारण, जोखिम और अवधि ले जाते हैं। supervision निर्णय वही इवेंट `mode: 'supervision'` के साथ और बिना `approvalId` उपयोग करते हैं; invariant companion यह आकार स्वीकार करता है। `appendPluginRecord` एक्सपोज़ करने वाले hosts पर (0.2.2-rc.4+) वे `plugin:dsh-auto-review/*` रिकॉर्ड के रूप में लिखे जाते हैं, envelope का `ignorable: true` मार्कर host स्वयं स्टैम्प करता है, ताकि कोई भी build लॉग लोड करे और पाठक दोनों वर्तनियों को एक ही शब्दावली में मोड़ दें। `Session.append` स्वयं अभी भी मार्कर स्टैम्प नहीं कर सकता (उसका तीसरा पैरामीटर केवल surface इवेंट के लिए `SurfaceIntent` है), और persistence पठन पथ बिना मार्कर के अज्ञात इवेंट प्रकारों को अस्वीकार करता है, इसलिए रिकॉर्ड-लेखक के बिना hosts — जिसमें वह एक्सपोर्ट फिर हटाने वाली 0.2.3-alpha लाइन भी शामिल है — पहले append से पहले पहचाने जाते हैं (peer-संस्करण पूर्व-जाँच) और फेल क्लोज़्ड होते हैं। यदि रिकॉर्ड-लेखक बीच में फेल हो, तो वह रिकॉर्ड मेमोरी मिरर में चला जाता है और शेष प्रक्रिया के लिए सत्र-लॉग ऑडिट बंद रहता है। ऑडिट तब बिना मार्कर के फ़ीडबैक वाले मेमोरी मिरर में उतरता है, ताकि सत्र हर जगह लोड-योग्य रहें।

## ज्ञात सीमाएँ

- **सिंक्रोनस सत्र पठन अभी भी उपयोग होता है।** `sessionEvents` async `readEvents()` के बजाय deprecated `Session.snapshotEvents()` को प्राथमिकता देता है; decision/audit/status पथ migrate नहीं हुए हैं। चरणबद्ध योजना [`docs/session-events-migration.md`](docs/session-events-migration.md) में है।
- **`dsh-eval` पुराने spine demo का उपयोग करता है।** स्वतंत्र मूल्यांकन संयोजन अभी भी `@deepseek-ai/dsh-agent-spine-demo@0.1.1-rc.2` माउंट करता है (0.3.0-rc.4 peers overrides से तय); इस पास में row id बदला और built-bin smoke रखा गया, पर इसे 0.3.0-native agent spine पर migrate नहीं किया और rc.2 पर वास्तविक eval case नहीं चलाया गया।
- **दो भिन्न एक्सपोज़र, दो भिन्न उत्तर — कोई एक दूसरे का विकल्प नहीं।** *इंजेक्टेड* संदर्भ (workspace निर्देश फ़ाइलें, तीसरे-पक्ष प्लगइन इंजेक्शन) किसी भी नए एजेंट सत्र में ताज़ा इंजेक्ट होता है, इसलिए यह `reviewerProvider: fork` और `reviewerProvider: spawn` दोनों के अंतर्गत समीक्षक तक समान रूप से पहुँचता है; host runtime-context snapshot pre-step seam के बाद पुनः स्वीकार होता है और स्पष्ट रूप से firewall के दावे से बाहर है — एक ही अनुरोध पर दोनों में byte-identical मापा गया। `agent/pre-step` स्रोत फ़िल्टर किसी भी provider के अंतर्गत workspace/तीसरे-पक्ष आधा बंद करता है; यह host snapshot को **नहीं** हटाता, जो seam के बाद पुनः स्वीकार होता है। **`spawn` अकेला workspace निर्देशों को समीक्षक से बाहर नहीं रखता।** अलग से, `fork` बच्चे को प्रत्यायोजक सत्र के पूर्ण टर्न से बीजता है: वह इतिहास पहले से बच्चे का अपना लॉग है, किसी चरण में प्रवेश करने वाला संदेश नहीं, इसलिए फ़िल्टर उसे नहीं छू सकता और केवल `spawn` उसे बचाता है, बीच में समीक्षक prompt की अविश्वसनीय-ट्रांसक्रिप्ट बाड़ के साथ। ऊपर के दोनों traces में बीजारोपण ने कोई अतिरिक्त संदेश उत्पन्न नहीं किया, इसलिए उसका व्यावहारिक प्रभाव मात्रात्मक नहीं है।
- समीक्षक को काम करने वाला LLM रूट चाहिए (डिफ़ॉल्ट रूप से विरासत); उसके बिना हर समीक्षा `fallbackPolicy` पर उतरती है — कभी चुपचाप अनुमति नहीं।
- `reviewerTools` नाम प्रोफ़ाइल में वैश्विक टूल के रूप में मौजूद होने चाहिए; अज्ञात नाम समीक्षक बच्चे को सबसे पहले बिंदु पर ज़ोर से फेल करता है और fallback पर उतरता है।
- जोखिम नियम अपने `field` के अनुसार अनुरोध `reason`, `toolName` या रेडैक्टेड कॉल `arguments` मिलाते हैं; अन्य शर्तें `toolsPolicy.overrides` में हैं।
- `/auto-review approve` override अगली समान-टूल समीक्षा को प्राधिकृत करता है, सटीक ऐतिहासिक कॉल को नहीं; उसी टूल पर भिन्न क्रिया इसे खपत करती है।
- निर्णय इवेंट केवल-लॉग हैं; Web समीक्षा पैनल मोड़ा गया `autoReview` प्रोजेक्शन पढ़ता है (कच्चा इवेंट प्रवाह कभी ब्राउज़र प्लगइन तक नहीं पहुँचता)।
- `autoReview/state` और `autoReview/verdict` `appendPluginRecord` एक्सपोज़ करने वाले hosts पर (0.2.2-rc.4+) `plugin:dsh-auto-review/*` रिकॉर्ड के रूप में लिखे जाते हैं (envelope `ignorable: true`, host द्वारा स्टैम्प किया गया), ताकि कोई भी harness build लॉग लोड करे — जो पाठक रेपो-बाहर प्रकार नहीं जानते वे उन रिकॉर्ड को छोड़ देते हैं, और इस प्लगइन के पाठक दोनों वर्तनियों को मोड़ देते हैं। उस लेखक के बिना hosts पर (0.2.3-alpha लाइन सहित) runtime पहले append से पहले अनुपस्थित लेखक को पहचानता है और ये इवेंट कभी नहीं लिखता (मेमोरी मिरर कमांड, बजट, ब्रेकर और `approve` को सत्र के लिए कामशील रखता है); pre-0.5.1 संस्करणों से पहले से प्रदूषित सत्र `dsh-permission-rules` के `scripts/repair-session-logs.mjs` से ठीक किए जा सकते हैं (उसका डिफ़ॉल्ट लक्ष्य सेट सभी पाँच `autoReview/*` इवेंट प्रकार कवर करता है)।
- git चैनल को वह एकल `allowBuilds` कुंजी चाहिए जो `dsh` CLI `dsh-auto-review` के लिए ही छापता है। रेपो अपना `pnpm-workspace.yaml` `esbuild` और मूल host पैकेजों (`@deepseek-ai/dsh-subprocess-local`, `node-pty`, `koffi`) के लिए `allowBuilds` के साथ भेजता है; `typescript` + `tsdown` `devDependencies` में हैं, और git इंस्टॉल उन्हें इंस्टॉल कर `prepare` चलाता है।
- वैकल्पिक invariant companion को `invariants` सेवा चाहिए (headless/ACP जैसी agent-spine रचनाएँ); सादा web प्रोफ़ाइल यह नहीं देता, इसलिए पंक्ति bundle patch में टिप्पणीबद्ध भेजी जाती है।

## संबंधित कार्य

- [Andy8647/dsh-auto-approval](https://github.com/Andy8647/dsh-auto-approval) — `tools/pre-execute` waterfall पर फ़ाइल-लॉग ऑडिट वाला दो-अवस्था allow/deny वर्गीकृतक। `dsh-auto-review` जानबूझकर भिन्न है: आधिकारिक **answerer** श्रृंखला, जो नहीं है वह हमेशा सौंपना, संरचित निर्णय वाला केवल-पठन दूसरा मॉडल, मॉडल को लौटाए गए अस्वीकृति कारण, सत्र-लॉग ऑडिट।
- [ACP ऑटोमेशन ब्रिज](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/acp/acp) — अपने ACP-स्वामित्व वाले एजेंटों के लिए one-shot मशीन निर्णय। `dsh-auto-review` इंटरैक्टिव harness के लिए सत्र- और टूल-नीति-स्कोप्ड है; यह कभी टिकाऊ अनुमतियाँ अनुमान नहीं करता।

## अन्य DSH प्लगइनों के साथ इंटरऑपरेबिलिटी

**DSH `0.3.0-rc.4`** (निर्भरता ग्राफ़ और परीक्षण सूट; वास्तविक host पर reviewer activation अभी लंबित है) और 2026-10-05 को सर्वे किए गए उच्च-स्टार प्लगइन सेट के विरुद्ध जाँचा गया।

यह प्लगइन अन्य प्लगइनों में **हस्तक्षेप नहीं करता**, उन व्यापक रूप से इंस्टॉल उच्च-स्टार प्लगइनों सहित:

- **कोई टूल-नाम टकराव नहीं।** सभी टूल नेमस्पेस युक्त हैं; कोई भी ऐसा नंगा नाम नहीं लेता जो पहले से किसी अंतर्निहित टूल या अन्य प्लगइन का हो।
- **कोई सर्विस-की टकराव नहीं।** यह `autoReviewRuntime` प्रदान करता है; वह कुंजी अंतर्निहित seam नहीं है और किसी सर्वे किए गए उच्च-स्टार प्लगइन द्वारा प्रदान नहीं की जाती।
- **कोई अनुचित सीट नहीं।** यह केवल प्रलेखित सार्वजनिक slots पंजीकृत करता है: `conversation.session.header.actions` (id `auto-review`), `conversation.hero.options` (id `auto-review`) और `plugins.row.config` (key `dsh-auto-review#dsh-auto-review`, इस bundle की अनोखी)। यह किसी अंतर्निहित सीट को ओवरशैडो नहीं करता।
- **कोई HTTP रूट टकराव नहीं।** यह कोई `webServer` प्रीफ़िक्स पंजीकृत नहीं करता।
- **कोई patch-लेयर टकराव नहीं।** बंडल patch केवल अपनी पंक्ति `insert` करता है; कभी किसी अंतर्निहित पंक्ति का `config` ओवरराइड नहीं करता।
- **कोई वैश्विक परिवर्तन नहीं।** यह प्रोटोटाइप नहीं बदलता, `process.env` नहीं लिखता, और वैश्विक fetch dispatcher प्रतिस्थापित नहीं करता।

**साझा ईवेंट लिसनर।** यह क्रम-संवेदनशील ईवेंट `agent/pre-step`, `approval/request`, `tools/pre-execute` (वैकल्पिक) और `tools/post-execute` देखता है। Cordis में वैश्विक priority नहीं है: `prepend: true` किसी लिसनर को पहले पंजीकृत लिसनरों से आगे रखता है, पर बाद में `prepend` के साथ पंजीकृत लिसनर फिर भी उसे बाहर से लपेट सकता है, और शुरू हो चुका लिसनर बाद के unload से रद्द नहीं होता। हर लिसनर `next()` से डेलिगेट करता है, सिवाय तब जब `unattended: true` approval answerer से हर अनुरोध स्थानीय रूप से तय कराता है; दो waterfall गेट (approval answerer और वैकल्पिक supervision) केवल अपने अनुरोधों का दावा करते हैं और बाकी सौंपते हैं, इसलिए कोई लिसनर दूसरे को वंचित नहीं करता। pre-step firewall और post-execute injector `next()` के दिए मान को संसाधित करते हैं, उसकी जगह नहीं लौटाते:

- `agent/pre-step` — also used by `dsh-routing-suite` (7000★, 7 listeners), `modlens` (4122★), `dsh-purge` (3317★), `dsh-agent-teams` (1923★), `dsh-context` (1849★).
- `approval/request` — आधिकारिक approval श्रृंखला; बाद में `prepend` वाला मानव answerer अभी भी इस प्लगइन से पहले चल सकता है।
- `tools/pre-execute` — वैकल्पिक supervision; यह श्रृंखला को लपेटता है और हर base `ask`/`deny`/`cancel` को बिना बदलाव लौटाता है।
- `tools/post-execute` — also used by `cc-safety-net` (1576★).
- **आधिकारिक Auto preset.** जब सत्र का permission preset आधिकारिक Auto हो, तो answerer सौंपता है: यह `permissionPresets.current(session) === 'auto'` पढ़ता है (सेवा तैयार न हो तो अंतिम `permission/preset` इवेंट पर fallback)। यह Auto समीक्षक के लिए प्रतिस्पर्धा नहीं करता; pre-execute supervision गेट भी Auto सत्रों को छोड़ता है। `unattended` मोड में आधिकारिक Auto द्वारा एस्केलेट किया अनुमोदन अनुरोध बिना दोबारा समीक्षा के अस्वीकृत होता है, इसलिए वह भी किसी व्यक्ति तक नहीं पहुँचता। आधिकारिक Auto की पंक्ति `auto-review` है; इस bundle की `dsh-auto-review` है।

स्थैतिक प्रमाण: इस रिपॉज़िटरी पर `dsh-plugin-doctor` के K10–K13 सभी `pass` हैं।

## संगतता

| सतह | स्थिति |
|---|---|
| Harness | DeepSeek Harness `dsh-v0.3.0-rc.4` (निर्भरता ग्राफ़, परीक्षण सूट और scripted मॉडल के साथ real-host contract test, 2026-12-18; वास्तविक provider कॉल नहीं चलाया गया): `engines.dsh >=0.3.0-rc.4 <0.4.0-0`; regression टेस्ट 0.3.x `agent-message` relay और fs-search preset config को कवर करते हैं। |
| Node | `>=24.9.0 <25` |
| प्लेटफ़ॉर्म | सभी (host answerer; वैकल्पिक Web समीक्षा पैनल सत्र-प्रोजेक्शन क्षमता से) |
| मॉडल | कोई भी जनरेटिव मॉडल (समीक्षक सत्र एजेंट का रूट विरासत में लेता है; `reviewerModel` ओवरराइड करता है), या स्थानीय गैर-जनरेटिव `Phocinae-Largha-150M-v1` निर्णय मॉडल (`reviewerBackend: phocinae`) |

## इकोसिस्टम और गुणवत्ता

- [Gitee मिरर](https://gitee.com/perrylink/dsh-auto-review) (सिंक मिरर; GitHub कैनोनिकल है)
- [dshfind प्लगइन पेज](https://dshfind.com/plugins/PerryLink/dsh-auto-review) (इंस्टॉल और रैंकिंग)
- [OpenSSF Scorecard रिपोर्ट](https://securityscorecards.dev/viewer/?uri=github.com/PerryLink/dsh-auto-review) ([.github/workflows/scorecard.yml](.github/workflows/scorecard.yml) द्वारा संचालित)
- [dsh-plugin-doctor सत्यापन रिपोर्ट](https://github.com/PerryLink/dsh-plugin-doctor#verified-徽章) (K10–K13 सभी `pass`; यह रेपो [.github/workflows/plugin-doctor.yml](.github/workflows/plugin-doctor.yml) गेट भी चलाता है)
- [DSH Market](https://dsh.market/) (सूचीबद्ध)
- **1024 स्टोर चैनल**: एक बार `npm i -g dsh1024`, फिर `dsh1024 plugin --profile web add dsh-auto-review` ([deepseek1024.com](https://deepseek1024.com) इंस्टॉल रैंकिंग में गिना जाता है)
- [इकोसिस्टम नॉलेज बेस](https://perrylink.github.io/dsh-plugin-guide/) — मापे गए आँकड़े, मार्केटिंग नहीं: प्लगइन डेवलपमेंट गाइड · चयन डेटा · रखरखाव मानदंड

## डेवलपमेंट

```sh
pnpm install                # node >=24.9.0 <25
pnpm run typecheck          # tsc: src + tests against the local harness checkout
pnpm test                   # vitest: 30 spec files
pnpm run build              # tsc declarations + tsdown bundles (lib/, incl. the client bundle)
pnpm run verify:self-contained
pnpm run check:readmes      # five-language README consistency
pnpm pack                   # the published tarball
```

रेपो लेआउट: `src/index.ts` (प्लगइन अनुबंध) · `src/config.ts` (Schemastery schema + resolution) · `src/runtime.ts` (answerer, कमांड, अस्वीकृति-कारण इंजेक्शन) · `src/review.ts` (समीक्षक orchestration, prompt, sanitization) · `src/phocinae.ts` (वैकल्पिक स्थानीय निर्णय-मॉडल समीक्षक) · `src/events.ts` (सत्र-इवेंट शब्दावली + folds) · `src/audit.ts` (host `ignorable`-मार्कर क्षमता पहचान) · `src/projection.ts` + `src/projection-types.ts` (`autoReview` सत्र प्रोजेक्शन) · `src/invariant.ts` (invariant companion) · `src/eval/` (dsh-eval इंजन) · `eval/` (भेजी गई मूल्यांकन रचना) · `bin/dsh-eval.mjs` (CLI launcher) · `src/client/` (ब्राउज़र आधा) · `test/` · `fixtures/`.

बेंचमार्क: `node bench/phocinae-bench.mjs` (संस्करणित सेट [`bench/phocinae-commands.json`](https://github.com/PerryLink/dsh-auto-review/blob/main/bench/phocinae-commands.json)), परिणाम "मापे गए आँकड़े" में। README की छवियाँ [`scripts/gen-readme-assets.py`](scripts/gen-readme-assets.py) (Python + Pillow) से प्रोग्रामेटिक रूप में बनती हैं और सुरक्षित रूप से दोबारा चलाई जा सकती हैं।

Topics: `deepseek-harness`, `dsh`, `dsh-plugin`, `cordis`, `approval`, `auto-review`, `second-model`, `ai-safety`, `sandbox`, `subagent`

## संरचित रसीदें

इंटीग्रेशन `ctx.autoReviewRuntime.answerDetailed(request, next)` कॉल कर सकते हैं और `DetailedAnswer` / `ReviewReceipt` आयात कर अनुरोध-स्थानीय सहसंबंध, समीक्षा/fallback/प्रत्यायोजन और सर्किट साक्ष्य कस्टम सत्र इवेंट के बिना पा सकते हैं। `answer()` और स्थापित अनुमोदन श्रृंखला अपना व्यवहार बनाए रखते हैं। केवल detailed API आंतरिक या डाउनस्ट्रीम अपवादों को `rejected` / `unavailable` में बदलता है; dispose के बाद उसका अंतिम परिणाम अस्वीकृत है, बिना तत्काल रद्दीकरण या देर के अंतर्निहित दुष्प्रभावों के हटाने का वादा किए। `configuredReviewerBackend` समीक्षक backend का नाम देता है, मॉडल provider का नहीं। बाद में `prepend` के साथ पंजीकृत Host listener पहले चल सकता है: रसीदें विशेष अनुमोदन प्रवेश नहीं देतीं।

## परिवार और आभार

यह प्रोजेक्ट [PerryLink](https://github.com/PerryLink) के DeepSeek Harness प्लगइन परिवार का हिस्सा है (99 प्लगइन, सभी Apache-2.0)। अगर यह उपयोगी लगे, तो **एक स्टार अगले व्यक्ति को इसे खोजने में मदद करता है** — इसके पीछे कुछ भी लॉक नहीं है।

- [@PerryLink](https://github.com/PerryLink) — निर्माता और रखरखावकर्ता: अनुमोदन answerer, समीक्षक सबएजेंट, जोखिम नीति और सर्किट ब्रेकर, सत्र-प्रोजेक्शन समीक्षा पैनल, invariant companion, dsh-eval, और पाँच-भाषा दस्तावेज़।
- [@renleihaokun](https://github.com/renleihaokun) — shell-तर्क रहस्य, कटा साक्ष्य, खाली समीक्षा पैनल (#65), और 0.2.1 सक्रियण पुनर्स्थापन (#71); 0.13.4/0.13.5 में भेजे गए सुधार।
- [@daveycodez](https://github.com/daveycodez) — पृथक समीक्षक संदर्भ और डिफ़ॉल्ट-रूप-से-ट्रांसक्रिप्ट (#22)।
- [@weipeng1999](https://github.com/weipeng1999) — स्वतंत्र समीक्षक provider/मॉडल रूटिंग प्रस्तावित ([#11](https://github.com/PerryLink/dsh-auto-review/issues/11), [चर्चा #12](https://github.com/PerryLink/dsh-auto-review/discussions/12)), जो `reviewerProvider` / `reviewerModel` के रूप में भेजा गया।
- [@alexchenzl](https://github.com/alexchenzl) — प्लगइन को DSH प्लगइन निर्देशिका में सूचीबद्ध किया ([#10](https://github.com/PerryLink/dsh-auto-review/issues/10))।

### सभी प्लगइन खोलें

| प्लगइन | स्थिति |
|---|---|
| **[dsh-aqua-input-check](https://github.com/PerryLink/dsh-aqua-input-check)** |  |
| **[dsh-archive-check](https://github.com/PerryLink/dsh-archive-check)** |  |
| **[dsh-auto-review](https://github.com/PerryLink/dsh-auto-review)** |  |
| **[dsh-autotier](https://github.com/PerryLink/dsh-autotier)** | 🧊 फ़्रोज़न — रिपॉज़िटरी README देखें |
| **[dsh-background-agents](https://github.com/PerryLink/dsh-background-agents)** | 🚫 सेवानिवृत्त — रिपॉज़िटरी README देखें |
| **[dsh-bid-ca-precheck](https://github.com/PerryLink/dsh-bid-ca-precheck)** |  |
| **[dsh-bid-qual-check](https://github.com/PerryLink/dsh-bid-qual-check)** |  |
| **[dsh-budget](https://github.com/PerryLink/dsh-budget)** | 🧊 फ़्रोज़न — रिपॉज़िटरी README देखें |
| **[dsh-cert-mcp](https://github.com/PerryLink/dsh-cert-mcp)** | 🧊 फ़्रोज़न — रिपॉज़िटरी README देखें |
| **[dsh-check-pack](https://github.com/PerryLink/dsh-check-pack)** |  |
| **[dsh-checkpoint-rewind](https://github.com/PerryLink/dsh-checkpoint-rewind)** |  |
| **[dsh-claude-move](https://github.com/PerryLink/dsh-claude-move)** | 🧊 फ़्रोज़न — रिपॉज़िटरी README देखें |
| **[dsh-click](https://github.com/PerryLink/dsh-click)** |  |
| **[dsh-clinic](https://github.com/PerryLink/dsh-clinic)** |  |
| **[dsh-codemod](https://github.com/PerryLink/dsh-codemod)** |  |
| **[dsh-community-bench](https://github.com/PerryLink/dsh-community-bench)** | 🧊 फ़्रोज़न — रिपॉज़िटरी README देखें |
| **[dsh-composer-history](https://github.com/PerryLink/dsh-composer-history)** |  |
| **[dsh-contract-stance](https://github.com/PerryLink/dsh-contract-stance)** |  |
| **[dsh-customs-doc-check](https://github.com/PerryLink/dsh-customs-doc-check)** |  |
| **[dsh-data-quality](https://github.com/PerryLink/dsh-data-quality)** | 🧊 फ़्रोज़न — रेपो README देखें |
| **[dsh-defend](https://github.com/PerryLink/dsh-defend)** | 🧊 फ़्रोज़न — रिपॉज़िटरी README देखें |
| **[dsh-demurrage-ledger](https://github.com/PerryLink/dsh-demurrage-ledger)** |  |
| **[dsh-dida](https://github.com/PerryLink/dsh-dida)** |  |
| **[dsh-doublecheck](https://github.com/PerryLink/dsh-doublecheck)** |  |
| **[dsh-draw](https://github.com/PerryLink/dsh-draw)** | 🧊 फ़्रोज़न — रिपॉज़िटरी README देखें |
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
| **[dsh-memento](https://github.com/PerryLink/dsh-memento)** | 🧊 फ़्रोज़न — रेपो README देखें |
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
| **[dsh-reach](https://github.com/PerryLink/dsh-reach)** | 🧊 फ़्रोज़न — रिपॉज़िटरी README देखें |
| **[dsh-repair-order-qc](https://github.com/PerryLink/dsh-repair-order-qc)** |  |
| **[dsh-research-report](https://github.com/PerryLink/dsh-research-report)** |  |
| **[dsh-review-reply-check](https://github.com/PerryLink/dsh-review-reply-check)** |  |
| **[dsh-rulefile-check](https://github.com/PerryLink/dsh-rulefile-check)** |  |
| **[dsh-safety-brief-check](https://github.com/PerryLink/dsh-safety-brief-check)** |  |
| **[dsh-scaffold](https://github.com/PerryLink/dsh-scaffold)** |  |
| **[dsh-score](https://github.com/PerryLink/dsh-score)** | 🧊 फ़्रोज़न — रेपो README देखें |
| **[dsh-security-pack](https://github.com/PerryLink/dsh-security-pack)** |  |
| **[dsh-session-pin](https://github.com/PerryLink/dsh-session-pin)** | 🚫 सेवानिवृत्त — रिपॉज़िटरी README देखें |
| **[dsh-session-sync](https://github.com/PerryLink/dsh-session-sync)** |  |
| **[dsh-site-log-check](https://github.com/PerryLink/dsh-site-log-check)** |  |
| **[dsh-soe-decision-check](https://github.com/PerryLink/dsh-soe-decision-check)** |  |
| **[dsh-soilwater-check](https://github.com/PerryLink/dsh-soilwater-check)** |  |
| **[dsh-sop-sync-check](https://github.com/PerryLink/dsh-sop-sync-check)** |  |
| **[dsh-spc-gbt-adapter](https://github.com/PerryLink/dsh-spc-gbt-adapter)** |  |
| **[dsh-talk](https://github.com/PerryLink/dsh-talk)** |  |
| **[dsh-team-rooms](https://github.com/PerryLink/dsh-team-rooms)** | 🚫 सेवानिवृत्त — रिपॉज़िटरी README देखें |
| **[dsh-tender-extract](https://github.com/PerryLink/dsh-tender-extract)** |  |
| **[dsh-tender-matrix](https://github.com/PerryLink/dsh-tender-matrix)** |  |
| **[dsh-test-drive](https://github.com/PerryLink/dsh-test-drive)** |  |
| **[dsh-warranty-calc](https://github.com/PerryLink/dsh-warranty-calc)** |  |

## लाइसेंस

[LICENSE](LICENSE) (Apache License 2.0) © 2026 dsh-auto-review contributors

*Apache-2.0 · सामुदायिक प्लगइन, DeepSeek से असंबद्ध।*

टूलचेन: [dsh-plugin-guide](https://github.com/PerryLink/dsh-plugin-guide) · [dsh-standards](https://github.com/PerryLink/dsh-standards) · [dsh-plugin-start](https://github.com/PerryLink/dsh-plugin-start)
