# 梦境数据库

这个目录是网站自己的梦境数据库。核心是一条对应关系：

> **意象或情节 → 可以点回去核对的原文或研究**

访客写下“梦里被蛇追，躲进一间小时候住过的房子”，系统先认出 *蛇、被追赶、躲藏、小时候的家、房子*，再列出数据库里标了这些意象的原文。某个意象找不到出处，就写“暂无对应”，不编。

## 目录

| 路径 | 内容 | 谁来改 |
|---|---|---|
| `raw/` | 原始资料快照，例如维基文库固定修订版的 wikitext | 导入新资料时放进来，之后不改 |
| `passages/*.jsonl` | 原文条目，一行一条，只有原文和位置 | 由 `scripts/db/import-*.mjs` 生成，**不要手改** |
| `motifs.yaml` | 意象词表：显示名、中英文输入匹配词、给古籍打标签用的字 | 人工维护 |
| `vocab/*.json` | 扩充词表：认出访客写的长尾说法（cobra、asphyxiate、喜鹊……），构建时并入 `en_more` / `zh_more`，格式见 `scripts/db/load-motifs.mjs` | `wordnet-en.json` 由 `scripts/db/import-wordnet.mjs` 按 `vocab/wordnet-anchors.yaml` 生成（许可声明见 `vocab/LICENSE-wordnet.txt`）；`curated-*.json`（同义词、口语、拼错）和 `zh-titles.json` 人工维护 |
| `annotations/*.yaml` | 人工补充：释义、标签修正、吉凶修正、展示限制、校勘备注 | 人工维护 |
| `examples/*.yaml` | 检索样例：同一情节的不同说法，以及应认出的意象 | 人工维护，单独统计 |
| `taxonomy/das2025.json` | Reddit 梦境研究的 22 个主题、217 个话题，以及话题与意象的自动对应 | 由 `scripts/db/import-das2025.mjs` 生成 |
| `packs/dreambank/` | DreamBank 梦境报告资料包，**CC BY-NC-SA 4.0，禁止商用**，有自己的 LICENSE | 由 `scripts/db/import-dreambank.mjs` 生成 |
| `../src/data/sources.yaml` | 出处登记表，和网站共用 | 每加一种资料就登记一条 |

构建产物 `src/generated/dream-db.json`（主库）和 `src/generated/dreambank-pack.json`（非商业资料包）不进 git，每次构建时重新生成。构建时设置 `DREAMBANK=0`，就不会生成资料包。

### 三种条目

| kind | 来源 | 意象标签 | 吉凶 |
|---|---|---|---|
| `omen` | 解梦书条目，如《周公解梦》 | 构建时按 `lzh` 字自动打，人工在 annotations 修正 | 有 |
| `text` | 哲学或理论原文，如《庄子》、弗洛伊德 | 导入时人工指定 | 无 |
| `report` | 真实梦境报告（DreamBank 资料包） | 用与访客输入相同的规则自动识别 | 无 |

## 命令

```bash
npm run db:build      # 校验 + 生成 + 覆盖率报告
npm run db:test       # 跑检索样例
npm run db:search -- "I was chased by a snake"   # 在命令行里试一个梦
```

`npm run build` 会先构建数据库：任何校验错误都会让网站构建失败。

## 一条原文条目

`passages/zhougong.jsonl` 里的一行：

```json
{"id":"zg-25-015","source":"zhougong-ws","section":25,"section_title":"龍蛇禽獸等類","n":15,"lang":"lzh-Hant","text":"蛇入懷中生貴子","text_hans":"蛇入怀中生贵子"}
```

- `id`：`zg-类号-条号`，与固定修订版一一对应，发布后不改。
- `source`：必须是 `src/data/sources.yaml` 里登记过的 id，其中写明版本、链接和版权状态。
- `text`：原样保存的原文；`text_hans`：OpenCC 转出的简体，外加少数异体字修正。

构建时自动补上：

