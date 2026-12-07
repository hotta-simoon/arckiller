// 重複タブの判定（F-15〜17）。URL は完全一致、除外はホスト名で照合する

/** 重複判定の対象か。chrome:// や新規タブ、拡張機能のページは対象外 */
export function isDedupeTarget(url: string | undefined): url is string {
  return !!url && /^(https?|file):/i.test(url);
}

export function hostOf(url: string): string | null {
  try { return new URL(url).hostname.toLowerCase(); } catch { return null; }
}

/** 除外リストのホスト名に一致するか（サブドメインも含む） */
export function isExcluded(url: string, exclude: readonly string[]): boolean {
  const host = hostOf(url);
  if (!host) return false;
  return exclude.some((raw) => {
    const e = raw.trim().toLowerCase().replace(/^\*\./, '');
    return !!e && (host === e || host.endsWith('.' + e));
  });
}

export interface TabLike { id?: number; url?: string; pendingUrl?: string }

/** url と完全一致する別のタブを返す。selfId は判定中のタブ自身 */
export function findDuplicate<T extends TabLike>(tabs: readonly T[], url: string, selfId: number | undefined, exclude: readonly string[] = []): T | undefined {
  if (!isDedupeTarget(url) || isExcluded(url, exclude)) return undefined;
  return tabs.find((t) => t.id !== selfId && (t.url ?? t.pendingUrl) === url);
}

/**
 * 重複したタブ（新しく開いた側）をどう片付けるか。
 * - 直前が新規タブなど（重複判定の対象外の URL）→ 閉じる
 * - 直前が普通のページ、または分からない → 「戻る」で直前のページへ（戻れなければ閉じる）
 *   同じタブの中で移動してきた場合に、元のページを失わないため
 */
export function cleanupForDuplicate(prevUrl: string | undefined, url: string): 'close' | 'back' {
  if (prevUrl !== undefined && prevUrl !== url && !isDedupeTarget(prevUrl)) return 'close';
  return 'back';
}
