// キーボードショートカット（F-21）
import { getSpaceNames } from '../lib/bookmarks';
import { getLocal, setLocal } from '../lib/storage';
import { activeSpaceOf, switchSpace } from './spaces';

/** パネルを開いた直後に検索欄へ移るための目印（windowId → 時刻）。パネルが起動時に受け取る */
const focusSearchAt = new Map<number, number>();

export function requestFocusSearch(windowId: number) {
  focusSearchAt.set(windowId, Date.now());
  // 既に開いているパネルにはすぐ伝える（開いていなければ誰も受け取らない）
  chrome.runtime.sendMessage({ type: 'panel:focusSearch', windowId }).catch(() => {});
}

export function consumeFocusSearch(windowId: number): boolean {
  const at = focusSearchAt.get(windowId);
  focusSearchAt.delete(windowId);
  return at !== undefined && Date.now() - at < 3000;
}

export async function stepSpace(windowId: number, dir: 1 | -1) {
  const [names, active] = await Promise.all([getSpaceNames(), activeSpaceOf(windowId)]);
  if (!names.length) return;
  const i = active ? names.indexOf(active) : -1;
  const next = names[Math.min(names.length - 1, Math.max(0, (i < 0 ? 0 : i) + dir))];
  if (next && next !== active) await switchSpace(windowId, next);
}

/** 検索結果のタブを選んだとき。別ウィンドウなら今のウィンドウへ移し、そのタブのスペースへ切り替える */
export async function focusTab(tabId: number, windowId: number) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.windowId !== windowId) {
    await chrome.tabs.move(tabId, { windowId, index: -1 });
    const space = await activeSpaceOf(windowId);
    if (space) {
      const tabs = await getLocal('tabs');
      tabs[String(tabId)] = { ...tabs[String(tabId)], space, lastActive: Date.now() };
      await setLocal('tabs', tabs);
    }
  }
  // 同じウィンドウの別スペースのタブなら、onActivated がそのスペースへ切り替える
  await chrome.tabs.update(tabId, { active: true });
}
