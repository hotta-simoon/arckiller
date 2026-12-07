// ブックマークのツリーを、画面に並べる行の配列にする（F-07・F-08・F-14）
import { joinPath, resolveColor, splitPath } from './paths';

export interface TreeNode { id: string; title: string; url?: string; children?: TreeNode[] }

/** 並べ替え・移動に使う、親フォルダのIDと親の中での位置 */
interface Place { parentId: string; index: number }

export type Row =
  | ({ kind: 'folder'; id: string; title: string; depth: number; path: string; segments: string[]; color: string | undefined; ownColor: boolean; expanded: boolean; count: number } & Place & Guides)
  | ({ kind: 'bookmark'; id: string; title: string; url: string; depth: number; parentPath: string } & Place & Guides);

/** 祖先フォルダの色（浅い順）。行の左に、フォルダごとの色の縦線を引くのに使う */
interface Guides { guides: (string | undefined)[] }

export interface TreeOptions {
  /** パス → 色（スペースとフォルダ） */
  colors: Readonly<Record<string, string>>;
  /** パス → 開いているか。未設定は開いている */
  expanded: Readonly<Record<string, boolean>>;
  /** スペース自体の色（colors に無いとき用の既定色） */
  spaceColor?: string;
}

function countBookmarks(n: TreeNode): number {
  return (n.children ?? []).reduce((c, x) => c + (x.url ? 1 : countBookmarks(x)), 0);
}

/** スペース直下から下を行にする。閉じたフォルダの中身は含めない */
export function flattenSpace(space: TreeNode, opt: TreeOptions): Row[] {
  const rows: Row[] = [];
  const walk = (nodes: TreeNode[], parentId: string, segments: string[], depth: number, guides: (string | undefined)[]) => {
    for (const [index, n] of nodes.entries()) {
      if (n.url !== undefined) {
        rows.push({ kind: 'bookmark', id: n.id, title: n.title || n.url, url: n.url, depth, parentPath: joinPath(segments), parentId, index, guides });
        continue;
      }
      const segs = [...segments, n.title];
      const path = joinPath(segs);
      const expanded = opt.expanded[path] ?? true;
      const color = resolveColor(segs, opt.colors) ?? opt.spaceColor;
      rows.push({
        kind: 'folder', id: n.id, title: n.title, depth, path, segments: segs, color,
        ownColor: path in opt.colors,
        expanded, count: countBookmarks(n), parentId, index, guides,
      });
      if (expanded) walk(n.children ?? [], n.id, segs, depth + 1, [...guides, color]);
    }
  };
  walk(space.children ?? [], space.id, [space.title], 0, []);
  return rows;
}

/** Favorites（Spaces 直下のブックマーク）のスペース名。どのスペースにも属さない印 */
export const FAVORITES = '';

/** ブックマークID → 所属スペース名と URL（再起動後の結び直しなど）。Favorites は FAVORITES */
export function indexBookmarks(spaces: readonly TreeNode[], favorites: readonly TreeNode[] = []): Map<string, { space: string; url: string }> {
  const out = new Map<string, { space: string; url: string }>();
  for (const f of favorites) if (f.url !== undefined) out.set(f.id, { space: FAVORITES, url: f.url });
  const walk = (nodes: TreeNode[], space: string) => {
    for (const n of nodes) {
      if (n.url !== undefined) out.set(n.id, { space, url: n.url });
      else walk(n.children ?? [], space);
    }
  };
  for (const s of spaces) walk(s.children ?? [], s.title);
  return out;
}

/** フォルダ（スペースを含む）の ID → パス。名前変更・移動を見つけるために覚えておく */
export function folderPaths(spaces: readonly TreeNode[]): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (n: TreeNode, segs: string[]) => {
    out[n.id] = joinPath(segs);
    for (const c of n.children ?? []) if (c.url === undefined) walk(c, [...segs, c.title]);
  };
  for (const s of spaces) walk(s, [s.title]);
  return out;
}

/**
 * 前回と今回のフォルダのパスを比べる。
 * renames: 同じ ID でパスが変わった（名前変更・移動）。浅い順に並べるので、親の付け替えが先に効く
 * removed: 消えたパス。同じパスが今も（別の ID で）あるものは含めない（取り消しで作り直した場合など）
 */
export function diffPaths(prev: Readonly<Record<string, string>>, next: Readonly<Record<string, string>>) {
  const depth = (p: string) => splitPath(p).length;
  const renames = Object.keys(prev)
    .filter((id) => id in next && prev[id] !== next[id])
    .map((id) => [prev[id], next[id]] as [string, string])
    .sort((a, b) => depth(a[0]) - depth(b[0]));
  const alive = new Set(Object.values(next));
  const renamedFrom = new Set(renames.map(([o]) => o));
  const removed = Object.keys(prev).filter((id) => !(id in next) && !alive.has(prev[id]) && !renamedFrom.has(prev[id])).map((id) => prev[id]);
  return { renames, removed };
}
