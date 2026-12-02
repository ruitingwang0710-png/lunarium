# DreamBank 资料包的许可

本目录 `reports.jsonl` 里的梦境报告来自 **DreamBank**（<https://www.dreambank.net/>），
由 Adam Schneider 与 G. William Domhoff（加州大学圣克鲁兹分校心理学系）整理。
DreamBank 声明其全部数据采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)：
须署名，**禁止商用**，改编后须以相同许可发布。

因此本目录（报告原文，以及本站为它们加的意象标签和挑选结果）整体以 **CC BY-NC-SA 4.0** 发布，
不适用仓库其余部分的 MIT 或 CC BY 4.0。

- 报告原文除合并多余空白外未作改动。数据取自 mattbierner/DreamScrape 按系列整理的抓取结果；
  2026-12-01 抽查 6 篇，在 DreamBank 官网检索中都找到同一编号的报告。
- 挑选规则见 `scripts/db/import-dreambank.mjs`：只用成年人的英文系列，排除露骨性内容、
  性侵、自杀自伤与侮辱性词语，每个意象最多 5 篇。
- 网站若要用于商业用途，构建时设置环境变量 `DREAMBANK=0`，整个资料包都不会进入网站。

署名示例：Dream reports from DreamBank (dreambank.net), Adam Schneider & G. William Domhoff, CC BY-NC-SA 4.0.
