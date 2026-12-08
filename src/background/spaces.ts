// スペースの切り替え（F-04・F-06）と、タブ ⇔ スペースの記録。技術検証3の処理を移植したもの
import { isOwnUrl } from './sidebar';
import { getSpaceNames } from '../lib/bookmarks';
import { defaultSpaceColor, isTabColor, type TabColor } from '../lib/colors';
import { spaceOfTab } from '../lib/logic/assign';
import { getLocal, getSync, setLocal, setSync, type LocalSchema } from '../lib/storage';

type Tab = chrome.tabs.Tab;

async function loadTabState() {
  const [tabs, urlSpace] = await Promise.all([getLocal('tabs'), getLocal('urlSpace')]);
  return { tabs, urlSpace };
}

async function groupTitles(windowId: number) {
  const groups = await chrome.tabGroups.query({ windowId });
  return new Map(groups.map((g) => [g.id, g.title ?? '']));
}

export async function spaceColor(space: string, names?: string[]): Promise<TabColor> {
  const colors = await getSync('colors');
  const c = colors[space];
  if (isTabColor(c)) return c;
  const list = names ?? (await getSpaceNames());
  return defaultSpaceColor(Math.max(0, list.indexOf(space)));
}

export async function activeSpaceOf(windowId: number): Promise<string | undefined> {
  const [windows, last] = await Promise.all([getLocal('windows'), getLocal('lastSpace')]);
  return windows[String(windowId)] ?? last ?? undefined;
}

/**
 * 新しく作られたタブをスペースに記録する。space を省くとウィンドウの表示中スペース。
 * 拡張機能自身が作ったタブ（取り消しで開き直したタブ、ブックマークから開いたタブ）は、
 * 作った処理が先に記録しているので上書きしない。
 */
export async function recordTab(tab: Tab, space?: string) {
  if (tab.id === undefined || tab.pinned || isOwnUrl(tab.url || tab.pendingUrl)) return;
  const s = await loadTabState();
  if (s.tabs[String(tab.id)]) return;
  const sp = space ?? (await activeSpaceOf(tab.windowId));
  if (!sp) return;
  s.tabs[String(tab.id)] = { space: sp, lastActive: Date.now() };
  const url = tab.url || tab.pendingUrl;
  if (url) s.urlSpace[url] = sp;
  await Promise.all([setLocal('tabs', s.tabs), setLocal('urlSpace', s.urlSpace)]);
}

export async function forgetTab(tabId: number) {
  const tabs = await getLocal('tabs');
  if (!(String(tabId) in tabs)) return;
  delete tabs[String(tabId)];
  await setLocal('tabs', tabs);
}

export async function onUrlChanged(tabId: number, url: string) {
  const s = await loadTabState();
  const rec = s.tabs[String(tabId)];
  if (!rec) return;
  s.urlSpace[url] = rec.space;
  await setLocal('urlSpace', s.urlSpace);
}

/** タブの所属スペース（記録 → グループ名 → URL） */
export async function spaceOf(tab: Tab): Promise<string | undefined> {
  const [s, names, titles] = await Promise.all([loadTabState(), getSpaceNames(), groupTitles(tab.windowId)]);
  return spaceOfTab(tab, s, titles, names);
}

/**
 * 縦タブをクリックした直後などは、Chrome がタブを一瞬ロックしていて
 * 「Tabs cannot be edited right now (user may be dragging a tab)」で失敗する。少し待ってやり直す。
 */
export async function retryWhileLocked<T>(fn: () => Promise<T>, tries = 15, waitMs = 100): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tries || !/cannot be edited right now/i.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

export function switchSpace(windowId: number, space: string): Promise<{ ms: number }> {
  return retryWhileLocked(() => switchSpaceOnce(windowId, space));
}

