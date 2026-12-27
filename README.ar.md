<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <b>العربية</b>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p dir="rtl">
    <b>توثيق للبشر ووكلاء الذكاء الاصطناعي.</b><br/>
    مُصرّف Markdown مفتوح المصدر يُنتج توثيقاً ثابتاً، وبحثاً متجهياً دون اتصال،<br/>
    وملفات <code>llms.txt</code>، ورسوم OKF المعرفية، وخادم MCP محلياً من مصدر واحد.
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="التنزيلات الشهرية"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="نجوم GitHub"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="رخصة MIT"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">الموقع</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">التوثيق</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">المحرّر المباشر</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">المدونة</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">النقاشات</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="معاينة توثيق docmd" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

<div dir="rtl">

## البدء السريع

شغّل `docmd` في أي مجلد يحتوي على ملفات Markdown (يتطلب **Node.js 20+**):

</div>

```bash
npx @docmd/core dev
```

<div dir="rtl">

افتح `http://127.0.0.1:3000`. يتم استنتاج المسارات والتنقل والبحث والبيانات الوصفية مباشرة من بنية مجلداتك.

البناء للإنتاج:

</div>

```bash
npx @docmd/core build
```

<div dir="rtl">

انشر المخرجات الثابتة على Cloudflare Pages أو Vercel أو Netlify أو GitHub Pages أو S3 أو NGINX أو Caddy أو Docker أو بيئات `file://` المعزولة (`docmd build --offline`).

### دع وكيل الذكاء الاصطناعي يتولى الإعداد

حمّل مهارات `docmd` الرسمية وشغّل وكيل البرمجة لديك بأمر واحد، حتى قبل تثبيت `@docmd/core`:

</div>

```bash
npx docmd-skills --claude
```

<div dir="rtl">

خيارات الوكلاء المعرّفة مسبقاً (تعمل مع كل من `npx docmd-skills` و`npx @docmd/core`):

</div>

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

<div dir="rtl">

مرّر مهمة بداية (`npx docmd-skills --codex "Set up docs"`) أو استخدم `--raw` لجلسة فارغة. تستخدم وكيلاً آخر؟ شغّل `npx docmd-skills` (يكتشف `.agents/skills` تلقائياً) أو `npx docmd-skills <target-dir>`.

</div>

<details>
  <summary dir="rtl"><b>التثبيت العام وDocker</b></summary>

<br/>

<p dir="rtl">التثبيت العام:</p>

```bash
npm install -g @docmd/core
# أو: pnpm add -g @docmd/core
```

<p dir="rtl">التشغيل عبر Docker (نقطة الدخول الافتراضية هي <code>docmd serve</code> مع <code>/healthz</code>):</p>

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

<div dir="rtl">

## مصدر واحد. كل الأسطح.

عدّل شجرة Markdown واحدة لتصريف جميع الأسطح المعرفية الموجهة للبشر والأنظمة الآلية في بناء واحد:

</div>

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

<div dir="rtl">

