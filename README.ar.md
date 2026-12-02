<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <b>العربية</b>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://github.com/docmd-io/docmd/blob/main/packages/ui/assets/images/docmd-logo-dark.png?raw=true" />
      <source media="(prefers-color-scheme: light)" srcset="https://github.com/docmd-io/docmd/blob/main/packages/ui/assets/images/docmd-logo-dark.png?raw=true" />
      <img src="https://github.com/docmd-io/docmd/blob/main/packages/ui/assets/images/docmd-logo-dark.png?raw=true" alt="docmd" width="210" />
    </picture>
  </a>

  <br/>

  <p dir="rtl">
    <b>التوثيق للبشر والآلات.</b><br/>
    مصدر Markdown واحد ← موقع، بحث، سياق للذكاء الاصطناعي، وكلاء، وصيغ معرفية.
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="monthly downloads"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="GitHub stars"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="license"></a>
  </p>

  <h4>
    <a href="https://docmd.io">الموقع</a> &nbsp;·&nbsp;
    <a href="https://docs.docmd.io">التوثيق</a> &nbsp;·&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;·&nbsp;
    <a href="https://live.docmd.io">المحرّر المباشر</a> &nbsp;·&nbsp;
    <a href="https://github.com/docmd-io/docmd-skills">مهارات الوكلاء</a> &nbsp;·&nbsp;
    <a href="https://github.com/docmd-io/docmd/issues">المشكلات</a>
  </h4>

  <br/>

  <a href="https://docmd.io">
    <img width="820" alt="docmd documentation — light and dark mode preview" src="https://raw.githubusercontent.com/docmd-io/docmd/refs/heads/main/assets/docmd-cover-0.10.0.webp" />
  </a>

</div>

<div dir="rtl">

## البدء السريع

وجّه docmd إلى مجلد يحتوي على ملفات Markdown:

```bash
npx @docmd/core dev
```

افتح `http://127.0.0.1:3000`.

هذا كل شيء. يتم إنشاء التنقل تلقائيًا من بنية الملفات. لا حاجة إلى ملف إعداد أو frontmatter أو إطار عمل.

عندما تصبح جاهزًا للنشر:

```bash
npx @docmd/core build
```

ينتج docmd موقعًا ثابتًا يمكن نشره على Vercel وCloudflare Pages وNetlify وGitHub Pages وS3 وNGINX وCaddy أو أي استضافة ثابتة أخرى.

**يتطلب Node.js 20 أو أحدث.**

<details>
  <summary><b>التثبيت العام وDocker</b></summary>

<br/>

التثبيت العام:

```bash
npm install -g @docmd/core

# أو
pnpm add -g @docmd/core
```

ثم:

```bash
docmd dev
docmd build
```

أو التشغيل عبر Docker:

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

> ثبّت صورة Docker على إصدار محدد للحصول على بناءات إنتاج قابلة للتكرار.

</details>

## مصدر واحد. كل المخرجات.

docmd مُصرِّف توثيق مفتوح المصدر.

بدلًا من التعامل مع ملفات Markdown كمدخل لموقع فقط، يُصرِّف docmd المصدر نفسه إلى مخرجات للقرّاء ومحركات البحث ونماذج اللغة الكبيرة (LLMs) ووكلاء البرمجة وأنظمة المعرفة.

```text
Markdown
   │
   ▼
 docmd
   │
   ├── → Static documentation site
   ├── → Offline search index
   ├── → llms.txt / llms-full.txt
   ├── → Open Knowledge Format (OKF)
   ├── → Sitemap + SEO metadata
   ├── → robots.txt + Open Graph
   ├── → MCP interface for AI agents
   └── → AI Assistant context
```

شجرة مصدر واحدة. خط بناء واحد. لا حاجة لصيانة منظومتين منفصلتين للتوثيق ولمعرفة الذكاء الاصطناعي.

## لماذا docmd؟

لم يعد للتوثيق قارئ واحد فقط.

يحتاج الناس إلى موقع سريع وسهل التنقل. وتحتاج محركات البحث إلى بيانات وصفية منظمة. وتحتاج نماذج اللغة إلى سياق نظيف. ويحتاج وكلاء البرمجة إلى أدوات وبروتوكولات. وتحتاج أنظمة RAG إلى معرفة منظمة.

يبني docmd هذا كله معًا مع إبقاء Markdown في المركز.

<a href="https://docs.docmd.io/comparison/">
  <img width="800" alt="docmd comparison with other documentation tools" src="https://raw.githubusercontent.com/docmd-io/docmd/refs/heads/main/assets/docmd-comparison.webp" />
</a>
<br/>
<b>اطّلع على المقارنة الكاملة مع <a href="https://docs.docmd.io/comparison/">Docusaurus وMintlify وأدوات التوثيق الأخرى ←</a></b>