async function switchSpaceOnce(windowId: number, space: string): Promise<{ ms: number }> {
  const t0 = performance.now();
  const names = await getSpaceNames();
  if (!names.includes(space)) throw new Error(`スペースがありません: ${space}`);
  const [s, titles, all, prev] = await Promise.all([
    loadTabState(), groupTitles(windowId), chrome.tabs.query({ windowId }), activeSpaceOf(windowId),
  ]);
  const tabs = all.filter((t) => !t.pinned);
  const now = Date.now();

  // どのスペースか分からないタブは「直前のスペース」（初回は切り替え先）のものとする
  const spaceById = new Map<number, string>();
  for (const t of tabs) {
    const sp = spaceOfTab(t, s, titles, names) ?? (prev && names.includes(prev) ? prev : space);
    spaceById.set(t.id!, sp);
    const rec = s.tabs[String(t.id)];
    s.tabs[String(t.id)] = { ...rec, space: sp, lastActive: rec?.lastActive ?? t.lastAccessed ?? now };
    if (t.url) s.urlSpace[t.url] = sp;
  }

  // 1) 切り替え先のタブを先にアクティブにする（アクティブなタブを含むグループは折りたためない）
  const mine = tabs.filter((t) => spaceById.get(t.id!) === space);
  if (mine.length === 0) {
    const created = await chrome.tabs.create({ windowId, active: true });
    s.tabs[String(created.id)] = { space, lastActive: now };
  } else if (!mine.some((t) => t.active)) {
    const recent = [...mine].sort((a, b) =>
      (s.tabs[String(b.id)]?.lastActive ?? b.lastAccessed ?? 0) - (s.tabs[String(a.id)]?.lastActive ?? a.lastAccessed ?? 0))[0];
    await chrome.tabs.update(recent.id!, { active: true });
  }

  // 2) 切り替え先のタブはグループから出す
  const toUngroup = mine.filter((t) => t.groupId !== -1).map((t) => t.id!);
  if (toUngroup.length) await chrome.tabs.ungroup(toUngroup as [number, ...number[]]);

  // 3) 他スペースのタブを、スペース名のグループにまとめて折りたたむ
  const others = new Map<string, number[]>();
  for (const t of tabs) {
    const sp = spaceById.get(t.id!)!;
    if (sp !== space) others.set(sp, [...(others.get(sp) ?? []), t.id!]);
  }
  const live = new Set((await chrome.tabGroups.query({ windowId })).map((g) => g.id));
  for (const [sp, ids] of others) {
    const tabIds = ids as [number, ...number[]];
    const existing = [...titles].find(([id, title]) => title === sp && live.has(id))?.[0];
    let groupId: number;
    try {
      groupId = await chrome.tabs.group(existing !== undefined ? { tabIds, groupId: existing } : { tabIds, createProperties: { windowId } });
    } catch {
      groupId = await chrome.tabs.group({ tabIds, createProperties: { windowId } });
    }
    await chrome.tabGroups.update(groupId, { title: sp, color: await spaceColor(sp, names), collapsed: true });
  }

  const windows = await getLocal('windows');
  windows[String(windowId)] = space;
  await Promise.all([
    setLocal('tabs', s.tabs), setLocal('urlSpace', s.urlSpace),
    setLocal('windows', windows), setLocal('lastSpace', space),
  ]);
  return { ms: Math.round(performance.now() - t0) };
}

/**
 * タブが切り替わったとき。
 * - 縦タブなどで他スペースのタブを自分で選んだ → そのスペースへ切り替える
 * - 直前のタブを閉じた結果、Chrome が他スペースのタブを選んだ → 今のスペースに留まる
 *   （今のスペースの別のタブ、なければ新規タブを開き直し、グループを折りたたみ直す）
 */
export async function onActivated(tabId: number, windowId: number, prevTabId: number | undefined) {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab || tab.pinned || isOwnUrl(tab.url || tab.pendingUrl)) return;
  const tabs = await getLocal('tabs');
  if (tabs[String(tabId)]) { tabs[String(tabId)].lastActive = Date.now(); await setLocal('tabs', tabs); }
  const [sp, active] = await Promise.all([spaceOf(tab), activeSpaceOf(windowId)]);
  const prevClosed = prevTabId !== undefined && !(await chrome.tabs.get(prevTabId).catch(() => null));
  const action = !sp || !active || sp === active ? 'なし' : prevClosed ? `「${active}」に留まる` : `「${sp}」へ追従`;
  console.debug('[ArcKiller] onActivated', { tabId, title: tab.title, groupId: tab.groupId, sp, active, prevTabId, prevClosed, action });
  if (action === 'なし') return;
  await switchSpace(windowId, prevClosed ? active! : sp!);
}

