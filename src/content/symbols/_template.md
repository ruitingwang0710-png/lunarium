---
# 新增意象：复制本文件，改名为英文小写短横线形式（如 being-late.md），文件名就是网址。
# 以下划线开头的文件不会被构建。字段说明见 CONTRIBUTING.md。
title: 意象名
order: 100 # 首页排序，数字小的在前
aliases: [别名一, 别名二] # 首页搜索与页面展示
match: [梦境文字里会出现的词, 尽量具体, 避免单字误判] # “写下一个梦”页面的自动匹配
summary: 一句话说明这个意象在三种视角里的情况。不要写“象征什么”。
perspectives:
  zhuangzi:
    status: none # direct（直接出处）/ related（间接相关）/ none（暂无对应）
    summary: 速览表里的一句话。
    gap: 查过哪些篇目、为什么没有对应文本。status 为 none 或 related 时请填写。
    items: []
  freud:
    status: direct
    summary: 速览表里的一句话。
    items:
      - kind: text # text 原文 / author 作者观点 / commentary 后世诠释 / finding 研究发现 / theory 理论假说 / site 本站联想
        heading: 小标题（可选）
        quote:
          text: 原文短引，一两句即可。
          lang: de # lzh 文言 / de 德语 / en 英语
          gloss: 本站自译或释义（不要贴受版权保护的现成译文）。
        body: 用中文说明这条出处具体说了什么。
        sources:
          - id: sources.yaml 里的 id
            loc: 章节、页码或篇名
  research:
    status: direct
    summary: 速览表里的一句话。
    items:
      - kind: finding
        heading: 研究名或问题
        body: 研究观察到了什么（给出具体数字）。
        sample: 样本是谁、多少人、哪里、什么方法。
        limits: 这项研究能说明什么，不能说明什么（例如不能用来解释某一个人的某一个梦）。
        sources:
          - id: 某篇论文的 id
            loc: 表 1
evidence:
  direct: [有直接文本或数据支持的内容]
  interpretive: [属于诠释的内容]
  speculative: [属于假说或本站联想的内容]
  missing: [查无出处或研究的方面]
questions:
  - 帮访客回到梦里具体情境的问题，不要暗示答案。
  - 至少三个。
  - 不要出现“说明你有某种心理问题”“预示吉凶”之类的表述。
related: [] # 其他意象的文件名（不含 .md）
updated: 2026-01-01
---

（可选）一两段导语，Markdown 格式。会显示在页面目录下方、“这个意象在哪里出现过？”之前。
