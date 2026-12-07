// パネルからのブックマーク編集（F-03・F-10・F-12）。ブックマーク API を直接呼び、
// 色・開閉・タブの追従は SW がブックマークの変化を受けて行う。削除は取り消せるようにする
import { getSpacesRoot, type BNode } from '../lib/bookmarks';
import { t } from '../lib/i18n';
import { send } from '../lib/messages';
import { getLocal, getSync, setSync } from '../lib/storage';
import { toasts } from './toast.svelte';

export function fail(e: unknown) {
  toasts.show(t('failed', { msg: e instanceof Error ? e.message : String(e) }));
}

/** 同じ親の中で重ならない名前（「新しいフォルダ」「新しいフォルダ 2」…） */
async function uniqueTitle(parentId: string, base: string) {
  const taken = new Set((await chrome.bookmarks.getChildren(parentId)).map((c) => c.title));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}`)) return `${base} ${i}`;
}

export async function createSpace(): Promise<BNode> {
  const root = (await getSpacesRoot(true))!;
  return chrome.bookmarks.create({ parentId: root.id, title: await uniqueTitle(root.id, t('newSpace')) });
}

export async function createFolder(parentId: string, index?: number): Promise<BNode> {
  return chrome.bookmarks.create({ parentId, index, title: await uniqueTitle(parentId, t('newFolder')) });
}

export async function rename(id: string, title: string) {
  const name = title.trim();
  if (!name) return;
  await chrome.bookmarks.update(id, { title: name }).catch(fail);
}

export async function move(id: string, parentId: string, index?: number) {
  await chrome.bookmarks.move(id, index === undefined ? { parentId } : { parentId, index }).catch(fail);
}

/** 今日のタブをブックマークにして、そのタブと紐付ける */
export async function bookmarkTab(tab: { id?: number; url?: string; title?: string }, parentId: string, index?: number) {
  if (!tab.url || tab.id === undefined) return;
  try {
    const b = await chrome.bookmarks.create({ parentId, index, title: tab.title || tab.url, url: tab.url });
    await send('bindTab', { tabId: tab.id, bookmarkId: b.id });
  } catch (e) { fail(e); }
}

export async function copyUrl(url: string) {
  await navigator.clipboard.writeText(url).then(() => toasts.show(t('copied')), fail);
}

/** 削除（確認ダイアログは出さず、5秒間だけ取り消せる） */
export async function removeWithUndo(id: string) {
  const [node] = await chrome.bookmarks.getSubTree(id);
  const [paths, colors, expanded] = await Promise.all([getLocal('pathById'), getSync('colors'), getSync('expanded')]);
  const path = paths[id];
  const pick = <T>(m: Record<string, T>): Record<string, T> =>
    path ? Object.fromEntries(Object.entries(m).filter(([k]) => k === path || k.startsWith(path + '/'))) : {};
  const savedColors = pick(colors), savedExpanded = pick(expanded);
  try { await chrome.bookmarks.removeTree(id); } catch (e) { return fail(e); }

  toasts.show(t('removed', { name: node.title || node.url || '' }), async () => {
    await recreate(node, node.parentId!, node.index);
    // 消したときに SW が外した色・開閉を戻す（パスは同じなので、そのまま）
    const [c, x] = await Promise.all([getSync('colors'), getSync('expanded')]);
    await Promise.all([setSync('colors', { ...c, ...savedColors }), setSync('expanded', { ...x, ...savedExpanded })]);
    await send('relinkBookmarks', {}).catch(() => {});
  });
}

async function recreate(n: BNode, parentId: string, index?: number) {
  const made = await chrome.bookmarks.create({ parentId, index, title: n.title, url: n.url });
  for (const c of n.children ?? []) await recreate(c, made.id);
}
