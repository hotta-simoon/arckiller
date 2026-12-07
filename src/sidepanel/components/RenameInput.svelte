<script lang="ts">
  // その場で名前を変える入力欄。Enter・フォーカスが外れたら確定、Esc で取り消し
  import { rename } from '../edit';
  import { t } from '../../lib/i18n';
  import { panel } from '../state.svelte';

  let { id, value }: { id: string; value: string } = $props();
  // 編集を始めたときの名前から始める（後から value が変わっても入力中の文字は変えない）
  // svelte-ignore state_referenced_locally
  let text = $state(value);
  let done = false;

  function finish(save: boolean) {
    if (done) return;
    done = true;
    if (save && text.trim() && text.trim() !== value) rename(id, text);
    panel.renaming = null;
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    e.stopPropagation(); // 数字キーでのスペース切り替えなどを止める
  }
  function init(el: HTMLInputElement) { el.focus(); el.select(); }
</script>

<input use:init bind:value={text} onkeydown={onKey} onblur={() => finish(true)} aria-label={t('name')} />

<style>
  input { flex: 1; min-width: 0; font: inherit; color: var(--text); background: var(--panel); border: 1px solid var(--accent);
    border-radius: 6px; padding: 3px 6px; margin: 0 4px; }
</style>
