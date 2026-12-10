<script lang="ts">
  // スペースの中のフォルダとブックマーク（F-07〜F-10・F-12・F-14・F-22）
  import { faviconUrl } from '../../lib/bookmarks';
  import { FOLDER_COLORS, cssColor } from '../../lib/colors';
  import { t } from '../../lib/i18n';
  import { flattenSpace, type Row } from '../../lib/logic/tree';
  import { bookmarkMenu, folderMenu } from '../actions';
  import { dnd, dropPos } from '../dnd.svelte';
  import { bookmarkTab, createFolder, move } from '../edit';
  import { menu } from '../menu.svelte';
  import { panel, type SpaceInfo } from '../state.svelte';
  import Icon from './Icon.svelte';
  import RenameInput from './RenameInput.svelte';

  let { space }: { space: SpaceInfo } = $props();
  const rows = $derived(flattenSpace(space.node, { colors: panel.colors, expanded: panel.expanded, spaceColor: space.tabColor }));
  let picking = $state<string | null>(null);

  function pick(path: string, c: string | null) {
    picking = null;
    panel.setFolderColor(path, c);
  }

  // ---- ドラッグ＆ドロップ ----
  function canDrop(r: Row | null) {
    const d = dnd.drag;
    if (!d || d.kind === 'space') return false;
    if (r && (d.kind === 'bookmark' || d.kind === 'folder') && d.id === r.id) return false;
    return true;
  }
  function over(e: DragEvent, r: Row) {
    if (!canDrop(r)) return;
    e.preventDefault();
    dnd.over = { id: r.id, pos: dropPos(e, r.kind === 'folder') };
  }
  /** 行に落としたとき: 前・後ろ・フォルダの中へ */
  function drop(e: DragEvent, r: Row) {
    if (!canDrop(r) || !dnd.over) return;
    e.preventDefault();
    const pos = dnd.over.pos;
    const target = pos === 'into' ? { parentId: r.id, index: undefined } : { parentId: r.parentId, index: pos === 'before' ? r.index : r.index + 1 };
    place(target.parentId, target.index);
  }
  /** ツリーの下の空きに落としたとき: スペースの最後へ */
  function overEnd(e: DragEvent) {
    if (!canDrop(null)) return;
    e.preventDefault();
    dnd.over = { id: `end:${space.id}`, pos: 'after' };
  }
  function dropEnd(e: DragEvent) {
    if (!canDrop(null)) return;
    e.preventDefault();
    place(space.id, undefined);
  }
  function place(parentId: string, index: number | undefined) {
    const d = dnd.drag;
    dnd.end();
    if (!d) return;
    if (d.kind === 'tab') bookmarkTab({ id: d.tabId, url: d.url, title: d.title }, parentId, index);
    else if (d.kind === 'bookmark' || d.kind === 'folder') move(d.id, parentId, index);
  }
  const mark = (id: string) => (dnd.over?.id === id ? dnd.over.pos : null);

  async function newFolderAtEnd(e: MouseEvent) {
    menu.show(e, [{ label: t('newFolder'), action: async () => { const f = await createFolder(space.id); panel.renaming = f.id; } }]);
  }
</script>

