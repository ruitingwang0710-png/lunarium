# 梦象考 · 梦境意象的出处、证据与自问

一个以中文为主的梦境意象查阅小站。它把三种视角放在一起对照：

- **《庄子》**：哲学文本，从“庄周梦蝶”等有直接出处的段落切入；
- **弗洛伊德《梦的解析》**（*Die Traumdeutung*，1899 年 11 月出版，扉页印 1900）：历史理论；
- **现代梦研究**：同行评议的问卷、实验与综述。

每个意象页回答四个问题：它在哪里出现过、各来源具体说了什么、哪些有直接证据哪些是诠释或假设、我可以问自己什么。
每句话都带一个性质标签（原文 / 作者观点 / 后世诠释 / 研究发现 / 理论假说 / 本站联想），不用统一的“可信度分数”互相比较。

本站**不做**吉凶预测，不提供“X 象征 Y”的通用对照表，也不对访客的心理状况下判断。

## 功能

- 首页：搜索、浏览意象（无 JavaScript 时仍可浏览全部意象）。
- 意象页：出处速览、按视角分列的引文与研究、证据边界、反思问题。
- “写下一个梦”：在浏览器本地按关键词匹配意象，访客可以自行勾选或取消，然后看到对应的反思问题。
  文字**不保存、不上传**，页面上没有统计脚本；发布版用 CSP `connect-src 'none'` 禁止页面发起任何网络连接，刷新后文字清空。
- 参考文献页：全部出处，附版本、DOI、开放获取状态、版权说明和反向索引。
- 方法页：检索范围、纳入标准、标签含义、版权说明。
- **英文写梦页 `/dream/`**（站名 Lunarium，给 Instagram 链接打开用）：
  - 写下梦后，页面先认出意象，再给出几张卡片：做梦那晚的月相与月亮星座（可选太阳星座）、老解梦书的说法、《庄子》、弗洛伊德、Reddit 梦境研究的统计和一篇真实梦境报告，最后是几个追问。
  - 可以删减或补充意象，选择当时的感受、补一句细节后重新解读，还能生成一张快拍尺寸的分享卡。分享卡只显示意象和天象，不含访客写的文字。
  - 一切都在手机上计算。天象算法见 `src/lib/sky.js`，用 `npm run test:sky` 对照 astronomy-engine 检查精度。
  - 页面打开时一次性下载全部数据。梦境文字不保存；默认不发起任何网络请求，只有访客勾选 AI 选项时，才经 `worker/` 发给 Google Gemini 认意象（见 [db/README.md](db/README.md) 的模式二）。
  - 梦境记录（访客自己点 “Save to my dream log” 才存）：只把醒来的日期和意象 id 存在访客手机浏览器的 localStorage 里，不存梦的原文、补充的细节、心情和星座，也不上传。记录页只做计数（哪些意象出现不止一次、那几晚月亮是否过半亮），不下结论。逻辑在 `src/lib/dream-log.js`，用 `npm run test:log` 测试。
  - 和其他解梦 App 的对比见 [research/competitors.md](research/competitors.md)。
  - 梦里提到自伤或被伤害时，不出解读，先显示求助热线。
  - Instagram 账号的简介、快拍精选草稿和口吻调研见 [research/instagram.md](research/instagram.md)。
  - 头像、快拍精选封面、精选里的快拍和帖子图片用 `npm run ig:render` 生成（需要本机装有 Google Chrome，并先运行过 `npm run db:build`），输出到 `marketing/instagram/`，配文和发布说明见该目录的 README。

## 本地运行

需要 Node.js ≥ 22.23.4（Astro 7 的要求）。

```bash
npm ci
```

```bash
npm run dev
```

然后打开 <http://localhost:4321/>。

## 构建与检查

```bash
npm run build
```

构建产物在 `dist/`，是纯静态文件。内容文件不符合 schema（缺字段、引用了不存在的出处、非“本站联想”的条目没有出处）时，构建会直接失败并指出是哪个文件、哪一条。

