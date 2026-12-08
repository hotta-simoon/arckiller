// 表示方式「専用ウィンドウ」（案A・2026-12-09 採用）。タブバーのない細いウィンドウ（サイドバー）をブラウザの左に並べ、
// 位置と大きさを連動させる。サイドパネルの最小幅（360px）より細くするための方式
import { getLocal, getSync, setLocal, syncDefaults, type Settings } from '../lib/storage';

export const PAGE = 'sidepanel.html';
/** 拡張機能自身のページ（サイドバーのタブ）。スペースの記録や切り替えの対象にしない */
export const isOwnUrl = (url?: string) => !!url && url.startsWith(chrome.runtime.getURL(''));

export async function getSettings(): Promise<Settings> {
  return { ...syncDefaults.settings, ...(await getSync('settings')) };
}

/** サイドバーのウィンドウなら、対になるブラウザのウィンドウ。そうでなければそのまま */
export async function browserOf(windowId: number): Promise<number> {
  const pairs = await getLocal('sidebars');
  const hit = Object.entries(pairs).find(([, s]) => s === windowId);
  return hit ? Number(hit[0]) : windowId;
}

/** 位置が少しでも違えば動かす（macOS は 1px ずれて返すことがあるので 2px までは同じとみなす） */
async function place(windowId: number, want: { left?: number; top?: number; width?: number; height?: number }) {
  const w = await chrome.windows.get(windowId).catch(() => null);
  if (!w) return;
  const diff = (Object.keys(want) as (keyof typeof want)[]).some((k) => Math.abs((w[k] ?? 0) - want[k]!) > 2);
  if (diff) await chrome.windows.update(windowId, want).catch((e) => console.warn('[ArcKiller] place', e));
}

/** ツールバーのボタン（またはショートカット）で開閉する */
export async function toggleSidebar(windowId: number) {
  const browserId = await browserOf(windowId);
  const pairs = await getLocal('sidebars');
  const sid = pairs[String(browserId)];
  if (sid !== undefined && (await chrome.windows.get(sid).catch(() => null))) {
    await chrome.windows.remove(sid); // ブラウザの幅は onRemoved で戻す
    return;
  }
  await openSidebar(browserId);
}

export async function openSidebar(browserId: number) {
  let b = await chrome.windows.get(browserId);
  if (b.type !== 'normal') return;
  if (b.state === 'fullscreen') {
    console.warn('[ArcKiller] 全画面表示ではサイドバーを並べられない');
    return;
  }
  if (b.state === 'maximized') b = await chrome.windows.update(browserId, { state: 'normal' });
  const { sidebarWidth: w } = await getSettings();
  const { left = 0, top = 0, width = 1200, height = 800 } = b;
  // ブラウザを右へ詰め、空いた左側にサイドバーを置く
  await chrome.windows.update(browserId, { left: left + w, width: Math.max(400, width - w) });
  const s = await chrome.windows.create({ url: `${PAGE}?win=${browserId}`, type: 'popup', left, top, width: w, height, focused: true });
  if (!s?.id) return;
  const pairs = await getLocal('sidebars');
  pairs[String(browserId)] = s.id;
  await setLocal('sidebars', pairs);
}

/** どちらかが動いたら、もう片方を合わせる */
export async function onBoundsChanged(win: chrome.windows.Window) {
  if (win.id === undefined) return;
  const pairs = await getLocal('sidebars');
  const sid = pairs[String(win.id)];
  if (sid !== undefined) {
    // ブラウザが動いた → サイドバーをその左にぴったり付ける
    const s = await chrome.windows.get(sid).catch(() => null);
    if (!s) return;
    await place(sid, { left: win.left! - s.width!, top: win.top!, height: win.height! });
    return;
  }
  const browserId = await browserOf(win.id);
  if (browserId === win.id) return;
  const b = await chrome.windows.get(browserId).catch(() => null);
  if (!b) return;
  const settings = await getSettings();
  const right = win.left! + win.width!;
  if (Math.abs(win.width! - settings.sidebarWidth) > 2) {
    // サイドバーの幅を変えた → ブラウザの右端はそのままで、左端を合わせる。幅は次から使う
    await place(browserId, { left: right, top: win.top!, height: win.height!, width: b.left! + b.width! - right });
    await chrome.storage.sync.set({ settings: { ...settings, sidebarWidth: win.width! } });
  } else {
    // サイドバーを動かした → ブラウザも一緒に動かす
    await place(browserId, { left: right, top: win.top!, height: win.height! });
  }
}

/** ブラウザを閉じたらサイドバーも閉じる。サイドバーを閉じたらブラウザを元の幅に戻す */
export async function onWindowRemoved(windowId: number) {
  const pairs = await getLocal('sidebars');
  const sid = pairs[String(windowId)];
  if (sid !== undefined) {
    delete pairs[String(windowId)];
    await setLocal('sidebars', pairs);
    await chrome.windows.remove(sid).catch(() => {});
    return;
  }
  const hit = Object.entries(pairs).find(([, s]) => s === windowId);
  if (!hit) return;
  delete pairs[hit[0]];
  await setLocal('sidebars', pairs);
  const b = await chrome.windows.get(Number(hit[0])).catch(() => null);
  if (!b || b.state !== 'normal') return;
  const { sidebarWidth: w } = await getSettings();
  await chrome.windows.update(b.id!, { left: b.left! - w, width: b.width! + w }).catch(() => {});
}

/** 再起動で復元されたサイドバーは、対のブラウザがわからないので閉じる */
export async function closeStaleSidebars() {
  await setLocal('sidebars', {});
  for (const w of await chrome.windows.getAll({ populate: true, windowTypes: ['popup'] })) {
    if (w.tabs?.some((t) => isOwnUrl(t.url || t.pendingUrl))) await chrome.windows.remove(w.id!).catch(() => {});
  }
}

/** 表示方式を変えたとき: ボタンの動きを切り替え、サイドパネル方式ならサイドバーを閉じる */
export async function applyDisplayMode() {
  const { display } = await getSettings();
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: display === 'panel' }).catch(() => {});
  if (display === 'panel') {
    const pairs = await getLocal('sidebars');
    for (const sid of Object.values(pairs)) await chrome.windows.remove(sid).catch(() => {});
  }
}
