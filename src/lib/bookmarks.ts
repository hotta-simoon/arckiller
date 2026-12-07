// ブックマーク（データの正）の読み書き。「その他のブックマーク › Spaces」直下のフォルダが1スペース
export const ROOT_NAME = 'Spaces';
export type BNode = chrome.bookmarks.BookmarkTreeNode;

/** 「その他のブックマーク」フォルダのID */
export async function otherBookmarksId(): Promise<string> {
  const [root] = await chrome.bookmarks.getTree();
  const kids = root.children ?? [];
  const other = kids.find((n) => (n as { folderType?: string }).folderType === 'other') ?? kids[1] ?? kids[0];
  return other.id;
}

/** Spaces フォルダ。create=true なら無いときに作る */
export async function getSpacesRoot(create = false): Promise<BNode | null> {
  const otherId = await otherBookmarksId();
  const children = await chrome.bookmarks.getChildren(otherId);
  const found = children.find((c) => !c.url && c.title === ROOT_NAME);
  if (found || !create) return found ?? null;
  return chrome.bookmarks.create({ parentId: otherId, title: ROOT_NAME });
}

/** スペース（中身つき）。並び順＝スペースの順 */
export async function getSpaceTrees(): Promise<BNode[]> {
  return (await getSpacesData()).spaces;
}

/**
 * Spaces フォルダの中身をまとめて読む。
 * 直下のフォルダ＝スペース、直下のブックマーク＝Favorites（全スペース共通の固定ブックマーク、F-25）
 */
export async function getSpacesData(): Promise<{ rootId: string | null; spaces: BNode[]; favorites: BNode[] }> {
  const root = await getSpacesRoot();
  if (!root) return { rootId: null, spaces: [], favorites: [] };
  const [sub] = await chrome.bookmarks.getSubTree(root.id);
  const kids = sub.children ?? [];
  return { rootId: root.id, spaces: kids.filter((c) => !c.url), favorites: kids.filter((c) => !!c.url) };
}

export async function getSpaceNames(): Promise<string[]> {
  return (await getSpaceTrees()).map((s) => s.title);
}

export function faviconUrl(pageUrl: string, size = 16) {
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', pageUrl);
  u.searchParams.set('size', String(size));
  return u.toString();
}
