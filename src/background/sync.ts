// ブックマーク側の変化（パネルでもブックマークマネージャでも）に、色・開閉・タブの状態を追従させる（F-03）
import { getSpaceTrees, getSpacesData } from '../lib/bookmarks';
import { assignMissingSpaceColors } from '../lib/colors';
import { removePath, renamePath, splitPath } from '../lib/logic/paths';
import { FAVORITES, diffPaths, folderPaths, indexBookmarks } from '../lib/logic/tree';
import { getLocal, getSync, setLocal, setSync } from '../lib/storage';
import { activeSpaceOf, retryWhileLocked, switchSpace } from './spaces';

export async function syncBookmarks() {
  const { spaces: trees, favorites } = await getSpacesData();
  const names = trees.map((s) => s.title);
  const next = folderPaths(trees);
  const prev = await getLocal('pathById');
  await setLocal('pathById', next);
  if (Object.keys(prev).length === 0) { await fixSpaceColors(names); return; } // 初回は覚えるだけ

  // 1) 色・開閉のキーを付け替える／消す
  const { renames, removed } = diffPaths(prev, next);
  let [colors, expanded] = await Promise.all([getSync('colors'), getSync('expanded')]);
  const spaceRenames: [string, string][] = [];
  for (const [o, n] of renames) {
    colors = renamePath(colors, o, n);
    expanded = renamePath(expanded, o, n);
    if (splitPath(o).length === 1 && splitPath(n).length === 1) spaceRenames.push([splitPath(o)[0], splitPath(n)[0]]);
  }
  for (const p of removed) { colors = removePath(colors, p); expanded = removePath(expanded, p); }
  colors = { ...colors, ...assignMissingSpaceColors(names, colors) };
  await Promise.all([setSync('colors', colors), setSync('expanded', expanded)]);

  // 2) スペース名の変更を、タブの記録・ウィンドウの状態・タブグループ名へ
  const [tabs, urlSpace, windows] = await Promise.all([getLocal('tabs'), getLocal('urlSpace'), getLocal('windows')]);
  let lastSpace = await getLocal('lastSpace');
  for (const [o, n] of spaceRenames) {
    for (const r of Object.values(tabs)) if (r.space === o) r.space = n;
    for (const k of Object.keys(urlSpace)) if (urlSpace[k] === o) urlSpace[k] = n;
    for (const k of Object.keys(windows)) if (windows[k] === o) windows[k] = n;
    if (lastSpace === o) lastSpace = n;
    for (const g of await chrome.tabGroups.query({ title: o })) {
      if (g.title === o) await retryWhileLocked(() => chrome.tabGroups.update(g.id, { title: n }));
    }
  }

  // 3) ブックマークが別スペースへ移ったら、紐付いたタブもそのスペースへ
  // Favorites に入れたら固定タブに、Favorites から出したら固定を外す
  const bms = indexBookmarks(trees, favorites);
  const regroup = new Set<number>();
  let moved = false;
  for (const [id, r] of Object.entries(tabs)) {
    const bm = r.bookmarkId ? bms.get(r.bookmarkId) : undefined;
    if (!bm || bm.space === r.space) continue;
    const toFav = bm.space === FAVORITES, fromFav = r.space === FAVORITES;
    r.space = bm.space;
    moved = true;
    if (toFav || fromFav) await chrome.tabs.update(Number(id), { pinned: toFav }).catch(() => {});
  }

  // 4) 表示中のスペースが消えたウィンドウは、先頭のスペースへ
  for (const [w, sp] of Object.entries(windows)) if (!names.includes(sp)) { regroup.add(Number(w)); }
  if (lastSpace && !names.includes(lastSpace)) lastSpace = names[0] ?? null;

  await Promise.all([setLocal('tabs', tabs), setLocal('urlSpace', urlSpace), setLocal('windows', windows), setLocal('lastSpace', lastSpace)]);

  // タブの所属が変わったときだけ、開いているウィンドウを今のスペースで整え直す
  if (names.length === 0 || !(moved || regroup.size || spaceRenames.length)) return;
  for (const w of await chrome.windows.getAll({ windowTypes: ['normal'] })) {
    const active = regroup.has(w.id!) ? names[0] : await activeSpaceOf(w.id!);
    if (active && names.includes(active)) await switchSpace(w.id!, active).catch((e) => console.warn('[ArcKiller]', e));
  }
}

/** 今日のタブをブックマークにしたとき（ドラッグ）: タブとブックマークを紐付ける */
export async function bindTab(tabId: number, bookmarkId: string) {
  const d = await getSpacesData();
  const bm = indexBookmarks(d.spaces, d.favorites).get(bookmarkId);
  if (!bm) return;
  const tabs = await getLocal('tabs');
  const r = tabs[String(tabId)];
  tabs[String(tabId)] = { ...r, space: bm.space, bookmarkId, originalUrl: bm.url, lastActive: r?.lastActive ?? Date.now() };
  await setLocal('tabs', tabs);
  // Favorites に入れたタブは固定タブにする
  if (bm.space === FAVORITES) await chrome.tabs.update(tabId, { pinned: true }).catch(() => {});
}

/** タブを別のスペースへ移す（右クリック・ドラッグ） */
export async function moveTabToSpace(tabId: number, space: string) {
  const tab = await chrome.tabs.get(tabId);
  const tabs = await getLocal('tabs');
  const r = tabs[String(tabId)];
  tabs[String(tabId)] = { ...r, space, bookmarkId: undefined, originalUrl: undefined, lastActive: r?.lastActive ?? Date.now() };
  await setLocal('tabs', tabs);
  const active = await activeSpaceOf(tab.windowId);
  if (active) await switchSpace(tab.windowId, active);
}

/** 色が保存されていないスペースに色を決めて保存する（並べ替えで色が変わらないように） */
export async function fixSpaceColors(names?: string[]) {
  const list = names ?? (await getSpaceTrees()).map((s) => s.title);
  const colors = await getSync('colors');
  const add = assignMissingSpaceColors(list, colors);
  if (Object.keys(add).length) await setSync('colors', { ...colors, ...add });
}
