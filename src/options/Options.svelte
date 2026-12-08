<script lang="ts">
  // 設定ページ。M5 では重複防止（F-16・F-17）だけ。ショートカットなどは M7・M8 で足す
  import { onMount } from 'svelte';
  import { t } from '../lib/i18n';
  import { getSync, setSync, syncDefaults, type DedupeMode, type Settings } from '../lib/storage';

  let settings = $state<Settings | null>(null);
  let excludeText = $state('');
  let saved = $state(false);
  let commands = $state<chrome.commands.Command[]>([]);
  const openShortcuts = () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });

  onMount(async () => {
    settings = { ...syncDefaults.settings, ...(await getSync('settings')) };
    excludeText = settings.dedupeExclude.join('\n');
    commands = await chrome.commands.getAll();
  });

  async function save() {
    if (!settings) return;
    settings.dedupeExclude = excludeText.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
    await setSync('settings', $state.snapshot(settings));
    saved = true;
    setTimeout(() => (saved = false), 1500);
  }

  const modes: { value: DedupeMode; label: string; note: string }[] = [
    { value: 'auto', label: t('dedupeAuto'), note: t('dedupeAutoNote') },
    { value: 'ask', label: t('dedupeAsk'), note: t('dedupeAskNote') },
    { value: 'off', label: t('dedupeOff'), note: t('dedupeOffNote') },
  ];
  const displays: { value: Settings['display']; label: string; note: string }[] = [
    { value: 'panel', label: t('displayPanel'), note: t('displayPanelNote') },
    { value: 'window', label: t('displayWindow'), note: t('displayWindowNote') },
  ];
</script>

<main>
  <h1>{t('settings')}</h1>
  <section>
    <h2>{t('shortcuts')}</h2>
    <table>
      <tbody>
        {#each commands as c}
          <tr><td>{c.name === '_execute_action' ? t('openPanel') : c.description}</td><td><kbd>{c.shortcut || t('unassigned')}</kbd></td></tr>
        {/each}
      </tbody>
    </table>
    <button onclick={openShortcuts}>{t('editShortcuts')}</button>
    <h3>{t('panelKeys')}</h3>
    <p class="muted">{t('panelKeysNote')}</p>
  </section>
  {#if settings}
    <section>
      <h2>{t('displayTitle')}</h2>
      {#each displays as m}
        <label class="opt">
          <input type="radio" name="display" value={m.value} bind:group={settings.display} onchange={save} />
          <span><b>{m.label}</b><br /><span class="muted">{m.note}</span></span>
        </label>
      {/each}
    </section>
    <section>
      <h2>{t('dedupeTitle')}</h2>
      <p class="muted">{t('dedupeLead')}</p>
      {#each modes as m}
        <label class="opt">
          <input type="radio" name="dedupe" value={m.value} bind:group={settings.dedupe} onchange={save} />
          <span><b>{m.label}</b><br /><span class="muted">{m.note}</span></span>
        </label>
      {/each}
      <h3>{t('dedupeExclude')}</h3>
      <p class="muted">{t('dedupeExcludeNote')}</p>
      <textarea rows="5" bind:value={excludeText} onblur={save} placeholder="mail.google.com&#10;docs.google.com"></textarea>
      <div class="row"><button class="primary" onclick={save}>{t('save')}</button>{#if saved}<span class="ok">{t('saved')}</span>{/if}</div>
    </section>
  {/if}
</main>

<style>
  main { max-width: 560px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { font-size: 20px; }
  h2 { font-size: 15px; margin: 0 0 4px; }
  h3 { font-size: 13px; margin: 16px 0 4px; }
  section + section { margin-top: 16px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  td { padding: 6px 0; border-bottom: 1px solid var(--line); }
  td:last-child { text-align: right; }
  kbd { font: 12px ui-monospace, monospace; background: var(--bg); border: 1px solid var(--line); border-radius: 4px; padding: 1px 6px; }
  section { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 16px; }
  .opt { display: flex; gap: 8px; align-items: flex-start; padding: 6px 0; }
  .opt input { margin-top: 3px; }
  textarea { width: 100%; font: inherit; color: inherit; background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 8px; }
  .row { margin-top: 8px; }
</style>
