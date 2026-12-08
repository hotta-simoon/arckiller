<script lang="ts">
  // スペースを横に並べ、トラックパッドの横スワイプで隣へ切り替える（F-04）
  import { onMount } from 'svelte';
  import { faviconUrl } from '../../lib/bookmarks';
  import { t } from '../../lib/i18n';
  import { tabMenu } from '../actions';
  import { dnd } from '../dnd.svelte';
  import { menu } from '../menu.svelte';
  import { panel } from '../state.svelte';
  import BookmarkTree from './BookmarkTree.svelte';
  import SpaceHeader from './SpaceHeader.svelte';

  /** 技術検証2で決めた、切り替えに必要な横方向の移動量 */
  const THRESHOLD = 50;
  /** 指を離した後の慣性スクロールで連続して切り替えないよう、イベントがこの時間途切れるまで待つ */
  const IDLE_MS = 180;
  /** 慣性の途中で横の動きがこの回数続けて強まったら、新しいスワイプとみなす（慣性は弱まる一方なので） */
  const RISING = 3;

  let area: HTMLDivElement;
  let acc = 0;
  let locked = false;
  let prevAbs = 0;
  let rising = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;

  function onWheel(e: WheelEvent) {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // 縦スクロールはそのまま
    e.preventDefault(); // ブラウザの「戻る」を止める
    clearTimeout(idle);
    idle = setTimeout(() => { acc = 0; locked = false; prevAbs = 0; rising = 0; }, IDLE_MS);
    const abs = Math.abs(e.deltaX);
    rising = abs > prevAbs && abs >= 4 ? rising + 1 : 0;
    prevAbs = abs;
    if (locked) {
      // 切り替えた後の慣性は無視する。ただし続けてスワイプしたら、慣性が終わるのを待たずに受け付ける
      if (rising < RISING) return;
      locked = false;
      acc = 0;
    }
    acc += e.deltaX;
    if (Math.abs(acc) >= THRESHOLD) {
      panel.step(acc > 0 ? 1 : -1); // 指を左へ（deltaX>0）→ 次のスペース
      locked = true;
      acc = 0;
      rising = 0;
    }
  }

  onMount(() => {
    // Svelte の onwheel は passive になるので、preventDefault できるよう自分で登録する
    area.addEventListener('wheel', onWheel, { passive: false });
    return () => area.removeEventListener('wheel', onWheel);
  });

  const activate = (tab: chrome.tabs.Tab) => chrome.tabs.update(tab.id!, { active: true }).then(() => panel.focusBrowser());
  const close = (tab: chrome.tabs.Tab) => chrome.tabs.remove(tab.id!);
  // タブバーの最後尾に開く（index は Chrome がタブ数までに丸める）
  const newTab = () => chrome.tabs.create({ windowId: panel.windowId ?? undefined, index: 10_000, active: true }).then(() => panel.focusBrowser());
</script>

<div class="viewport" bind:this={area}>
  <div class="strip" style="transform: translateX({-panel.activeIndex * 100}%)">
    {#each panel.spaces as s (s.id)}
      {@const today = panel.todayBySpace.get(s.name) ?? []}
      <section class="pane" style="--space:{s.color}" aria-hidden={s.id !== panel.active?.id} inert={s.id !== panel.active?.id}>
        <SpaceHeader space={s} />
        <BookmarkTree space={s} />
        <div class="sep">
          <span>{t('todayTabs')}</span>
          {#if today.length}<button class="clear" onclick={() => panel.clearToday(s.name)} title={t('clearTitle')}>{t('clear')}</button>{/if}
        </div>
        <!-- タブバーと同じ順に並べ、新しいタブは最後尾に足す（Arc と同じ）。フォルダへドラッグするとブックマークになる -->
        {#each today as tab (tab.id)}
          <div data-row class="item" class:active={tab.active} role="listitem" draggable="true"
            ondragstart={(e) => dnd.start(e, { kind: 'tab', tabId: tab.id!, url: tab.url, title: tab.title })} ondragend={() => dnd.end()}
            oncontextmenu={(e) => menu.show(e, tabMenu(tab, s))}>
            <button class="open" data-nav onclick={() => activate(tab)} title={tab.url}>
              <img src={faviconUrl(tab.url ?? '')} alt="" width="16" height="16" /><span>{tab.title || tab.url}</span>
            </button>
            <button class="close" onclick={() => close(tab)} title={t('closeTab')} aria-label={t('closeTab')}>×</button>
          </div>
        {/each}
        <button class="item newtab" data-nav onclick={newTab}><span class="plus">＋</span><span>{t('newTab')}</span></button>
      </section>
    {/each}
  </div>
</div>

<style>
  .viewport { height: 100%; overflow: hidden; }
  .strip { display: flex; height: 100%; transition: transform 0.22s ease; }
  .pane { flex: 0 0 100%; height: 100%; overflow-y: auto; padding: 0 8px 12px; }
  .sep { display: flex; align-items: center; justify-content: space-between; margin: 10px 10px 4px; padding-top: 8px;
    border-top: 1px solid var(--line); font-size: 11px; color: var(--muted); min-height: 30px; }
  .clear { font-size: 11px; padding: 1px 8px; border: 0; background: transparent; color: var(--muted); border-radius: 5px; }
  .clear:hover { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .item { display: flex; align-items: center; width: 100%; height: 32px; border-radius: 7px; color: var(--muted); font-size: 13px; }
  .item:hover { background: color-mix(in srgb, var(--text) 7%, transparent); }
  .item.active { color: var(--text); font-weight: 400; background: color-mix(in srgb, var(--space) 16%, transparent); }
  .open { flex: 1; min-width: 0; height: 100%; display: flex; gap: 9px; align-items: center; padding: 0 10px;
    border: 0; background: transparent; color: inherit; font: inherit; font-weight: inherit; text-align: left; }
  .open span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .open img { flex: none; }
  .close { flex: none; width: 26px; height: 26px; margin-right: 3px; padding: 0; border: 0; border-radius: 6px;
    background: transparent; color: var(--muted); font-size: 16px; line-height: 1; visibility: hidden; }
  .item:hover .close, .item.active .close, .close:focus-visible { visibility: visible; }
  .close:hover { background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text); }
  .newtab { gap: 9px; padding: 0 10px; border: 0; background: transparent; text-align: left; font: inherit; font-size: 12px; }
  .newtab .plus { width: 16px; text-align: center; }
</style>