**[اقرأ المقارنة الكاملة مع أدوات التوثيق الأخرى ←](https://docs.docmd.io/comparison/)**

## القدرات

* **0 كيلوبايت من أُطر JavaScript على العميل:** يُصرّف إلى HTML ثابت مع تنقل SPA، وإعادة بناء تزايدية في أقل من 50 مللي ثانية عبر التخزين المؤقت `.docmd/`، ومحركات Markdown قابلة للتبديل بلغة JavaScript (`@docmd/engine-js`) أو Rust الأصلي (`@docmd/engine-rust`) أو Python (`@docmd/engine-python`).
* **واجهة افتراضية بسيطة وقوالب قابلة للتوسعة:** يأتي بواجهة Default UI نظيفة إلى جانب Classic وSummer مع لوحات ألوان قابلة للتبديل وخمسة تخطيطات للصفحات (`doc` و`reference` و`article` و`landing` و`blank`). تتبع القوالب عقد حزم npm قياسياً يتيح لك بناء ونشر قوالبك الخاصة.
* **20 حاوية Markdown مدمجة:** التنبيهات (مع أسماء بديلة لـ VitePress وDocusaurus)، ومجموعات الشيفرة، ومقارنات Diff، وشجرات الملفات، ومعاملات API، وكتل الألوان، وبطاقات المعاينة، وألسنة التبويب، والخطوات، ومخططات Mermaid، وفهارس المدونات مع خلاصات RSS/Atom، ووحدة تحكم OpenAPI 3.x التفاعلية.
* **بحث خاص دون اتصال وبنية أصلية للذكاء الاصطناعي:** بحث هجين BM25 + متجهات Int8 داخل المتصفح (عميل بحجم `3.2 KB`)، وتدفقات `llms.txt` و`llms-full.txt`، ورسوم YAML بصيغة Open Knowledge Format (OKF)، وخادم MCP عبر stdio المحلي وHTTP (`search_docs` و`read_doc` و`list_docs` و`validate_docs` و`get_llms_context`)، وأمر `docmd skills`.
* **مصمم للمشاريع الكبيرة والعمل دون اتصال:** مساحات عمل متعددة المشاريع مع مبدّلات مجمّعة، وتوثيق متعدد الإصدارات مع وسوم، ودعم تعدد اللغات واتجاه RTL والصفحات البديلة، وبناء `file://` مستقل (`--offline`)، وتدقيق عميق عبر `docmd doctor` المدعوم بـ `lite-audit`.

**[استكشف القوالب وكيفية بنائها ←](https://docs.docmd.io/development/building-templates/)**

## واجهة الأوامر CLI

| الأمر | الوصف |
| :--- | :--- |
| `docmd dev` | تشغيل خادم التطوير المحلي مع التحديث الفوري |
| `docmd build` | تصريف الموقع الثابت وفهرس البحث وأسطح الذكاء الاصطناعي |
| `docmd serve` | البناء مرة واحدة والتقديم للإنتاج مع `/healthz` وخادم HTTP MCP اختياري وإجراءات |
| `docmd doctor` | تدقيق الإعدادات والروابط المعطوبة والأصول والأسرار المسربة والأمان (`--fix`) |
| `docmd skills` | تثبيت أو إدارة المهارات الرسمية لوكلاء البرمجة بالذكاء الاصطناعي |
| `docmd live` | تشغيل المحرّر المباشر داخل المتصفح |
| `docmd mcp` | تشغيل خادم Model Context Protocol عبر stdio المحلي |
| `docmd migrate` | الترحيل من 20 منصة توثيق مدعومة (`--auto` و`--dry-run`) |
| `docmd deploy` | توليد إعدادات Cloudflare أو Vercel أو Netlify أو GitHub Pages أو Docker أو NGINX أو Caddy |
| `docmd add / remove` | تثبيت أو إزالة الإضافات والقوالب |
| `docmd init / validate / stop` | إنشاء ملف إعدادات، فحص الروابط، أو إيقاف الخوادم العاملة في الخلفية |

**[عرض جميع أوامر CLI ←](https://docs.docmd.io/reference/cli-commands/)**

## الإضافات

الإضافات الأساسية مدمجة وجاهزة؛ والإضافات الاختيارية تُثبّت عند الحاجة عبر `docmd add <name>`.

| الإضافة | الفئة | الوظيفة |
| :--- | :---: | :--- |
| `search` | أساسية | بحث BM25 وبحث متجهي دلالي Int8 دون اتصال |
| `ai` | أساسية | مساعد RAG مستند للتوثيق عبر Ollama المحلي أو خادمك الخاص أو Cloud Relay |
| `openapi` | أساسية | صفحات مرجع OpenAPI 3.x ووحدة تحكم API تفاعلية |
| `mermaid` | أساسية | عرض المخططات بتحميل كسول دون عبء إضافي |
| `llms` / `okf` | أساسية | توليد `llms.txt` و`llms-full.txt` وحزم Open Knowledge Format |
| `seo` / `sitemap` / `analytics` | أساسية | Open Graph والروابط الأساسية و`sitemap.xml` و8 مزودي تحليلات |
| `git` | أساسية | سجل التعديلات والمساهمون وأوقات آخر تحديث |
| `playground` | اختيارية | بيئات شيفرة تفاعلية داخل المتصفح |
| `mdx` | اختيارية | صيغة حاويات JSX مُصرّفة بشكل ثابت داخل Markdown |
| `math` | اختيارية | تنسيق المعادلات الرياضية عبر KaTeX وLaTeX |
| `pwa` | اختيارية | ملف Progressive Web App وعامل خدمة للعمل دون اتصال |
| `threads` | اختيارية | نقاشات مضمّنة داخل صفحات التوثيق *(بواسطة @svallory)* |

**[ابنِ إضافتك الخاصة ←](https://docs.docmd.io/development/building-plugins/)**

## مساعد الذكاء الاصطناعي وCloud Relay

يجيب مساعد RAG المدمج عن الأسئلة استناداً مباشرة إلى توثيقك مع الاستشهاد بالمقاطع الدقيقة. اربطه بنسخة Ollama محلية أو بخادمك الخاص، أو استخدم **Cloud Relay** لبث BYOK مشفّر على الاستضافة الثابتة دون كشف مفاتيح API داخل المتصفح:

</div>

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

<div dir="rtl">

خدمة Cloud Relay مجانية باستخدام مفتاح مزوّدك الخاص؛ وتُحتسب تكلفة النماذج مباشرة من مزوّد الذكاء الاصطناعي الذي تختاره.

**[إعداد Cloud Relay ←](https://cloud.docmd.io)** &nbsp;•&nbsp; **[اقرأ توثيق مساعد الذكاء الاصطناعي ←](https://docs.docmd.io/plugins/ai/)**

## الترحيل

انقل موقع توثيق قائماً من أي من **20 منصة مدعومة** مع الحفاظ على ملفات Markdown والأصول الثابتة والروابط كما هي:

</div>

```bash
# اكتشاف المنصة تلقائياً في المجلد الحالي
npx @docmd/core migrate --auto

# أو تحديد خيار المنصة صراحة (أضف --dry-run للمعاينة)
npx @docmd/core migrate --<platform>
```

<div dir="rtl">

الخيارات المدعومة: `--docusaurus` و`--mintlify` و`--mkdocs` و`--vitepress` و`--starlight` و`--gitbook` و`--nextra` و`--fumadocs` و`--vocs` و`--rspress` و`--docsify` و`--mdbook` و`--hugo` و`--readme` و`--fern` و`--redocly` و`--vuepress` و`--docus` و`--jekyll` و`--github-wiki`.

**[اقرأ دليل الترحيل ←](https://docs.docmd.io/migration/overview/)**

## الإعدادات والواجهة البرمجية API

ملف الإعدادات اختياري. أضف `docmd.config.json` (أو `.ts` / `.js`) عندما تحتاج إلى تخصيص التنقل أو القوالب أو مساحات العمل أو الإصدارات أو اللغات:

</div>

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

<div dir="rtl">

استخدم الواجهة البرمجية في نصوص Node.js أو مسارات CI (يدعم ESM وCommonJS):

</div>

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

<div dir="rtl">

**[مرجع الإعدادات ←](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[مرجع Node API ←](https://docs.docmd.io/development/node-api-reference/)**

## الرعاة

مشروع `docmd` مرخّص بموجب MIT ويُدار بشكل مستقل. المُصرّف والإضافات الرسمية والمكتبات المستقلة (`lite-template` و`lite-matter` و`lite-hl` و`lite-mdx` و`lite-audit` و`embed-lite` و`aiplug`) مفتوحة المصدر دون أي ميزات مُصرّف مقفلة بالدفع.

إذا كان فريقك يعتمد على `docmd`، فكّر في [رعاية التطوير عبر GitHub](https://github.com/sponsors/docmd-io). يُدرج الرعاة هنا وعلى [docmd.io](https://docmd.io).

## المجتمع

* **التوثيق:** [docs.docmd.io](https://docs.docmd.io)
* **النقاشات:** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **المشكلات:** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **المساهمة:** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **الأمان:** [SECURITY.md](.github/SECURITY.md)

## الرخصة

رخصة MIT. راجع [LICENSE](LICENSE) للتفاصيل.

</div>