<div class="tree" role="tree">
  {#each rows as r (r.id)}
    {#if r.kind === 'folder'}
      <div data-row class="row folder drop-{mark(r.id)}" class:sub={r.depth > 0} style="--d:{r.depth}; --c:{cssColor(r.color)}" role="treeitem" tabindex="-1" aria-expanded={r.expanded} aria-selected="false"
        draggable={panel.renaming !== r.id} ondragstart={(e) => dnd.start(e, { kind: 'folder', id: r.id })} ondragend={() => dnd.end()}
        ondragover={(e) => over(e, r)} ondrop={(e) => drop(e, r)}
        oncontextmenu={(e) => menu.show(e, folderMenu(r, space, () => (picking = r.path)))}>
        {#each r.guides as g, i}<span class="guide" style="--i:{i}; --g:{cssColor(g)}"></span>{/each}
        {#if panel.renaming === r.id}
          <span class="chev lead" class:open={r.expanded}>›</span>
          <RenameInput id={r.id} value={r.title} />
        {:else}
          <button class="label" data-nav onclick={() => panel.toggleFolder(r.path)}>
            <span class="chev" class:open={r.expanded}>›</span>
            <span class="t">{r.title}</span>
            {#if !r.expanded && panel.unreadFolders.has(r.id)}<span class="dot" aria-label="unread"></span>{/if}
            {#if !r.expanded && r.count}<span class="count">{r.count}</span>{/if}
          </button>
        {/if}
      </div>
      {#if picking === r.path}
        <div class="pop" style="--d:{r.depth}">
          {#each FOLDER_COLORS as c}
            <button class="sw" class:sel={r.ownColor && r.color === c} style="--c:{cssColor(c)}" onclick={() => pick(r.path, c)} aria-label={c} title={c}></button>
          {/each}
          <button class="inheritbtn" onclick={() => pick(r.path, null)}>{t('inheritColor')}</button>
        </div>
      {/if}
    {:else}
      {@const tab = panel.tabByBookmark.get(r.id)}
      <div data-row class="row bm drop-{mark(r.id)}" class:open={!!tab} class:active={tab?.active && tab.windowId === panel.windowId} style="--d:{r.depth}"
        role="treeitem" tabindex="-1" aria-selected={!!tab?.active}
        draggable={panel.renaming !== r.id} ondragstart={(e) => dnd.start(e, { kind: 'bookmark', id: r.id })} ondragend={() => dnd.end()}
        ondragover={(e) => over(e, r)} ondrop={(e) => drop(e, r)}
        oncontextmenu={(e) => menu.show(e, bookmarkMenu(r, space, !!tab))}>
        {#each r.guides as g, i}<span class="guide" style="--i:{i}; --g:{cssColor(g)}"></span>{/each}
        {#if panel.renaming === r.id}
          <img class="fav" src={faviconUrl(r.url)} alt="" width="16" height="16" />
          <RenameInput id={r.id} value={r.title} />
        {:else}
          <button class="label" data-nav onclick={() => panel.openBookmark(r.id)} title={r.url}>
            <Icon url={r.url} {tab} /><span class="t">{r.title}</span>
          </button>
          {#if tab && tab.url && tab.url !== r.url}
            <!-- ブックマークから別のページへ移ったら、元の URL に戻せる（F-11） -->
            <button class="close back" onclick={() => chrome.tabs.update(tab.id!, { url: r.url })} title={t('backToBookmark')} aria-label={t('backToBookmark')}>↺</button>
          {/if}
          {#if tab}
            <button class="close" onclick={() => panel.closeBookmark(r.id)} title={t('closeTab')} aria-label={t('closeTab')}>×</button>
          {/if}
        {/if}
      </div>
    {/if}
  {/each}
  <!-- 空きに落とすとスペースの最後へ。右クリックで新しいフォルダ -->
  <div class="end" class:dragging={!!dnd.drag && dnd.drag.kind !== 'space'} class:hot={mark(`end:${space.id}`)}
    role="presentation" ondragover={overEnd} ondrop={dropEnd} oncontextmenu={newFolderAtEnd}></div>
</div>

<style>
  /* 字下げは1段 16px。フォルダの色は、▸ の色と、中身の左に引く縦線で表す（■のアイコンは使わない） */
  .row { --indent: 16px; position: relative; display: flex; align-items: center; height: 32px; border-radius: 7px;
    padding-left: calc(var(--d) * var(--indent)); font-size: 13px; }
  .row:hover { background: color-mix(in srgb, var(--text) 7%, transparent); }
  .label { flex: 1; min-width: 0; height: 100%; display: flex; align-items: center; gap: 9px; padding: 0 10px;
    border: 0; background: transparent; color: inherit; font: inherit; font-weight: inherit; text-align: left; }
  .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  img { flex: none; }
  .fav { margin-left: 10px; }
  .guide { position: absolute; top: 0; bottom: 0; left: calc(var(--i) * var(--indent) + 17px); width: 2px;
    background: color-mix(in srgb, var(--g) 70%, transparent); pointer-events: none; }

  .folder { color: var(--text); font-weight: 600; }
  .chev { flex: none; width: 16px; text-align: center; font-size: 16px; line-height: 1; font-weight: 700;
    color: var(--c); transition: transform 0.15s ease; }
  .chev.open { transform: rotate(90deg); }
  /* サブフォルダは一段小さく、細く */
  .folder.sub { font-size: 12px; font-weight: 500; }
  .folder.sub .chev { font-size: 12px; }
  .chev.lead { margin-left: 10px; }
  /* 親フォルダはフォルダの色を薄く敷き、ブックマークと見分けやすくする。上に少し間をあける */
  .folder:not(.sub) { background: color-mix(in srgb, var(--c) 14%, transparent); margin-top: 6px; }
  .folder:not(.sub):first-child { margin-top: 0; }
  .folder:not(.sub):hover { background: color-mix(in srgb, var(--c) 22%, transparent); }
  .dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: #e5484d; margin-left: auto; }
  .dot + .count { margin-left: 6px; }
  .count { margin-left: auto; font-size: 11px; color: var(--muted); font-weight: 400; }

  .bm { color: var(--muted); }
  .bm.open { color: var(--text); font-weight: 400; }
  .bm.active { background: color-mix(in srgb, var(--space) 16%, transparent); }
  .close { flex: none; width: 26px; height: 26px; margin-right: 3px; padding: 0; border: 0; border-radius: 6px;
    background: transparent; color: var(--muted); font-size: 16px; line-height: 1; display: none; }
  /* ↺ と × はマウスを乗せたときだけ出す。隠れている間は場所も取らず、名前を広く見せる */
  .row:hover .close, .close:focus-visible { display: block; }
  .close.back { font-size: 15px; margin-right: 0; }
  .close:hover { background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text); }

  /* ドロップ位置の目印 */
  .drop-before::before, .drop-after::after { content: ''; position: absolute; left: calc(10px + var(--d) * var(--indent)); right: 4px;
    height: 2px; border-radius: 1px; background: var(--accent); }
  .drop-before::before { top: -1px; }
  .drop-after::after { bottom: -1px; }
  .row.drop-into.drop-into { background: color-mix(in srgb, var(--accent) 22%, transparent); outline: 1px solid var(--accent); }
  .end { height: 8px; border-radius: 6px; }
  .end.dragging { height: 30px; }
  .end.hot { background: color-mix(in srgb, var(--accent) 18%, transparent); }

  .pop { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 8px; margin: 2px 6px 6px calc(10px + var(--d) * 16px);
    background: var(--panel); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 4px 14px rgb(0 0 0 / 0.12); }
  .sw { width: 20px; height: 20px; padding: 0; border-radius: 50%; background: var(--c); border: 2px solid transparent; }
  .sw.sel { border-color: var(--text); }
  .inheritbtn { font-size: 11px; padding: 2px 6px; }
</style>