## المزايا

### بدون إعداد، وبداية فورية

وجّه docmd إلى أي مجلد Markdown وسيعمل. يتم إنشاء التنقل تلقائيًا من بنية الملفات — دون شيفرة نمطية أو frontmatter أو خط بناء للبدء.

### خفيف افتراضيًا، وسريع في كل مكان

ينتج docmd صفحات HTML ثابتة بأقل قدر من JavaScript الخام وتنقّل سريع بأسلوب SPA. البحث النصي الكامل دون اتصال، وخريطة الموقع، وعناوين canonical، وبيانات Open Graph، وغيرها من الأساسيات مضمّنة في المخرجات.

### جاهز للذكاء الاصطناعي والوكلاء

يتعامل docmd مع التوثيق المقروء آليًا كجزء من البناء، لا كمسار نشر منفصل.

* **مساعد الذكاء الاصطناعي** — محادثة مدعومة بـ RAG ومبنية على توثيقك
* **خادم MCP** — يتيح لوكلاء البرمجة المتوافقين البحث في توثيقك وقراءته والتحقق منه
* **`llms.txt` / `llms-full.txt`** — سياق توثيق كامل مقروء لنماذج اللغة
* **Open Knowledge Format (OKF)** — حزم معرفة منظمة لأنظمة الذكاء الاصطناعي وRAG
* **مهارات الوكلاء** — تعليمات قابلة لإعادة الاستخدام لنماذج اللغة ووكلاء البرمجة
* **النسخ كـ Markdown / نسخ السياق** — استخراج سياق نظيف مباشرة من المتصفح
* **البحث الدلالي** — استرجاع متجهي اختياري إلى جانب البحث بالكلمات المفتاحية المدمج

### مصمم للتوسّع

* دعم تعدد اللغات مع بحث ومخرجات مراعية للغة
* إصدارات متعددة للتوثيق
* مساحات عمل للمستودعات الأحادية (monorepos) والمشاريع المتعددة
* عرض OpenAPI 3.x لتوثيق واجهات البرمجة
* قوالب مدمجة، وCSS/JavaScript مخصص، ووضع فاتح/داكن

## مساعد الذكاء الاصطناعي وCloud Relay

يتضمن docmd مساعد ذكاء اصطناعي مدعومًا بـ RAG ومبنيًا على توثيقك.

يمكنك ربطه بخادمك الخاص أو بمزوّد ذكاء اصطناعي محلي. وإذا كان توثيقك منشورًا كموقع ثابت، فإن **docmd Cloud Relay** يوفّر الجسر المستضاف بدلًا من ذلك.

```text
Your documentation
        │
        ▼
 @docmd/plugin-ai
        │
        ▼
 docmd Cloud Relay
        │
        ▼
 Your AI provider
```

يرسل Cloud Relay طلبات الذكاء الاصطناعي بأمان إلى المزوّد الذي تختاره، فلا حاجة لإرسال بيانات اعتماد المزوّد إلى المتصفح، ولا حاجة لتشغيل خادم ذكاء اصطناعي خاص بك.

**Cloud Relay مجاني الاستخدام مع مفتاح مزوّد الذكاء الاصطناعي الخاص بك.**

* استخدم المزوّد والنموذج اللذين تريدهما
* أبقِ بيانات اعتماد المزوّد بعيدًا عن جهة العميل
* يعمل مع الاستضافة الثابتة
* لا خادم ذكاء اصطناعي لنشره أو صيانته
* رؤية لحجم الاستخدام وتحليلات لأسئلة القرّاء
* اربط عدة مشاريع توثيق من حساب واحد

