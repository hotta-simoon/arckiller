// 検索（F-20）。全スペースのブックマークと開いているタブを、タイトルと URL で絞り込む

export interface SearchNode { id: string; title: string; url?: string; children?: SearchNode[] }
export interface SearchTab { id?: number; title?: string; url?: string; windowId: number }

export type Hit =
  | { kind: 'bookmark'; id: string; title: string; url: string; space: string; path: string[] }
  | { kind: 'tab'; tabId: number; title: string; url: string; windowId: number };

/** 全角・半角や大文字・小文字の違いを無視するための正規化 */
export function normalize(s: string): string {
  return s.normalize('NFKC').toLowerCase();
}

/** 空白で区切った語をすべて含むか（AND） */
export function matches(text: string, terms: readonly string[]): boolean {
  const n = normalize(text);
  return terms.every((t) => n.includes(t));
}

export function searchAll(spaces: readonly SearchNode[], tabs: readonly SearchTab[], query: string, limit = 50): Hit[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const out: Hit[] = [];
  const walk = (nodes: SearchNode[], space: string, path: string[]) => {
    for (const n of nodes) {
      if (n.url !== undefined) {
        if (matches(`${n.title} ${n.url}`, terms)) out.push({ kind: 'bookmark', id: n.id, title: n.title || n.url, url: n.url, space, path });
      } else walk(n.children ?? [], space, [...path, n.title]);
    }
  };
  for (const s of spaces) walk(s.children ?? [], s.title, []);
  const bookmarks = out.splice(0, limit);
  const tabHits: Hit[] = [];
  for (const t of tabs) {
    if (t.id === undefined || !t.url) continue;
    if (matches(`${t.title ?? ''} ${t.url}`, terms)) tabHits.push({ kind: 'tab', tabId: t.id, title: t.title || t.url, url: t.url, windowId: t.windowId });
    if (tabHits.length >= limit) break;
  }
  return [...bookmarks, ...tabHits];
}
