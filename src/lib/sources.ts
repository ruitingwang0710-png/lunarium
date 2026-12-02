import { getCollection, type CollectionEntry } from 'astro:content';

export type Source = CollectionEntry<'sources'>;

let cache: Map<string, Source> | undefined;

export async function sourceMap(): Promise<Map<string, Source>> {
  if (!cache) {
    const all = await getCollection('sources');
    cache = new Map(all.map((s) => [s.id, s]));
  }
  return cache;
}

/** 找不到出处时让构建失败，避免页面出现悬空引用 */
export async function requireSource(id: string, context: string): Promise<Source> {
  const map = await sourceMap();
  const s = map.get(id);
  if (!s) {
    throw new Error(`[内容错误] ${context} 引用了不存在的出处 "${id}"，请在 src/data/sources.yaml 中添加。`);
  }
  return s;
}

export function sourceLink(s: Source): string | undefined {
  if (s.data.doi) return `https://doi.org/${s.data.doi}`;
  return s.data.url;
}
