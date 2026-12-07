<script lang="ts">
  import { t } from '../../lib/i18n';
  import { toasts } from '../toast.svelte';

  // Cmd/Ctrl+Z でも取り消せる
  function onKey(e: KeyboardEvent) {
    if (toasts.current?.undo && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !(e.target as HTMLElement).closest('input, textarea')) {
      e.preventDefault();
      toasts.runUndo();
    }
  }
</script>

<svelte:window onkeydown={onKey} />

{#if toasts.current}
  {#key toasts.current.id}
    <div class="toast" role="status">
      <span class="msg">{toasts.current.message}</span>
      {#if toasts.current.undo}<button class="undo" onclick={() => toasts.runUndo()}>{t('undo')}</button>{/if}
      <button class="x" onclick={() => toasts.dismiss()} aria-label={t('dismiss')}>×</button>
      <span class="bar"></span>
    </div>
  {/key}
{/if}

<style>
  .toast { position: relative; overflow: hidden; display: flex; align-items: center; gap: 8px; margin: 0 8px 6px;
    padding: 8px 8px 8px 12px; border-radius: 10px; background: var(--text); color: var(--bg); font-size: 12px; }
  .msg { flex: 1; min-width: 0; }
  .undo { border: 0; background: transparent; color: inherit; font-weight: 700; text-decoration: underline; padding: 2px 4px; }
  .x { border: 0; background: transparent; color: inherit; opacity: 0.7; padding: 0 4px; font-size: 14px; }
  .bar { position: absolute; left: 0; bottom: 0; height: 2px; width: 100%; background: currentColor; opacity: 0.4;
    transform-origin: left; animation: shrink 5s linear forwards; }
  @keyframes shrink { to { transform: scaleX(0); } }
</style>
