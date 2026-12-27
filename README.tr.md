<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <b>TR</b> &nbsp;|&nbsp; <a href="./README.ar.md">العربية</a>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p>
    <b>İnsanlar ve yapay zeka ajanları için dokümantasyon.</b><br/>
    Tek kaynaktan statik dokümantasyon, çevrimdışı vektör arama,<br/>
    <code>llms.txt</code>, OKF grafikleri ve yerel IDE MCP sunucusu üreten açık kaynak Markdown derleyicisi.
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm sürümü"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="aylık indirme"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="GitHub yıldızları"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="MIT lisansı"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">Web Sitesi</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">Dokümantasyon</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">Canlı Editör</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">Blog</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">Tartışmalar</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="docmd dokümantasyon önizlemesi" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

## Hızlı Başlangıç

Markdown dosyalarının bulunduğu herhangi bir dizinde `docmd` çalıştırın (**Node.js 20+** gerekir):

```bash
npx @docmd/core dev
```

`http://127.0.0.1:3000` adresini açın. Rotalar, gezinme, arama ve meta veriler doğrudan klasör yapınızdan çıkarılır.

Üretim için derleyin:

```bash
npx @docmd/core build
```

Statik çıktıyı Cloudflare Pages, Vercel, Netlify, GitHub Pages, S3, NGINX, Caddy, Docker veya çevrimdışı `file://` ortamlarına (`docmd build --offline`) dağıtın.

### Kurulumu Yapay Zeka Ajanınıza Bırakın

`@docmd/core` kurmadan önce bile tek komutla resmi `docmd` yeteneklerini yükleyin ve kodlama ajanınızı başlatın:

```bash
npx docmd-skills --claude
```

Ön tanımlı ajan bayrakları (hem `npx docmd-skills` hem `npx @docmd/core` ile çalışır):

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

Başlangıç görevi verin (`npx docmd-skills --codex "Set up docs"`) veya boş bir oturum için `--raw` kullanın. Başka bir ajan mı kullanıyorsunuz? `npx docmd-skills` (`.agents/skills` dizinini otomatik algılar) veya `npx docmd-skills <target-dir>` çalıştırın.

<details>
  <summary><b>Genel kurulum ve Docker</b></summary>

<br/>

Genel olarak kurun:

```bash
npm install -g @docmd/core
# veya: pnpm add -g @docmd/core
```

Docker ile çalıştırın (`/healthz` uç noktasıyla varsayılan giriş komutu `docmd serve`):

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

## Tek Kaynak. Her Yüzey.

Tek bir Markdown ağacını düzenleyerek hem insanlar hem makineler için tüm bilgi yüzeylerini tek derlemede oluşturun:

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

