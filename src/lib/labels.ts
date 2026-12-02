/** 展示用文字。标签只说明"这是什么性质的说法"，不比较可信度高低。 */

export const SITE_NAME = '梦象考';
export const SITE_TAGLINE = '梦境意象的出处、证据与自问';

export const perspectiveLabels = {
  zhuangzi: { name: '《庄子》', nature: '哲学文本', short: '庄子' },
  freud: { name: '弗洛伊德《梦的解析》', nature: '历史理论 · 精神分析', short: '弗洛伊德' },
  research: { name: '现代梦研究', nature: '实证研究', short: '现代研究' },
  other: { name: '其他视角', nature: '见各条说明', short: '其他' },
  folk: { name: '民间解梦书', nature: '民俗占梦 · 非科学', short: '解梦书' },
} as const;

/** 意象页上的四个视角（民间解梦书走数据库 db/，不在意象页的 perspectives 里） */
export type PerspectiveKey = 'zhuangzi' | 'freud' | 'research' | 'other';
export const perspectiveOrder: PerspectiveKey[] = ['zhuangzi', 'freud', 'research', 'other'];

/** 参考文献页的分组顺序 */
export type SourceGroupKey = keyof typeof perspectiveLabels;
export const sourceGroupOrder: SourceGroupKey[] = ['zhuangzi', 'freud', 'research', 'folk', 'other'];

export const kindLabels = {
  text: { name: '原文', hint: '古籍或原著的原话' },
  author: { name: '作者观点', hint: '对原作者本人主张的转述' },
  commentary: { name: '后世诠释', hint: '注疏或后来学者的解读，不等于原文' },
  finding: { name: '研究发现', hint: '实证研究观察到的结果，注意样本与适用范围' },
  theory: { name: '理论假说', hint: '解释框架，尚未被直接证实' },
  site: { name: '本站联想', hint: '本站编者提出，没有外部出处' },
} as const;

export const statusLabels = {
  direct: '有直接出处',
  related: '间接相关',
  none: '暂无对应',
} as const;

export const evidenceLabels = {
  direct: '有直接文本或数据支持',
  interpretive: '属于诠释',
  speculative: '属于假说或本站联想',
  missing: '尚无出处或研究',
} as const;

/** 仓库地址：GitHub Actions 构建时自动注入；本地没设置时页面不显示"纠错"链接 */
export const REPO_URL: string = (import.meta.env.PUBLIC_REPO_URL ?? '').replace(/\/$/, '');

/** 生成带 base 前缀的站内链接，例如 url('symbols/butterfly/') */
export function url(path = ''): string {
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  return base + path.replace(/^\//, '');
}
