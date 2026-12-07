<script lang="ts">
  // 重複防止が「確認する」のときに出す（F-16）
  import { t } from '../../lib/i18n';
  import { panel } from '../state.svelte';
</script>

{#if panel.pendingDup}
  <div class="banner" role="alert">
    <div class="msg"><b>{t('dupFound')}</b><span class="title">{panel.pendingDup.title}</span></div>
    <div class="actions">
      <button class="primary" onclick={() => panel.answerDuplicate(true)}>{t('dupSwitch')}</button>
      <button onclick={() => panel.answerDuplicate(false)}>{t('dupKeep')}</button>
    </div>
  </div>
{/if}

<style>
  .banner { margin: 0 8px 6px; padding: 8px 10px; border-radius: 10px; background: var(--panel);
    border: 1px solid var(--accent); display: flex; flex-direction: column; gap: 6px; font-size: 12px; }
  .msg { display: flex; flex-direction: column; min-width: 0; }
  .title { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .actions { display: flex; gap: 6px; }
</style>