**[Diğer dokümantasyon araçlarıyla ayrıntılı karşılaştırmayı okuyun →](https://docs.docmd.io/comparison/)**

## Yetenekler

* **0 KB istemci framework JS:** SPA geçişli statik HTML çıktısı, `.docmd/` önbelleğiyle 50 ms altı artımlı derlemeler ve değiştirilebilir JavaScript (`@docmd/engine-js`), yerel Rust (`@docmd/engine-rust`) veya Python (`@docmd/engine-python`) Markdown motorları.
* **Minimal Default UI ve genişletilebilir şablonlar:** Yalın Default UI yanında Classic ve Summer şablonları, değiştirilebilir renk paletleri ve beş sayfa düzeni (`doc`, `reference`, `article`, `landing`, `blank`) sunar. Şablonlar standart npm paketi sözleşmesini izler, böylece kendi şablonlarınızı geliştirip yayınlayabilirsiniz.
* **20 yerleşik Markdown konteyneri:** Callout'lar (VitePress ve Docusaurus takma adlarıyla), kod grupları, diff'ler, dosya ağaçları, API parametreleri, renk blokları, önizleme karoları, sekmeler, adımlar, Mermaid diyagramları, RSS/Atom beslemeli blog dizinleri ve etkileşimli OpenAPI 3.x API Konsolu.
* **Gizli çevrimdışı arama ve yerel yapay zeka yığını:** Tarayıcı içinde hibrit BM25 + Int8 vektör arama (`3.2 KB` istemci), `llms.txt` ve `llms-full.txt` akışları, Open Knowledge Format (OKF) YAML grafikleri, yerel stdio ve HTTP MCP sunucusu (`search_docs`, `read_doc`, `list_docs`, `validate_docs`, `get_llms_context`) ve `docmd skills`.
* **Ölçek ve çevrimdışı dağıtım için tasarlandı:** Gruplu değiştiricili çoklu proje çalışma alanları, etiketli sürümleme, RTL ve eksik sayfa yedeklemeli i18n, bağımsız `file://` derlemeleri (`--offline`) ve `lite-audit` destekli `docmd doctor` denetimi.

**[Şablonları ve şablon geliştirmeyi keşfedin →](https://docs.docmd.io/development/building-templates/)**

## CLI

| Komut | Açıklama |
| :--- | :--- |
| `docmd dev` | Canlı yenilemeli yerel geliştirme sunucusunu başlatır |
| `docmd build` | Statik siteyi, arama dizinini ve yapay zeka yüzeylerini derler |
| `docmd serve` | Bir kez derler ve `/healthz`, opsiyonel HTTP MCP ve aksiyonlarla üretimde sunar |
| `docmd doctor` | Yapılandırma, kırık bağlantılar, varlıklar, sızan gizli anahtarlar ve güvenliği denetler (`--fix`) |
| `docmd skills` | Resmi yapay zeka kodlama ajanı yeteneklerini kurar veya yönetir |
| `docmd live` | Tarayıcı tabanlı Canlı Editörü başlatır |
| `docmd mcp` | Model Context Protocol sunucusunu yerel stdio üzerinden çalıştırır |
| `docmd migrate` | Desteklenen 20 dokümantasyon platformundan geçiş yapar (`--auto`, `--dry-run`) |
| `docmd deploy` | Cloudflare, Vercel, Netlify, GitHub Pages, Docker, NGINX veya Caddy şablonları üretir |
| `docmd add / remove` | Eklenti ve şablon kurar veya kaldırır |
| `docmd init / validate / stop` | Yapılandırma oluşturur, bağlantıları doğrular veya arka plan sunucularını durdurur |

**[Tüm CLI komutlarını görüntüleyin →](https://docs.docmd.io/reference/cli-commands/)**

## Eklentiler

Çekirdek eklentiler yerleşiktir; opsiyonel eklentiler `docmd add <name>` ile isteğe bağlı kurulur.

| Eklenti | Seviye | Amaç |
| :--- | :---: | :--- |
| `search` | Core | Çevrimdışı BM25 ve Int8 anlamsal vektör arama |
| `ai` | Core | Yerel Ollama, özel sunucu veya Cloud Relay ile kaynaklı RAG asistanı |
| `openapi` | Core | OpenAPI 3.x referans sayfaları ve etkileşimli API Konsolu |
| `mermaid` | Core | Sıfır ek yüklü tembel yüklemeli diyagram çizimi |
| `llms` / `okf` | Core | `llms.txt`, `llms-full.txt` ve Open Knowledge Format paketleri |
| `seo` / `sitemap` / `analytics` | Core | Open Graph, kanonik URL'ler, `sitemap.xml` ve 8 analitik sağlayıcısı |
| `git` | Core | Commit geçmişi, katkıda bulunanlar ve son güncelleme zamanları |
| `playground` | Optional | Tarayıcı içi etkileşimli kod deneme alanları |
| `mdx` | Optional | Markdown içinde statik derlenen JSX konteyner sözdizimi |
| `math` | Optional | KaTeX ve LaTeX matematiksel dizgi |
| `pwa` | Optional | Progressive Web App manifesti ve çevrimdışı service worker |
| `threads` | Optional | Dokümantasyon içi satır içi tartışmalar *(@svallory tarafından)* |

**[Kendi eklentinizi geliştirin →](https://docs.docmd.io/development/building-plugins/)**

## Yapay Zeka Asistanı ve Cloud Relay

Yerleşik RAG asistanı yanıtlarını doğrudan dokümantasyonunuza dayandırır ve tam bölümleri kaynak gösterir. Yerel bir Ollama örneğine ya da kendi sunucunuza bağlayın veya API anahtarlarını tarayıcıda açığa çıkarmadan statik barındırmada şifreli BYOK akışı için **Cloud Relay** kullanın:

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

Cloud Relay kendi sağlayıcı anahtarınızla ücretsizdir; model kullanımı doğrudan seçtiğiniz yapay zeka sağlayıcısı tarafından faturalandırılır.

**[Cloud Relay kurulumu →](https://cloud.docmd.io)** &nbsp;•&nbsp; **[Yapay Zeka Asistanı dokümantasyonunu okuyun →](https://docs.docmd.io/plugins/ai/)**

## Geçiş (Migration)

Markdown dosyalarınızı, statik varlıklarınızı ve URL yapınızı koruyarak **desteklenen 20 platformdan** herhangi birinden mevcut sitenizi taşıyın:

```bash
# Geçerli dizindeki platformu otomatik algıla
npx @docmd/core migrate --auto

# Veya platform bayrağını açıkça belirt (önizleme için --dry-run ekle)
npx @docmd/core migrate --<platform>
```

Desteklenen bayraklar: `--docusaurus`, `--mintlify`, `--mkdocs`, `--vitepress`, `--starlight`, `--gitbook`, `--nextra`, `--fumadocs`, `--vocs`, `--rspress`, `--docsify`, `--mdbook`, `--hugo`, `--readme`, `--fern`, `--redocly`, `--vuepress`, `--docus`, `--jekyll`, `--github-wiki`.

**[Geçiş rehberini okuyun →](https://docs.docmd.io/migration/overview/)**

## Yapılandırma ve API

Yapılandırma isteğe bağlıdır. Özel gezinme, şablonlar, çalışma alanları, sürümler veya diller gerektiğinde `docmd.config.json` (veya `.ts` / `.js`) ekleyin:

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

Node.js betiklerinde veya CI hatlarında programatik API'yi kullanın (ESM ve CommonJS):

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

**[Yapılandırma referansı →](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[Node API referansı →](https://docs.docmd.io/development/node-api-reference/)**

## Sponsorlar

`docmd` MIT lisanslıdır ve bağımsız olarak sürdürülür. Derleyici, resmi eklentiler ve bağımsız mikro kütüphaneler (`lite-template`, `lite-matter`, `lite-hl`, `lite-mdx`, `lite-audit`, `embed-lite`, `aiplug`) ödeme duvarı olmadan açık kaynaktır.

Ekibiniz `docmd` kullanıyorsa [GitHub üzerinden geliştirmeye sponsor olmayı](https://github.com/sponsors/docmd-io) düşünebilirsiniz. Sponsorlar burada ve [docmd.io](https://docmd.io) adresinde listelenir.

## Topluluk

* **Dokümantasyon:** [docs.docmd.io](https://docs.docmd.io)
* **Tartışmalar:** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **Sorunlar:** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **Katkıda Bulunma:** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **Güvenlik:** [SECURITY.md](.github/SECURITY.md)

## Lisans

MIT Lisansı. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
