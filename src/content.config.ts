/**
 * 内容模型。构建时 Astro 会按这里的 schema 校验每个文件，
 * 字段缺失或类型不对会直接让 `npm run build` 失败。
 * 贡献说明见 CONTRIBUTING.md。
 */
import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** 一条主张属于什么性质。用标签区分，而不是打一个统一的"可信度分数"。 */
export const CLAIM_KINDS = [
  'text', // 原文：古籍或原著的原话
  'author', // 原作者观点：对原作者本人主张的转述
  'commentary', // 后世诠释：注疏、后来学者的解读
  'finding', // 研究发现：实证研究观察到的结果
  'theory', // 理论假说：尚在争论、未被直接证实的解释框架
  'site', // 本站联想：本站编者提出的问题或联想，没有外部出处
] as const;

/** 各视角的固定键。新增视角时同时改 src/lib/labels.ts。 */
export const PERSPECTIVES = ['zhuangzi', 'freud', 'research', 'folk', 'other'] as const;

const sourceRef = z.object({
  id: reference('sources'),
  /** 在出处中的位置：篇名、章节、页码、表格编号等 */
  loc: z.string().optional(),
});

const quote = z.object({
  text: z.string(),
  /** BCP 47 语言代码：lzh（文言）、de、en、zh-Hans … */
  lang: z.string().default('lzh'),
  /** 本站自译或释义（不要贴受版权保护的现成译文） */
  gloss: z.string().optional(),
});

const item = z
  .object({
    kind: z.enum(CLAIM_KINDS),
    heading: z.string().optional(),
    quote: quote.optional(),
    /** 中文说明：这条出处具体说了什么 */
    body: z.string(),
    /** 研究类条目：样本是谁、多少人 */
    sample: z.string().optional(),
    /** 能说明什么、不能说明什么 */
    limits: z.string().optional(),
    sources: z.array(sourceRef).default([]),
  })
  .refine((it) => it.kind === 'site' || it.sources.length > 0, {
    message: '除"本站联想"(site) 外，每条主张至少要引用一个 sources 条目',
  });

const perspective = z.object({
  /** direct：出处直接写到这个意象；related：只间接相关；none：查无对应文本/研究 */
  status: z.enum(['direct', 'related', 'none']),
  /** 速览里的一句话 */
  summary: z.string(),
  items: z.array(item).default([]),
  /** status 为 none 或 related 时，说明缺了什么、查过哪里 */
  gap: z.string().optional(),
});

const symbols = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/symbols' }),
  schema: z
    .object({
      title: z.string(),
      order: z.number().default(100),
      /** 别名，用于首页搜索与展示 */
      aliases: z.array(z.string()).default([]),
      /** 写梦页面的匹配词：梦境文字里出现其中任一词即提示这个意象（访客可手动增删） */
      match: z.array(z.string()).min(1),
      summary: z.string(),
      perspectives: z.object({
        zhuangzi: perspective,
        freud: perspective,
        research: perspective,
        other: perspective.optional(),
      }),
      /** 第三个问题：哪些有直接证据、哪些是诠释或假设 */
      evidence: z.object({
        direct: z.array(z.string()).default([]),
        interpretive: z.array(z.string()).default([]),
        speculative: z.array(z.string()).default([]),
        missing: z.array(z.string()).default([]),
      }),
      /** 第四个问题：给访客的反思问题（属于本站联想） */
      questions: z.array(z.string()).min(3),
      related: z.array(reference('symbols')).default([]),
      updated: z.coerce.date(),
    })
    .refine((s) => !s.match.some((m) => m.trim().length === 0), {
      message: 'match 里不能有空字符串',
    }),
});

const sources = defineCollection({
  loader: file('src/data/sources.yaml'),
  schema: z.object({
    perspective: z.enum(PERSPECTIVES),
    type: z.enum([
      'primary-text', // 古籍、原著
      'translation', // 公有领域译本
      'commentary', // 注疏
      'book', // 学术专著
      'article', // 期刊论文（实证）
      'review', // 综述
      'theory', // 理论文章
      'dataset', // 数据集
    ]),
    /** 完整引文，按 APA 或古籍通行格式 */
    citation: z.string(),
    /** 简称，用于条目内的行内引用 */
    short: z.string(),
    url: z.string().regex(/^https?:\/\//).optional(),
    doi: z.string().regex(/^10\.\d{4,9}\//).optional(),
    /** 原文版本 / 底本 / 版次 */
    edition: z.string().optional(),
    open_access: z.boolean().default(false),
    /** 版权与转载状态：本站为何可以引用这些文字 */
    rights: z.string(),
    /** 研究类：样本与方法一句话 */
    method: z.string().optional(),
    verified: z.coerce.date(),
  }),
});

export const collections = { symbols, sources };
