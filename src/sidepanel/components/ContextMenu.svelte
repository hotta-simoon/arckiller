<script lang="ts">
  import { menu, type MenuItem } from '../menu.svelte';

  let el = $state<HTMLDivElement>();
  let pos = $state({ x: 0, y: 0 });

  // 画面からはみ出さないよう位置を詰める
  $effect(() => {
    const o = menu.open;
    if (!o || !el) return;
    const r = el.getBoundingClientRect();
    pos = { x: Math.max(4, Math.min(o.x, innerWidth - r.width - 4)), y: Math.max(4, Math.min(o.y, innerHeight - r.height - 4)) };
    el.querySelector<HTMLButtonElement>('button')?.focus();
  });

  async function run(item: MenuItem) {
    menu.close();
    await item.action?.();
  }
  function onKey(e: KeyboardEvent) {
    if (!menu.open) return;
    if (e.key === 'Escape') { e.preventDefault(); menu.close(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const btns = [...(el?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    btns[(i + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length]?.focus();
  }
</script>

<svelte:window onkeydown={onKey} onblur={() => menu.close()} />

{#snippet items(list: MenuItem[], depth: number)}
  {#each list as item}
    {#if item.children}
      <div class="group" style="--d:{depth}">{item.label}</div>
      {@render items(item.children, depth + 1)}
    {:else}
      <button class:danger={item.danger} style="--d:{depth}" role="menuitem" onclick={() => run(item)}>{item.label}</button>
    {/if}
  {/each}
{/snippet}

{#if menu.open}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="backdrop" onclick={() => menu.close()} oncontextmenu={(e) => { e.preventDefault(); menu.close(); }}></div>
  <div class="menu" role="menu" bind:this={el} style="left:{pos.x}px; top:{pos.y}px">
    {@render items(menu.open.items, 0)}
  </div>
{/if}

<style>
  .backdrop { position: fixed; inset: 0; z-index: 50; }
  .menu { position: fixed; z-index: 51; min-width: 170px; max-width: calc(100vw - 8px); max-height: calc(100vh - 8px); overflow: auto;
    padding: 4px; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 8px 24px rgb(0 0 0 / 0.18); }
  button { display: block; width: 100%; text-align: left; border: 0; background: transparent; padding: 6px 10px;
    padding-left: calc(10px + var(--d) * 12px); border-radius: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  button:hover, button:focus-visible { background: var(--accent); color: #fff; outline: none; }
  .danger { color: var(--ng); }
  .group { padding: 6px 10px 2px; padding-left: calc(10px + var(--d) * 12px); font-size: 11px; color: var(--muted); }
</style>
