<script lang="ts">
  import { onMount } from 'svelte';
  import Header from './components/Header.svelte';
  import Footer from './components/Footer.svelte';
  import Favorites from './components/Favorites.svelte';
  import SpaceView from './components/SpaceView.svelte';
  import SearchResults from './components/SearchResults.svelte';
  import Toast from './components/Toast.svelte';
  import DupBanner from './components/DupBanner.svelte';
  import ContextMenu from './components/ContextMenu.svelte';
  import { panel } from './state.svelte';
  import { send } from '../lib/messages';
  import { t } from '../lib/i18n';
  import { createSpace } from './edit';
  import { menu } from './menu.svelte';

  let sw = $state<'?' | 'ok' | 'ng'>('?');
  let header: Header;

  onMount(() => {
    send('ping', {}).then(() => (sw = 'ok'), () => (sw = 'ng'));
    const off = panel.subscribe();

    // ショートカット（Alt+K）で検索へ。パネルが開いた直後と、開いている間の両方を受ける
    const onMsg = (m: { type?: string; windowId?: number }) => {
      if (m?.type === 'panel:focusSearch' && m.windowId === panel.windowId) header.focus();
    };
    chrome.runtime.onMessage.addListener(onMsg);
    (panel.windowId !== null ? Promise.resolve(panel.windowId) : chrome.windows.getCurrent().then((w) => w.id!)).then((windowId) =>
      send('consumeFocusSearch', { windowId }).then((yes) => { if (yes) setTimeout(() => header.focus(), 0); }, () => {}));
    return () => { off(); chrome.runtime.onMessage.removeListener(onMsg); };
  });

  /** 初回: 「その他のブックマーク › Spaces」と最初のスペースを作り、名前を付けてもらう */
  async function startFirstSpace() {
    const node = await createSpace();
    await panel.refresh();
    await panel.switchTo(node.title);
    panel.renaming = node.id;
  }

  /** ↑↓ で項目を移る。対象は表示中のスペース（または検索結果）の [data-nav] */
  function moveFocus(dir: 1 | -1) {
    const scope = panel.query.trim() ? 'main' : 'main .pane[aria-hidden="false"]';
    const items = [...document.querySelectorAll<HTMLElement>(`${scope} [data-nav]`)];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[i < 0 ? (dir > 0 ? 0 : items.length - 1) : Math.max(0, Math.min(items.length - 1, i + dir))].focus();
  }

  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (menu.open || el.closest('input, textarea, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); header.focus(); return; }
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      // キーボードから右クリックメニューを開く（選んでいる行の下に出す）
      const row = el.closest<HTMLElement>('[data-row], .head');
      if (!row) return;
      e.preventDefault();
      const r = row.getBoundingClientRect();
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 24, clientY: r.bottom }));
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); moveFocus(e.key === 'ArrowDown' ? 1 : -1); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && el.closest('[data-row]')) {
      // 開いているタブを閉じる（ブックマークは残る）
      el.closest('[data-row]')!.querySelector<HTMLButtonElement>('.close')?.click();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { panel.step(e.key === 'ArrowRight' ? 1 : -1); return; }
    const n = Number(e.key);
    if (n >= 1 && n <= 9 && panel.spaces[n - 1]) panel.switchTo(panel.spaces[n - 1].name);
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="shell" style="--space:{panel.active?.color ?? 'var(--accent)'}">
  <Header bind:this={header} />
  {#if panel.loaded}<Favorites />{/if}
  <main>
    {#if !panel.loaded}
      <p class="muted pad">…</p>
    {:else if panel.query.trim()}
      <SearchResults />
    {:else if panel.spaces.length === 0}
      <div class="pad">
        <p>{t('noSpaces')}</p>
        <button class="primary" onclick={startFirstSpace}>{t('createFirstSpace')}</button>
      </div>
    {:else}
      <SpaceView />
    {/if}
  </main>
  <DupBanner />
  <Toast />
  <Footer spaces={panel.spaces} activeId={panel.active?.id ?? null} onselect={(s) => panel.switchTo(s.name)} />
  {#if sw === 'ng'}<div class="msg ng">{t('swDisconnected')}</div>{/if}
  {#if panel.error}<div class="msg ng">{panel.error}</div>{/if}
</div>
<ContextMenu />

<style>
  .shell { display: flex; flex-direction: column; height: 100vh;
    background: color-mix(in srgb, var(--space) 10%, var(--bg)); transition: background-color 0.22s ease; }
  main { flex: 1; min-height: 0; overflow: hidden; }
  .pad { padding: 0 12px; }
  .msg { font-size: 11px; padding: 2px 8px; }
  :global(main [data-nav]:focus-visible) { outline: 2px solid var(--accent); outline-offset: -2px; }
</style>
