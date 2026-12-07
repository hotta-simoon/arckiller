<script lang="ts">
  // スペース名と色。名前を押すと色を選べる（F-13）。右クリックで名前変更・新しいフォルダ・並べ替え・削除
  import { COLOR_CSS, TAB_COLORS, type TabColor } from '../../lib/colors';
  import { spaceMenu } from '../actions';
  import { t } from '../../lib/i18n';
  import { menu } from '../menu.svelte';
  import { panel, type SpaceInfo } from '../state.svelte';
  import RenameInput from './RenameInput.svelte';

  let { space }: { space: SpaceInfo } = $props();
  let open = $state(false);

  async function pick(c: TabColor) {
    open = false;
    await panel.setColor(space.name, c);
  }
  function onKey(e: KeyboardEvent) { if (e.key === 'Escape') open = false; }
</script>

<div class="head" role="presentation" oncontextmenu={(e) => menu.show(e, spaceMenu(space, () => (open = true)))}>
  {#if panel.renaming === space.id}
    <div class="name editing"><RenameInput id={space.id} value={space.name} /></div>
  {:else}
    <button class="name" onclick={() => (open = !open)} ondblclick={() => (panel.renaming = space.id)} aria-expanded={open} title={t('spaceNameHint')}>
      <span class="t">{space.name}</span>
    </button>
  {/if}
  {#if open}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="pop" onkeydown={onKey}>
      {#each TAB_COLORS as c}
        <button class="sw" class:sel={space.tabColor === c} style="--c:{COLOR_CSS[c]}" onclick={() => pick(c)}
          aria-label={c} title={c}></button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .head { position: relative; padding: 2px 0 4px; }
  .name { display: flex; align-items: center; gap: 8px; border: 0; background: transparent; font-size: 13px;
    font-weight: 700; padding: 6px 10px; max-width: 100%; }
  .name .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name:hover:not(.editing) { background: color-mix(in srgb, var(--text) 7%, transparent); }
  .editing { width: 100%; }
  .pop { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px; margin: 2px 6px 6px; background: var(--panel);
    border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 4px 14px rgb(0 0 0 / 0.12); }
  .sw { width: 22px; height: 22px; padding: 0; border-radius: 50%; background: var(--c); border: 2px solid transparent; }
  .sw.sel { border-color: var(--text); }
</style>