- **梦象 / 断语**：按“主”“者”拆开，例如“蛇入懷中 / 生貴子”。没有这两个字时，按前 4 字和其余部分拆。
- **意象标签**：只在“梦象”部分里找 `motifs.yaml` 的 `lzh` 字，所以“狂風大雨人死亡”不会被标成“死亡”。
- **吉凶倾向**：从断语判断 good / bad / mixed / neutral。规则会把“百憂去”“疾病除”这类“坏事消散”算作好兆头，把“官事”“官訟”算作坏兆头。
- **内容提示**和**展示级别**，见下文。

每条的 `review` 字段标明核对到哪一步：

| review | 含义 |
|---|---|
| `auto` | 只有程序结果（意象标签、吉凶） |
| `draft` | 编者写了释义初稿；或复核时认为读法存疑、需要人来定（这种情况 `note` 里有“待定”） |
| `checked` | 另一位编者独立复核过，发现的错误已经改正 |
| `reviewed` | 网站作者本人确认 |

同一条目分散在几个文件里、状态又不一致时，按较低的一级算。

## 内容提示与展示规则

民间解梦书里有不少吓人或有害的断语。构建时会自动打上以下提示：

| 提示 | 触发 | 展示 |
|---|---|---|
| `self-harm` / `self-injury` | 自殺、自傷等 | **hidden**：任何页面、任何解读都不出现 |
| `death-omen` | 断语里有死、亡、喪 | caution |
| `illness-omen` | 断语里有病、疾（“病除”除外） | caution |
| `violence` | 梦象里有殺、砍、打等 | caution |
| `sexual` / `infidelity-omen` | 交接、私情、奸等 | caution |

前端必须遵守：

- `hidden` 永不展示。
- `caution` 不进第一屏解读，也不进分享卡；只在“查看原文”里出现，并附上说明。
- 不把任何断语说成对真实亲人的预言。比如“齒自落者父母凶”，要写成“旧书里这样说”，而不是“你的父母会出事”。

人工也可以在 `annotations/` 里用 `display` 改展示级别；改了就以人工为准。

哲学和理论文本（`kind: text`）不判断吉凶，只检查自杀、性和暴力内容。命中的条目标为 caution，例如《庄子·列御寇》里缓自杀后托梦的段落。

DreamBank 报告在导入时就排除了露骨性内容、性侵、自杀自伤和侮辱性词语。剩下的报告里，涉及暴力、死亡或可能是跳桥的，会标上 `violence`、`death`、`self-harm-risk`。页面应优先展示没有这些标记的报告。

## 资料来源（核对日期 2026-12-01）