```bash
npm run preview
```

在本地预览构建结果（含生产环境的 CSP）。

```bash
npm run check:links
```

检查 `dist/` 中所有站内链接与锚点，并逐个请求站外引用链接。加 `-- --internal-only` 只查站内（CI 用）。
部分出版社会拒绝脚本访问（返回 403），脚本会把它们列为“需人工确认”，不算失败。

## 目录结构

```
src/
  content/symbols/*.md     每个意象一个文件（_template.md 是模板，不会被构建）
  data/sources.yaml        全部出处（原文、译本、论文），条目里用 id 引用
  content.config.ts        内容 schema：字段、标签、校验规则
  pages/                   首页、意象页、写梦页、方法页、参考文献页
  components/Claim.astro   单条主张（标签 + 引文 + 说明 + 出处）
  lib/labels.ts            标签与视角的显示文字
research/                  检索记录：检索范围、纳入标准、核对笔记
scripts/check-links.mjs    链接检查
.github/workflows/deploy.yml  GitHub Pages 构建与发布
```

## 贡献内容

请先读 [CONTRIBUTING.md](CONTRIBUTING.md)。简要流程：

1. 在 `src/data/sources.yaml` 里为新出处加一条，写清版本或 DOI、链接、版权状态；
2. 复制 `src/content/symbols/_template.md`，按模板填写；
3. 运行 `npm run build` 和 `npm run check:links`，确保通过；
4. 提交 Pull Request，在说明里写明你核对过的原文或论文。

找不到出处的视角，请把 `status` 设为 `none` 并在 `gap` 里写明查过哪里，不要为了凑齐三栏编写解释。

## 部署

### GitHub Pages（默认）

1. 推送到 GitHub 的 `main` 分支；
2. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**；
3. `.github/workflows/deploy.yml` 会自动构建并发布。工作流通过 `actions/configure-pages` 取得站点地址和子路径（如 `/repo-name`），以 `SITE_URL`、`BASE_PATH` 传给构建，所以仓库改名或绑定自定义域名都不需要改代码。

Pull Request 只构建和检查站内链接，不发布。

### 其他静态托管

`npm run build` 后把 `dist/` 上传即可。如果部署在子路径下，构建时设置同样的环境变量：

```bash
SITE_URL=https://example.com BASE_PATH=/dreams npm run build
```

## 许可证

本仓库里不同部分的使用权限不同：

| 内容 | 许可 |
| --- | --- |
| 代码（`src/`、`scripts/` 中的程序、样式、脚本、配置） | [MIT](LICENSE) |
| 本站原创文字（条目说明、自译、释义、意象词表、反思问题、方法说明） | [CC BY 4.0](CONTENT-LICENSE.md) |
| 《庄子》原文、郭象注、成玄英疏、《周公解梦》原文 | 公有领域；标点和分段参照所注明的在线版本 |
| 弗洛伊德德文原著（1939 年去世，著作在多数法域已进入公有领域）、Brill 1913 英译 | 公有领域 |
| `db/raw/das2025/`：Das 等（2025）的话题汇总数据 | CC BY 4.0，署名见该目录 README |
| `db/packs/dreambank/`：DreamBank 梦境报告资料包 | **CC BY-NC-SA 4.0，禁止商用**，见该目录 LICENSE |
| 学术论文 | 版权归作者或出版方。本站只引用书目信息和自写的摘要，不转载正文、图表 |

> 网站若要用于商业用途（广告、收费等），构建时设置 `DREAMBANK=0`，DreamBank 资料包就不会进入网站。

本站**不转载**任何受版权保护的中文或英文译本（例如《梦的解析》的现行中译本、Strachey 英译标准版）。引文旁的中文释义均为本站自译或转述。
详细说明见方法页的“版权”一节，以及 [CONTENT-LICENSE.md](CONTENT-LICENSE.md)。
