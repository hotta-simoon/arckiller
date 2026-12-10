<script lang="ts">
  // お気に入り（F-25）。Spaces フォルダ直下のブックマークを、スペースに関係なく上部にアイコンで並べる。
  // 開いたタブは Chrome の固定タブになる。ドラッグで並べ替え、ブックマークやタブを落とすと追加
  import type { BNode } from '../../lib/bookmarks';
  import { t } from '../../lib/i18n';
  import { favoriteMenu } from '../actions';
  import { dnd } from '../dnd.svelte';
  import { bookmarkTab, move } from '../edit';
  import { menu } from '../menu.svelte';
  import { panel } from '../state.svelte';
  import Icon from './Icon.svelte';
  import RenameInput from './RenameInput.svelte';

  let hot = $state<{ id: string; side: 'before' | 'after' } | 'end' | null>(null);

  /** スペース（フォルダ）は落とせない。Spaces 直下に入ると新しいスペースになってしまうため */
  const canDrop = () => !!dnd.drag && (dnd.drag.kind === 'bookmark' || dnd.drag.kind === 'tab') && !!panel.rootId;
  const showZone = $derived(panel.favorites.length === 0 && canDrop());
  const renamingFav = $derived(panel.favorites.find((f) => f.id === panel.renaming));

  function overTile(e: DragEvent, b: BNode) {
    if (!canDrop() || (dnd.drag?.kind === 'bookmark' && dnd.drag.id === b.id)) return;
    e.preventDefault();
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    hot = { id: b.id, side: e.clientX - r.left < r.width / 2 ? 'before' : 'after' };
  }
  function overArea(e: DragEvent) {
    if (!canDrop()) return;
    e.preventDefault();
    hot = 'end';
  }
  function drop(e: DragEvent, b?: BNode) {
    if (!canDrop()) return;
    e.preventDefault();
    e.stopPropagation();
    const d = dnd.drag!;
    const index = b && hot && hot !== 'end' ? b.index! + (hot.side === 'after' ? 1 : 0) : undefined;
    hot = null;
    dnd.end();
    if (d.kind === 'tab') bookmarkTab({ id: d.tabId, url: d.url, title: d.title }, panel.rootId!, index);
    else if (d.kind === 'bookmark') move(d.id, panel.rootId!, index);
  }
  function middle(e: MouseEvent, b: BNode) {
    if (e.button === 1 && panel.tabByBookmark.has(b.id)) { e.preventDefault(); panel.closeBookmark(b.id); }
  }
</script>

{#if panel.favorites.length || showZone}
  <div class="favs" class:zone={showZone} class:hot-end={hot === 'end'} role="toolbar" tabindex="-1" aria-label={t('favorites')}
    ondragover={overArea} ondragleave={(e) => { if (e.currentTarget === e.target) hot = null; }} ondrop={(e) => drop(e)}>
    {#if showZone}
      <span class="hint">{t('dropToFavorites')}</span>
    {/if}
    {#each panel.favorites as b (b.id)}
      {@const tab = panel.tabByBookmark.get(b.id)}
      <button class="tile" class:open={!!tab} class:active={tab?.active && tab.windowId === panel.windowId}
        class:drop-before={hot !== 'end' && hot?.id === b.id && hot.side === 'before'}
        class:drop-after={hot !== 'end' && hot?.id === b.id && hot.side === 'after'}
        title="{b.title}&#10;{b.url}" aria-label={b.title || b.url}
        onclick={() => panel.openBookmark(b.id)} onauxclick={(e) => middle(e, b)} onmousedown={(e) => { if (e.button === 1) e.preventDefault(); }}
        oncontextmenu={(e) => menu.show(e, favoriteMenu(b, !!tab))}
        draggable="true" ondragstart={(e) => dnd.start(e, { kind: 'bookmark', id: b.id })} ondragend={() => { dnd.end(); hot = null; }}
        ondragover={(e) => overTile(e, b)} ondrop={(e) => drop(e, b)}>
        <span class="ico"><Icon url={b.url ?? ''} {tab} size={20} /></span>
      </button>
    {/each}
  </div>
  {#if renamingFav}
    <div class="rename"><RenameInput id={renamingFav.id} value={renamingFav.title} /></div>
  {/if}
{/if}

<style>
  .favs { display: grid; grid-template-columns: repeat(auto-fill, minmax(52px, 1fr)); gap: 6px; padding: 2px 8px 8px; }
  .favs.zone { display: flex; align-items: center; justify-content: center; min-height: 44px; margin: 0 8px 8px; padding: 0;
    border: 1px dashed color-mix(in srgb, var(--text) 30%, transparent); border-radius: 10px; }
  .favs.zone.hot-end { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .favs.hot-end:not(.zone) { background: color-mix(in srgb, var(--accent) 8%, transparent); border-radius: 10px; }
  .hint { font-size: 11px; color: var(--muted); }
  .tile { position: relative; display: flex; align-items: center; justify-content: center; height: 44px; padding: 0;
    border: 0; border-radius: 10px; background: color-mix(in srgb, var(--text) 6%, transparent); }
  .tile .ico { display: inline-flex; opacity: 0.55; filter: grayscale(0.4); transition: opacity 0.15s; }
  .tile.open .ico { opacity: 1; filter: none; }
  .tile:hover { background: color-mix(in srgb, var(--text) 11%, transparent); }
  .tile.active { background: color-mix(in srgb, var(--panel) 85%, var(--space)); box-shadow: 0 1px 3px rgb(0 0 0 / 0.15),
    inset 0 0 0 1px color-mix(in srgb, var(--space) 45%, transparent); }
  .drop-before::before, .drop-after::after { content: ''; position: absolute; top: 4px; bottom: 4px; width: 2px;
    border-radius: 1px; background: var(--accent); }
  .drop-before::before { left: -4px; }
  .drop-after::after { right: -4px; }
  .rename { display: flex; padding: 0 8px 8px; }
</style>