export async function setSpaceColor(space: string, color: TabColor) {
  const colors = await getSync('colors');
  await setSync('colors', { ...colors, [space]: color });
  const groups = await chrome.tabGroups.query({ title: space });
  await Promise.all(groups.filter((g) => g.title === space).map((g) => retryWhileLocked(() => chrome.tabGroups.update(g.id, { color }))));
}

/** 再起動後: tabId も windowId も変わるので、グループ名 → URL で結び直す */
export async function relinkAll() {
  const [s, names, all, last] = await Promise.all([loadTabState(), getSpaceNames(), chrome.tabs.query({}), getLocal('lastSpace')]);
  const titlesByWindow = new Map<number, Map<number, string>>();
  const next: LocalSchema['tabs'] = {};
  for (const t of all) {
    if (!titlesByWindow.has(t.windowId)) titlesByWindow.set(t.windowId, await groupTitles(t.windowId));
    const g = t.groupId !== -1 ? titlesByWindow.get(t.windowId)!.get(t.groupId) : undefined;
    const sp = g && names.includes(g) ? g : t.url ? s.urlSpace[t.url] : undefined;
    if (sp && names.includes(sp)) next[String(t.id)] = { space: sp, lastActive: t.lastAccessed ?? 0 };
  }
  const windows: LocalSchema['windows'] = {};
  if (last) for (const w of await chrome.windows.getAll()) windows[String(w.id)] = last;
  await Promise.all([setLocal('tabs', next), setLocal('windows', windows)]);
}

/** 新しいウィンドウは直前のスペースで始める（F-05） */
export async function initWindow(windowId: number) {
  const w = await chrome.windows.get(windowId).catch(() => null);
  if (w?.type !== 'normal') return; // サイドバー（専用ウィンドウ）などは対象外
  const [windows, last] = await Promise.all([getLocal('windows'), getLocal('lastSpace')]);
  if (!last || windows[String(windowId)]) return;
  windows[String(windowId)] = last;
  await setLocal('windows', windows);
}

/** 閉じたタブを開き直す（クリアの取り消し）。元のスペースに入れ、表示中でなければ折りたたむ */
export async function reopenTabs(windowId: number, space: string, urls: string[]) {
  const tabs = await getLocal('tabs');
  for (const url of urls) {
    const tab = await chrome.tabs.create({ windowId, url, active: false, index: 10_000 });
    tabs[String(tab.id)] = { space, lastActive: Date.now() };
  }
  await setLocal('tabs', tabs);
  const active = await activeSpaceOf(windowId);
  if (active && active !== space) await switchSpace(windowId, active);
}

/**
 * 今日のタブをまとめて閉じる（クリア）。
 * 選択中のタブを含めて一度に閉じると、Chrome が折りたたまれた他スペースのタブを選び、
 * その切り替えとグループの操作が閉じている最中のタブとぶつかってブラウザが落ちることがある。
 * そこで先に同じスペースの残るタブ（なければ新規タブ）を選んでから閉じる
 */
export async function closeTabs(windowId: number, space: string, tabIds: number[]): Promise<{ urls: string[] }> {
  const [all, names, s, titles] = await Promise.all([
    chrome.tabs.query({ windowId }), getSpaceNames(), loadTabState(), groupTitles(windowId),
  ]);
  const closing = new Set(tabIds);
  const targets = all.filter((t) => t.id !== undefined && closing.has(t.id));
  if (!targets.length) return { urls: [] };

  const active = all.find((t) => t.active);
  if (active?.id !== undefined && closing.has(active.id)) {
    const keep = all
      .filter((t) => !t.pinned && t.id !== undefined && !closing.has(t.id) && spaceOfTab(t, s, titles, names) === space)
      .sort((a, b) => (s.tabs[String(b.id)]?.lastActive ?? b.lastAccessed ?? 0) - (s.tabs[String(a.id)]?.lastActive ?? a.lastAccessed ?? 0))[0];
    if (keep) {
      await chrome.tabs.update(keep.id!, { active: true });
    } else {
      const created = await chrome.tabs.create({ windowId, active: true, index: 10_000 });
      const tabs = await getLocal('tabs');
      tabs[String(created.id)] = { space, lastActive: Date.now() };
      await setLocal('tabs', tabs);
    }
  }
  await chrome.tabs.remove(targets.map((t) => t.id!));
  return { urls: targets.map((t) => t.url || t.pendingUrl || '').filter(Boolean) };
}