| 资料 | 状态 | 版权与限制 | 用途 |
|---|---|---|---|
| 《周公解梦》，维基文库 oldid=1754751 | **已导入 988 条，27 类**；984 条可展示条目都有英文与白话释义初稿 | 公有领域。维基文库未注明底本，所以标为“底本不明”。另用一个独立项目的解析结果对照，条目和顺序完全一致，但没有导入它的数据 | 古籍主干 |
| 《庄子》，维基文库各篇 2023-10-29 固定修订版 | **已导入 13 段**：9 篇里全部 30 个“夢”字所在的段落，附本站自译的英文与白话 | 公有领域；与 Kanripo KR5c0126 对校，异文写在备注里 | 哲学解读 |
| 弗洛伊德《梦的解析》，Brill 1913 英译（第三版的授权译本，古登堡计划 66048） | **已导入 152 段**：谈到具体梦境内容的段落，覆盖 98 个意象。113 段是弗洛伊德本人的观点，39 段是他转述别人的说法（Scherner、Stekel 等，条目里注明）。全部逐字核对，附英文概括和本站自译的中文 | 公有领域；全文快照存于 `raw/freud/` | 精神分析的历史观点 |
| Das 等（2025），*EPJ Data Science*：44,213 条 Reddit 梦境报告，22 个主题、217 个话题 | **已导入汇总数据**：figshare v3（CC BY 4.0）；按话题名自动对应到意象，每个意象附报告数最多的 3 个话题。另据该研究补了 8 个意象（害怕、平静、喘不过气、声音、奔跑、变大变小、旁观自己、影视游戏） | 数据只有话题和计数，不含 Reddit 原帖 | “这个意象在网上的梦里有多常见” |
| DreamBank（dreambank.net，两万多份梦境报告） | **已做成非商业资料包**：509 篇成年人英文报告，覆盖全部 131 个意象 | 官网写明 CC BY-NC-SA 4.0，禁止商用。资料包单独存放，有自己的 LICENSE；`DREAMBANK=0` 可整包去掉 | “别人也梦到过” |
| 英文老解梦书：*The Golden Wheel Dream-Book*（1862）、*The Witches' Dream Book*（1885）、*Fortunes and Dreams*（1917） | 待导入；古登堡计划 60045、53879、54774 已核对 | 1931 年前出版，属美国公有领域。原文吓人的断语多，需挑选并改写语气 | 面向英文访客的“梦见 X 是 Y” |
| 敦煌写本《新集周公解梦书》（法国国家图书馆 Pelliot chinois 3908） | **暂时无法导入** | 写本属公有领域，但网上找不到可用的录文：已有校录都在近人论著里，受版权保护；Gallica 对脚本访问返回 Cloudflare 拦截。要导入只能对照影像自己录文 | 古籍扩充，对照同一意象在不同版本里的说法 |
| 《梦林玄解》（明，题陈士元撰、何栋如辑） | **暂时无法导入** | 维基文库只录了序和卷首两页；Kanripo、GitHub 上没有全文。需要找扫描本自己录文 | 同上 |
| GitHub 上其他解梦项目 | 不使用其数据 | bobhuang1/ZhouGongDreamDictionary 是 GPL-3.0；wang-er-1-2003/zhougong-dreams-engine 的“现代解梦库”9,467 条来自网络转载，版权不明 | 只用来交叉核对 |

## 新增一种资料

1. 确认版权：公有领域或许可允许再发布。在 `src/data/sources.yaml` 登记版本、链接和许可。
2. 把原始快照放进 `raw/`。
3. 写一个 `scripts/db/import-<名字>.mjs`，输出 `passages/<名字>.jsonl`。id 前缀要唯一，条目要带出处和位置。
4. 运行 `npm run db:build`。看覆盖率报告里“从未命中的古籍标签词”，补充 `motifs.yaml` 里的 `lzh` 字。
5. 运行 `npm run db:test`。改了词表，就补几条检索样例。

## 两种解读模式（规划）

**模式一：不接 AI（默认）**

全部在访客的浏览器里完成，梦不离开手机，不花钱。

1. 识别意象。访客可以删掉或加上意象。
2. 展示卡片：
   - 古籍原文和释义，标明“民间解梦书 · 非科学”；
   - 对应意象的庄子、弗洛伊德、研究详情页；
   - 一两个追问。
3. 访客补充细节后，重新匹配。

**模式二：AI 解读（访客自己打开）**

- **打开前先显示安全提示，访客勾选同意后才启用。** 草稿如下，上线前要核对求助热线：

  > Before you turn on AI readings: your dream will be sent to our server and to an AI model running on Cloudflare to write this reading. We don't store it, and Cloudflare says it doesn't use what you send to train models. AI can get things wrong. Readings are for reflection and fun, not medical, psychological or life advice. If your dream is about wanting to hurt yourself, or someone hurting you, please talk to someone you trust or a crisis line (US: call or text 988 · UK & Ireland: Samaritans 116 123).

- **危机词先在本地检查。** 命中就不发给 AI，直接显示求助信息。
- **AI 只能引用数据库里检索到的条目。** 它返回条目 id，页面按 id 显示原文和出处；不存在的 id 直接丢掉，所以 AI 编不出假引文。
- **免费方案：** Cloudflare Workers AI 每天 10,000 Neurons 的免费额度，跑开源模型。需要网站作者自己注册 Cloudflare 账号。
  - 后端限速、限制输入长度、不记录正文。
  - 额度用完自动回到模式一。
