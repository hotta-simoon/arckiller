<script lang="ts">
  // 検索欄（F-20）。/ やショートカット（Alt+K）でここへ移る。Esc で消す、↓ で結果へ、Enter で先頭を開く
  import { t } from '../../lib/i18n';
  import { panel } from '../state.svelte';

  let input: HTMLInputElement;
  export function focus() { input?.focus(); input?.select(); }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') { panel.query = ''; input.blur(); }
    else if (e.key === 'Enter' && panel.hits[0]) { e.preventDefault(); panel.openHit(panel.hits[0]); input.blur(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); document.querySelector<HTMLElement>('main [data-nav]')?.focus(); }
    e.stopPropagation();
  }
</script>

<header>
  <input bind:this={input} type="search" placeholder="{t('searchPlaceholder')}  /" bind:value={panel.query}
    onkeydown={onKey} aria-label={t('searchPlaceholder')} />
</header>

<style>
  header { display: flex; gap: 6px; padding: 8px; }
  input { flex: 1; min-width: 0; font: inherit; color: inherit; background: var(--panel); border: 1px solid var(--line);
    border-radius: 8px; padding: 5px 8px; }
  input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
</style>
