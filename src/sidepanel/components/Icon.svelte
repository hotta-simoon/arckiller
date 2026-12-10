<script lang="ts">
  // サイトのアイコン（F-30・F-31・F-32）。
  // タブが開いていれば、そのタブの今のアイコン（Gmail の未読数入りなど）を出し、タイトルから読んだ未読数を重ねる。
  // タブが閉じているときだけ Chrome の _favicon キャッシュを使う
  import { faviconUrl } from '../../lib/bookmarks';
  import { badgeText, parseUnread } from '../../lib/logic/unread';

  let { url, tab, size = 16 }: { url: string; tab?: chrome.tabs.Tab | null; size?: number } = $props();

  /** パネルから読めるアイコンだけ使う（chrome:// などは読めないのでキャッシュに任せる） */
  const live = $derived(tab?.favIconUrl && /^(https?|data):/i.test(tab.favIconUrl) ? tab.favIconUrl : null);
  const cached = $derived(faviconUrl(url || tab?.url || '', size * 2));
  let failed = $state<string | null>(null);
  const src = $derived(live && failed !== live ? live : cached);
  const unread = $derived(tab ? parseUnread(tab.title) : null);
</script>

<span class="icon" style="--s:{size}px">
  <img {src} alt="" width={size} height={size} onerror={() => { if (src === live) failed = live; }} />
  {#if unread}<span class="badge" aria-label="{unread} unread">{badgeText(unread)}</span>{/if}
</span>

<style>
  .icon { position: relative; flex: none; display: inline-flex; width: var(--s); height: var(--s); }
  img { width: 100%; height: 100%; object-fit: contain; }
  .badge { position: absolute; top: -5px; right: -7px; min-width: 13px; height: 13px; padding: 0 3px; box-sizing: border-box;
    border-radius: 7px; background: #e5484d; color: #fff; font-size: 9px; font-weight: 700; line-height: 13px; text-align: center;
    box-shadow: 0 0 0 1.5px var(--panel); pointer-events: none; }
</style>
