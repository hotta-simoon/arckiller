// Service Worker。タブ操作と状態の書き込みはここに一本化し、1本の列で順に実行する
import type { Handlers, MessageType, Request } from '../lib/messages';
import { answerDuplicate, checkDuplicate } from './dedupe';
import { consumeFocusSearch, focusTab, requestFocusSearch, stepSpace } from './commands';
import { bindTab, fixSpaceColors, moveTabToSpace, syncBookmarks } from './sync';
import { closeBookmarkTabs, openBookmark, relinkBookmarks, setFolderColor } from './binding';
import { applyDisplayMode, browserOf, closeStaleSidebars, getSettings, onBoundsChanged, onWindowRemoved, openSidebar, toggleSidebar } from './sidebar';
import { getLocal, type Settings } from '../lib/storage';
import { closeTabs, forgetTab, initWindow, onActivated, onUrlChanged, recordTab, relinkAll, reopenTabs, setSpaceColor, switchSpace } from './spaces';

const startedAt = Date.now();

// ツールバーのボタン: サイドパネル方式なら Chrome がパネルを開く。専用ウィンドウ方式ならここで開閉する
let display: Settings['display'] = 'panel';
const loadDisplay = () => getSettings().then((s) => { display = s.display; });
loadDisplay().then(applyDisplayMode);
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'sync' || !ch.settings) return;
  const prev = display;
  loadDisplay().then(() => { if (display !== prev) serial(applyDisplayMode); });
});
chrome.action.onClicked.addListener((tab) => { if (tab.windowId !== undefined) serial(() => toggleSidebar(tab.windowId)); });
chrome.windows.onBoundsChanged.addListener((w) => serial(() => onBoundsChanged(w)));
chrome.windows.onRemoved.addListener((id) => serial(() => onWindowRemoved(id)));

let queue: Promise<unknown> = Promise.resolve();
/** 書き込みが重ならないよう、処理を順番に実行する */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const p = queue.then(fn, fn);
  queue = p.catch((e) => console.warn('[ArcKiller]', e));
  return p;
}

// ---- タブ・ウィンドウの監視 ----
chrome.runtime.onStartup.addListener(() => {
  // 復元直後はタブがまだ揃っていないことがあるので少し待つ
  serial(closeStaleSidebars);
  setTimeout(() => serial(async () => { await relinkAll(); await relinkBookmarks(); await syncBookmarks(); }), 3000);
});
chrome.windows.onCreated.addListener((w) => { if (w.id !== undefined) serial(() => initWindow(w.id!)); });
chrome.tabs.onCreated.addListener((tab) => serial(() => recordTab(tab)));
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (!info.url) return;
  const url = info.url;
  serial(async () => { await onUrlChanged(tabId, url); await checkDuplicate(tabId, url); });
});
chrome.tabs.onRemoved.addListener((tabId) => serial(() => forgetTab(tabId)));

// ブックマークの変化（パネル・ブックマークマネージャ・同期）。続けて起きることが多いのでまとめる
let bmTimer: ReturnType<typeof setTimeout> | undefined;
const onBookmarks = () => { clearTimeout(bmTimer); bmTimer = setTimeout(() => serial(syncBookmarks), 150); };
for (const e of [chrome.bookmarks.onCreated, chrome.bookmarks.onRemoved, chrome.bookmarks.onChanged, chrome.bookmarks.onMoved]) {
  (e as chrome.events.Event<() => void>).addListener(onBookmarks);
}
chrome.runtime.onInstalled.addListener(() => serial(async () => { await fixSpaceColors(); await syncBookmarks(); }));

// 直前にアクティブだったタブ（閉じられて切り替わったのかを見分ける）。SW が止まると忘れるが、その場合は「選んだ」扱い
const activeByWindow = new Map<number, number>();
chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  const prev = activeByWindow.get(windowId);
  activeByWindow.set(windowId, tabId);
  serial(() => onActivated(tabId, windowId, prev));
});

// ---- ショートカット ----
chrome.commands.onCommand.addListener(async (command, tab) => {
  const own = tab?.windowId;
  if (own === undefined) return;
  if (command === 'focus-search' && display === 'panel') {
    // ユーザー操作の直後でないと開けないので、await より前に呼ぶ
    chrome.sidePanel.open({ windowId: own }).catch(() => {});
    requestFocusSearch(own);
    return;
  }
  // サイドバー（専用ウィンドウ）にいるときは、対になるブラウザのウィンドウを操作する
  const windowId = await browserOf(own);
  if (command === 'focus-search') {
    serial(async () => {
      requestFocusSearch(windowId); // 開いたばかりのサイドバーが起動時に受け取れるよう、先に置く
      const sid = (await getLocal('sidebars'))[String(windowId)];
      if (sid === undefined) await openSidebar(windowId);
      else await chrome.windows.update(sid, { focused: true });
    });
  } else if (command === 'next-space') serial(() => stepSpace(windowId, 1));
  else if (command === 'prev-space') serial(() => stepSpace(windowId, -1));
  else if (command === 'new-tab') chrome.tabs.create({ windowId, index: 10_000, active: true });
});

// ---- パネルからのメッセージ ----
const handlers: Handlers = {
  ping: async () => ({ version: chrome.runtime.getManifest().version, startedAt }),
  switchSpace: async ({ windowId, space }) => switchSpace(windowId, space),
  setSpaceColor: async ({ space, color }) => { await setSpaceColor(space, color); },
  openBookmark: async ({ bookmarkId, windowId }) => { await openBookmark(bookmarkId, windowId); },
  closeBookmark: async ({ bookmarkId }) => { await closeBookmarkTabs(bookmarkId); },
  setFolderColor: async ({ path, color }) => { await setFolderColor(path, color); },
  reopenTabs: async ({ windowId, space, urls }) => { await reopenTabs(windowId, space, urls); },
  closeTabs: async ({ windowId, space, tabIds }) => closeTabs(windowId, space, tabIds),
  answerDuplicate: async ({ accept }) => { await answerDuplicate(accept); },
  bindTab: async ({ tabId, bookmarkId }) => { await bindTab(tabId, bookmarkId); },
  moveTabToSpace: async ({ tabId, space }) => { await moveTabToSpace(tabId, space); },
  relinkBookmarks: async () => { await relinkBookmarks(); },
  focusTab: async ({ tabId, windowId }) => { await focusTab(tabId, windowId); },
  consumeFocusSearch: async ({ windowId }) => consumeFocusSearch(windowId),
};

chrome.runtime.onMessage.addListener((msg: Request, sender, reply) => {
  const h = handlers[msg?.type as MessageType] as ((r: Request, s: chrome.runtime.MessageSender) => Promise<unknown>) | undefined;
  if (!h) return false;
  serial(() => h(msg, sender)).then(
    (result) => reply({ ok: true, result }),
    (e) => reply({ ok: false, error: String(e) }),
  );
  return true;
});
