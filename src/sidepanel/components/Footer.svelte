<script lang="ts">
  // スペース切り替えのアイコン列。ドラッグで並べ替え、ブックマークやタブを落とすとそのスペースへ移す
  import { t } from '../../lib/i18n';
  import { dnd } from '../dnd.svelte';
  import { createSpace, move } from '../edit';
  import { panel, type SpaceInfo } from '../state.svelte';

  let { spaces, activeId, onselect }: { spaces: SpaceInfo[]; activeId: string | null; onselect: (s: SpaceInfo) => void } = $props();
  let hot = $state<string | null>(null);

  function over(e: DragEvent, s: SpaceInfo) {
    if (!dnd.drag) return;
    e.preventDefault();
    hot = s.id;
  }
  function drop(e: DragEvent, s: SpaceInfo) {
    const d = dnd.drag;
    hot = null;
    dnd.end();
    if (!d) return;
    e.preventDefault();
    if (d.kind === 'space') {
      if (d.id !== s.id) move(d.id, s.node.parentId!, d.index < s.node.index! ? s.node.index! + 1 : s.node.index!);
    } else if (d.kind === 'tab') panel.moveTabToSpace(d.tabId, s.name);
    else move(d.id, s.id);
  }

  async function add() {
    const node = await createSpace();
    // ブックマークの変化が反映されてから切り替え、すぐ名前を付けられるようにする
    setTimeout(async () => { await panel.refresh(); await panel.switchTo(node.title); panel.renaming = node.id; }, 50);
  }
</script>

<footer>
  <div class="spaces">
    {#each spaces as s, i (s.id)}
      <button class="space" class:on={s.id === activeId} class:hot={hot === s.id} class:unread={panel.unreadSpaces.has(s.name)} style="--c:{s.color}" onclick={() => onselect(s)}
        title="{s.name}（{i + 1}）" aria-label={s.name} aria-pressed={s.id === activeId}
        draggable="true" ondragstart={(e) => dnd.start(e, { kind: 'space', id: s.id, index: s.node.index! })} ondragend={() => { dnd.end(); hot = null; }}
        ondragover={(e) => over(e, s)} ondragleave={() => (hot = null)} ondrop={(e) => drop(e, s)}></button>
    {/each}
    <button class="icon" title={t('addSpace')} aria-label={t('addSpace')} onclick={add}>＋</button>
  </div>
  <button class="icon" title={t('settings')} aria-label={t('settings')} onclick={() => chrome.runtime.openOptionsPage()}>⚙</button>
</footer>

<style>
  footer { display: flex; align-items: center; justify-content: space-between; padding: 8px; border-top: 1px solid var(--line); }
  .spaces { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .space { width: 14px; height: 14px; padding: 0; border-radius: 50%; border: 2px solid transparent;
    background: color-mix(in srgb, var(--c) 45%, transparent); }
  .space { position: relative; }
  /* 未読のあるスペース（F-33）: 右上に赤い点 */
  .space.unread::after { content: ''; position: absolute; top: -4px; right: -4px; width: 7px; height: 7px; border-radius: 50%;
    background: #e5484d; box-shadow: 0 0 0 1.5px var(--bg); }
  .space.on { background: var(--c); border-color: color-mix(in srgb, var(--c) 40%, var(--text)); }
  .space.hot { transform: scale(1.5); border-color: var(--accent); }
  .icon { width: 32px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--muted);
    font-size: 20px; line-height: 1; }
  .icon:hover { background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); }
</style>