**[إعداد Cloud Relay ←](https://cloud.docmd.io)** • [توثيق مساعد الذكاء الاصطناعي ←](https://docs.docmd.io/guides/ai/ai-assistant/)

> Cloud Relay مجاني. قد يفرض مزوّد الذكاء الاصطناعي الذي تختاره رسومًا منفصلة على استخدام النموذج.

## واجهة سطر الأوامر

```bash
docmd dev            # Start the local development server
docmd build          # Build for production
docmd serve          # Build once and serve the site in production
docmd live           # Start the browser-based Live Editor
docmd init           # Create a configuration file
docmd doctor         # Check configuration and plugin status
docmd validate       # Check internal documentation links
docmd migrate        # Migrate from Docusaurus, VitePress, MkDocs, or Starlight
docmd deploy         # Generate deployment configuration
docmd mcp            # Run the MCP server over stdio
docmd add <name>     # Install a plugin or template
docmd stop           # Stop running docmd dev and serve servers
```

**اطّلع على [أوامر CLI الكاملة ←](https://docs.docmd.io/reference/cli-commands/)**

الأمر `docmd serve` هو النظير الإنتاجي للأمر `docmd dev`: يبني الموقع مرة واحدة ويخدمه على منفذ ثابت (`127.0.0.1:3000` افتراضيًا)، مع نقطة `/healthz` ودون مراقب للتغييرات. إجراءات الإضافات عبر WebSocket وMCP عبر HTTP اختيارية من خلال كتلة الإعداد `serve`. وهو الأمر الافتراضي في صورة Docker. راجع [docmd serve ←](https://docs.docmd.io/deployment/docmd-serve/)

## الإضافات

بُني docmd حول نظام إضافات. تأتي إمكانات التوثيق الشائعة مع النواة، ويمكن تثبيت الإضافات الاختيارية عند الحاجة.

| الإضافة     |  الحالة  | الوصف                                                                 |
| ----------- | :------: | --------------------------------------------------------------------- |
| `ai`        | أساسية | مساعد ذكاء اصطناعي مدعوم بـ RAG مع BYOK ومزوّدين محليين وCloud Relay |
| `search`    | أساسية | بحث بالكلمات المفتاحية دون اتصال مع بحث دلالي اختياري                 |
| `seo`       | أساسية | بيانات SEO وOpen Graph الوصفية                                        |
| `sitemap`   | أساسية | ينشئ `sitemap.xml`                                                    |
| `git`       | أساسية | سجل Git وبيانات آخر تحديث                                             |
| `analytics` | أساسية | تكامل خفيف مع التحليلات                                            |
| `llms`      | أساسية | ينشئ `llms.txt` و`llms-full.txt`                                      |
| `okf`       | أساسية | حزم Open Knowledge Format                                             |
| `mermaid`   | أساسية | عرض مخططات Mermaid                                                    |
| `openapi`   | أساسية | عارض توثيق OpenAPI 3.x                                                |
| `pwa`       | اختيارية | تطبيق ويب تقدمي (PWA) وتنقّل دون اتصال                                |
| `threads`   | اختيارية | نقاشات توثيق داخل الصفحة *(بواسطة @svallory)*                         |
| `math`      | اختيارية | عرض KaTeX / LaTeX                                                     |

تثبيت إضافة اختيارية:

```bash
docmd add <plugin-name>
```

**ابنِ إضافتك الخاصة: [دليل تطوير الإضافات ←](https://docs.docmd.io/development/building-plugins/)**

## الإعداد

الإعداد اختياري.

أضف `docmd.config.json` أو `docmd.config.ts` أو `docmd.config.js` في جذر مشروعك عندما تحتاج إلى تحكم أكبر:

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

يمكن استخدام إعدادات TypeScript وJavaScript عندما تكون هناك حاجة إلى قيم ديناميكية.

**[مرجع الإعداد ←](https://docs.docmd.io/configuration/overview)**

## واجهة البرمجة

استخدم docmd من سكربتات Node.js وخطوط CI وأنظمة البناء المخصصة.

```javascript
import { build } from '@docmd/core';

// Build documentation programmatically.
await build('./docmd.config.json', { isDev: false });
```

يتم دعم CommonJS وESM.

**[مرجع Node API ←](https://docs.docmd.io/development/node-api-reference/)**

## الترحيل

لا يلزم أن يبدأ توثيقك الحالي من الصفر.

```bash
docmd migrate
```

تتوفر أدوات الترحيل لأطر التوثيق المدعومة، ومنها Docusaurus وVitePress وMkDocs وStarlight.

**[توثيق الترحيل ←](https://docs.docmd.io)**

## المصدر المفتوح

توثيقك هو القلب الفكري لمشروعك. مكانه ملفات Markdown عادية داخل مستودع Git — قابلة للنقل، ومُتحكَّم في إصداراتها، وقابلة للتدقيق.

**مُصرِّف docmd والإضافات الأساسية الرسمية مرخّصة بموجب MIT وستبقى مجانية الاستخدام، دون أي ميزات في المُصرِّف خلف جدار دفع.**

يمكن استضافة التوثيق الناتج في أي مكان، ولا يتطلب بنية تحتية مستضافة من docmd.

## المجتمع

* **التوثيق** ← [docs.docmd.io](https://docs.docmd.io)
* **الأسئلة والأفكار** ← [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **الأخطاء وطلبات الميزات** ← [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **المساهمة** ← [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **خارطة الطريق** ← [GitHub Discussions](https://github.com/orgs/docmd-io/discussions/2)

## ادعم docmd

إذا كان docmd مفيدًا لك:

* امنح المستودع نجمة ⭐
* شاركه مع من يبني توثيقًا
* افتح مشكلات، أو ساهم بإصلاحات، أو ابنِ إضافة
* [ادعم التطوير على GitHub](https://github.com/sponsors/docmd-io)

## الترخيص

رخصة MIT. راجع [LICENSE](LICENSE) للتفاصيل.

</div>
