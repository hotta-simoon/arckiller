<script lang="ts">
  // 検索結果（全スペースのブックマークと、全ウィンドウのタブ）
  import { faviconUrl } from '../../lib/bookmarks';
  import { t } from '../../lib/i18n';
  import { panel } from '../state.svelte';

  const bookmarks = $derived(panel.hits.filter((h) => h.kind === 'bookmark'));
  const tabs = $derived(panel.hits.filter((h) => h.kind === 'tab'));
  const colorOf = (space: string) => panel.spaces.find((s) => s.name === space)?.color;
</script>

<div class="results">
  {#if panel.hits.length === 0}
    <p class="muted none">{t('noResults')}</p>
  {/if}
  {#if bookmarks.length}
    <div class="label">{t('bookmarks')}</div>
    {#each bookmarks as h}
      {#if h.kind === 'bookmark'}
        <button class="hit" data-nav onclick={() => panel.openHit(h)} title={h.url}>
          <img src={faviconUrl(h.url)} alt="" width="16" height="16" />
          <span class="t">{h.title}</span>
          <span class="where"><b style="color:{colorOf(h.space)}">{h.space}</b>{h.path.length ? ' › ' + h.path.join(' › ') : ''}</span>
        </button>
      {/if}
    {/each}
  {/if}
  {#if tabs.length}
    <div class="label">{t('openTabs')}</div>
    {#each tabs as h}
      {#if h.kind === 'tab'}
        <button class="hit" data-nav onclick={() => panel.openHit(h)} title={h.url}>
          <img src={faviconUrl(h.url)} alt="" width="16" height="16" />
          <span class="t">{h.title}</span>
          {#if h.windowId !== panel.windowId}<span class="where">{t('otherWindow')}</span>{/if}
        </button>
      {/if}
    {/each}
  {/if}
</div>

<style>
  .results { height: 100%; overflow-y: auto; padding: 0 6px 12px; }
  .label { font-size: 11px; color: var(--muted); margin: 8px 6px 2px; }
  .none { margin: 8px; }
  .hit { display: flex; align-items: center; gap: 9px; width: 100%; height: 34px; padding: 0 10px; font-size: 14px; border: 0;
    background: transparent; border-radius: 6px; text-align: left; }
  .hit:hover, .hit:focus-visible { background: color-mix(in srgb, var(--accent) 16%, transparent); outline: none; }
  .hit img { flex: none; }
  .t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .where { flex: none; max-width: 45%; display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--muted);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
