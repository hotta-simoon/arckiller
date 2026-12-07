// ブックマーク ⇔ タブの紐付け（F-09・F-15）
import { getSpacesData } from '../lib/bookmarks';
import { FAVORITES, indexBookmarks } from '../lib/logic/tree';
import { getLocal, getSync, setLocal, setSync } from '../lib/storage';
import { switchSpace } from './spaces';

/** 全ブックマーク（スペースの中と Favorites）の索引 */
export async function bookmarkIndex() {
  const d = await getSpacesData();
  return indexBookmarks(d.spaces, d.favorites);
}

/**
 * ブックマークを開く。
 * 1. 紐付いたタブがあればそれへ  2. URL が完全一致するタブがあればそれへ（別ウィンドウなら今のウィンドウへ移す）
 * 3. 無ければ新しいタブで開く。最後にブックマークのスペースへ切り替え、他スペースを折りたたむ
 * Favorites は Chrome の固定タブにして、どのスペースのグループにも入れない（スペースも切り替えない）
 */
export async function openBookmark(bookmarkId: string, windowId: number) {
  const index = await bookmarkIndex();
  const bm = index.get(bookmarkId);
  if (!bm) throw new Error('ブックマークが見つかりません');
  const [recs, all] = await Promise.all([getLocal('tabs'), chrome.tabs.query({})]);
  const byId = new Map(all.map((t) => [t.id!, t]));

  const bound = Object.entries(recs).map(([id, r]) => ({ tab: byId.get(Number(id)), r })).find((x) => x.tab && x.r.bookmarkId === bookmarkId)?.tab;
  const fav = bm.space === FAVORITES;
  const sameUrl = bound ?? (
    all.find((t) => t.url === bm.url && !recs[String(t.id)]?.bookmarkId) ??
    all.find((t) => t.url === bm.url)
  );

  let tab: chrome.tabs.Tab;
  if (sameUrl) {
    tab = sameUrl;
    if (tab.windowId !== windowId) tab = (await chrome.tabs.move(tab.id!, { windowId, index: -1 })) as chrome.tabs.Tab;
    await chrome.tabs.update(tab.id!, { active: true, pinned: fav });
  } else {
    tab = await chrome.tabs.create({ windowId, url: bm.url, active: true, pinned: fav, index: fav ? undefined : 10_000 });
  }

  const next = await getLocal('tabs');
  next[String(tab.id)] = { ...next[String(tab.id)], space: bm.space, bookmarkId, originalUrl: bm.url, lastActive: Date.now() };
  await setLocal('tabs', next);
  if (!fav) await switchSpace(windowId, bm.space);
}

/** ブックマークに紐付いたタブを閉じる。ブックマークは残す */
export async function closeBookmarkTabs(bookmarkId: string) {
  const recs = await getLocal('tabs');
  const ids = Object.entries(recs).filter(([, r]) => r.bookmarkId === bookmarkId).map(([id]) => Number(id));
  const live = (await Promise.all(ids.map((id) => chrome.tabs.get(id).catch(() => null)))).filter(Boolean) as chrome.tabs.Tab[];
  if (live.length) await chrome.tabs.remove(live.map((t) => t.id!));
}

/**
 * 再起動後など: URL が完全一致するタブを、同じスペースのブックマークに結び直す。
 * Favorites は固定タブと結び直す（固定タブは記録が無いことがあるので、ここで作る）
 */
export async function relinkBookmarks() {
  const index = await bookmarkIndex();
  const recs = await getLocal('tabs');
  const all = await chrome.tabs.query({});
  const taken = new Set(Object.values(recs).map((r) => r.bookmarkId).filter((b) => b && index.has(b)));
  for (const t of all) {
    const r = recs[String(t.id)];
    if (r?.bookmarkId && index.has(r.bookmarkId)) continue;
    const space = t.pinned ? FAVORITES : r?.space;
    if (space === undefined) continue;
    for (const [bid, bm] of index) {
      if (bm.space === space && bm.url === t.url && !taken.has(bid)) {
        recs[String(t.id)] = { ...r, lastActive: r?.lastActive ?? Date.now(), space, bookmarkId: bid, originalUrl: bm.url };
        taken.add(bid);
        break;
      }
    }
  }
  await setLocal('tabs', recs);
}

/** フォルダの色。color を null にすると親の色に戻す */
export async function setFolderColor(path: string, color: string | null) {
  const colors = { ...(await getSync('colors')) };
  if (color) colors[path] = color;
  else delete colors[path];
  await setSync('colors', colors);
}
