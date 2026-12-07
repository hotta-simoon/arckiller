// 重複タブの防止（F-16・F-17）。リンクやアドレスバーで開いたページが既存タブと同じ URL なら、既存タブへ寄せる
import { cleanupForDuplicate, findDuplicate, isDedupeTarget } from '../lib/logic/url';
import { getLocal, getSync, setLocal } from '../lib/storage';
import { activeSpaceOf, switchSpace } from './spaces';

/** tabId → 直前の URL（「戻る」か「閉じる」かを決めるため）。SW が起きるたびに今の状態から作り直す */
const lastUrl = new Map<number, string>();
chrome.tabs.query({}).then((tabs) => tabs.forEach((t) => { if (t.id !== undefined && !lastUrl.has(t.id)) lastUrl.set(t.id, t.url ?? ''); }));
chrome.tabs.onRemoved.addListener((id) => lastUrl.delete(id));

/** 「戻る」で起きる URL の変化を、もう一度重複として扱わないための猶予 */
const ignoreUntil = new Map<number, number>();

/** タブの URL が変わったとき（index.ts から順番に呼ばれる） */
export async function checkDuplicate(tabId: number, url: string) {
  const prev = lastUrl.get(tabId);
  lastUrl.set(tabId, url);
  if ((ignoreUntil.get(tabId) ?? 0) > Date.now()) return;
  if (!isDedupeTarget(url)) return;

  const settings = await getSync('settings');
  if (settings.dedupe === 'off') return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) return;
  const win = await chrome.windows.get(tab.windowId).catch(() => null);
  if (win?.type !== 'normal') return; // ログイン用のポップアップなどは対象外

  const others = (await chrome.tabs.query({ windowType: 'normal' })).filter((t) => t.incognito === tab.incognito);
  const dup = findDuplicate(others, url, tabId, settings.dedupeExclude);
  if (!dup?.id) return;

  if (settings.dedupe === 'ask') {
    await setLocal('pendingDup', { newTabId: tabId, existingTabId: dup.id, url, title: dup.title ?? url, prevUrl: prev ?? null, at: Date.now() });
    return;
  }
  await resolveDuplicate(tabId, dup.id, prev);
}

/**
 * 既存タブを今のウィンドウ・今のスペースへ寄せて切り替え、新しく開いた側を片付ける。
 * 別ウィンドウなら移し、別スペースなら今のスペースへ付け替える（決定事項3）
 */
export async function resolveDuplicate(newTabId: number, existingTabId: number, prevUrl: string | undefined) {
  const [tab, existing] = await Promise.all([
    chrome.tabs.get(newTabId).catch(() => null), chrome.tabs.get(existingTabId).catch(() => null),
  ]);
  if (!tab || !existing) return;
  const windowId = tab.windowId;
  const space = await activeSpaceOf(windowId);

  if (space && !existing.pinned) {
    const recs = await getLocal('tabs');
    const rec = recs[String(existingTabId)];
    recs[String(existingTabId)] = { ...rec, space, lastActive: rec?.lastActive ?? Date.now() };
    await setLocal('tabs', recs);
  }
  if (existing.windowId !== windowId) await chrome.tabs.move(existingTabId, { windowId, index: -1 });
  await chrome.tabs.update(existingTabId, { active: true });

  if (cleanupForDuplicate(prevUrl, tab.url ?? '') === 'back') {
    ignoreUntil.set(newTabId, Date.now() + 2000);
    await chrome.tabs.goBack(newTabId).catch(() => chrome.tabs.remove(newTabId));
  } else {
    await chrome.tabs.remove(newTabId);
  }
  if (space) await switchSpace(windowId, space);
}

/** 「確認する」モードで、パネルから返事が来たとき */
export async function answerDuplicate(accept: boolean) {
  const p = await getLocal('pendingDup');
  await setLocal('pendingDup', null);
  if (p && accept) await resolveDuplicate(p.newTabId, p.existingTabId, p.prevUrl ?? undefined);
}
