// パネルの状態（Svelte 5 runes）。Chrome から読み直して持つだけで、書き込みは SW に頼む
import { getSpacesData, type BNode } from '../lib/bookmarks';
import { COLOR_CSS, defaultSpaceColor, isTabColor, type TabColor } from '../lib/colors';
import { spaceOfTab } from '../lib/logic/assign';
import { indexBookmarks } from '../lib/logic/tree';
import { searchAll, type Hit } from '../lib/logic/search';
import { parseUnread } from '../lib/logic/unread';
import { send } from '../lib/messages';
import { getLocal, getSync, setSync, watch, type PendingDup } from '../lib/storage';
import { t } from '../lib/i18n';
import { toasts } from './toast.svelte';

export interface SpaceInfo { id: string; name: string; tabColor: TabColor; color: string; node: BNode }

/** 専用ウィンドウ方式では、対になるブラウザの windowId を URL で受け取る（?win=123） */
const pairedWindow = Number(new URLSearchParams(location.search).get('win')) || null;

class PanelState {
  /** 専用ウィンドウ（サイドバー）として開いているか */
  readonly inWindow = pairedWindow !== null;
  windowId = $state<number | null>(pairedWindow);
  spaces = $state.raw<SpaceInfo[]>([]);
  /** お気に入り（Spaces フォルダ直下のブックマーク）と、Spaces フォルダの ID */
  favorites = $state.raw<BNode[]>([]);
  rootId = $state<string | null>(null);
  /** 表示中のスペース名。切り替え中は SW の完了を待たずに先に変える */
  activeName = $state<string | null>(null);
  /** スペース名 → そのスペースの、ブックマークに紐付いていないタブ（このウィンドウ）＝今日のタブ */
  todayBySpace = $state.raw<Map<string, chrome.tabs.Tab[]>>(new Map());
  /** ブックマークID → 紐付いたタブ（全ウィンドウ） */
  tabByBookmark = $state.raw<Map<string, chrome.tabs.Tab>>(new Map());
  /** 未読のあるタブを含むスペース名（F-33。フッターの印） */
  unreadSpaces = $state.raw<Set<string>>(new Set());
  /** 未読のあるブックマークを中に持つフォルダの ID（閉じているフォルダに印を出す） */
  unreadFolders = $state.raw<Set<string>>(new Set());
  /** パス → 色（スペースはタブグループの色名、フォルダはパレットの色名） */
  colors = $state.raw<Record<string, string>>({});
  /** パス → フォルダを開いているか */
  expanded = $state.raw<Record<string, boolean>>({});
  /** 「確認する」モードの重複（このウィンドウのものだけ） */
  pendingDup = $state<PendingDup | null>(null);
  /** 検索欄の文字（F-20）。空でなければスペースの代わりに検索結果を出す */
  query = $state('');
  /** 全ウィンドウのタブ（検索用） */
  allTabs = $state.raw<chrome.tabs.Tab[]>([]);
  hits = $derived<Hit[]>(this.query.trim() ? searchAll([{ id: 'favorites', title: t('favorites'), children: this.favorites }, ...this.spaces.map((s) => s.node)], this.allTabs, this.query) : []);
  /** 名前を編集中のブックマーク・フォルダ・スペースの ID */
  renaming = $state<string | null>(null);
  loaded = $state(false);
  error = $state('');
  private switching = 0;

  activeIndex = $derived(Math.max(0, this.spaces.findIndex((s) => s.name === this.activeName)));
  active = $derived(this.spaces[this.activeIndex] ?? null);

  async refresh() {
    if (this.windowId === null) this.windowId = (await chrome.windows.getCurrent()).id ?? null;
    const windowId = this.windowId!;
    const [data, colors, expanded, windows, lastSpace, tabRecs, urlSpace, allTabs, groups, pendingDup] = await Promise.all([
      getSpacesData(), getSync('colors'), getSync('expanded'), getLocal('windows'), getLocal('lastSpace'),
      getLocal('tabs'), getLocal('urlSpace'), chrome.tabs.query({}), chrome.tabGroups.query({ windowId }), getLocal('pendingDup'),
    ]);
    const tabs = allTabs.filter((t) => t.windowId === windowId);
    this.allTabs = allTabs.filter((t) => !t.url?.startsWith(chrome.runtime.getURL('')));
    this.pendingDup = pendingDup && tabs.some((t) => t.id === pendingDup.newTabId) ? pendingDup : null;
    this.colors = colors;
    this.expanded = expanded;
    const trees = data.spaces;
    this.favorites = data.favorites;
    this.rootId = data.rootId;
    const bookmarks = indexBookmarks(trees, data.favorites);
    const byBookmark = new Map<string, chrome.tabs.Tab>();
    for (const t of allTabs) {
      const b = tabRecs[String(t.id)]?.bookmarkId;
      if (b && bookmarks.has(b) && (!byBookmark.has(b) || t.windowId === windowId)) byBookmark.set(b, t);
    }
    this.tabByBookmark = byBookmark;
    const prevActiveId = this.active?.id;
    this.spaces = trees.map((n, i) => {
      const c = colors[n.title];
      const tabColor = isTabColor(c) ? c : defaultSpaceColor(i);
      return { id: n.id, name: n.title, node: n, tabColor, color: COLOR_CSS[tabColor] };
    });
    const names = this.spaces.map((s) => s.name);
    const titles = new Map(groups.map((g) => [g.id, g.title ?? '']));
    const by = new Map<string, chrome.tabs.Tab[]>(names.map((n) => [n, []]));
    for (const t of tabs) {
      if (t.pinned) continue;
      const b = tabRecs[String(t.id)]?.bookmarkId;
      if (b && bookmarks.has(b)) continue; // ブックマークのタブはツリー側に出す
      const sp = spaceOfTab(t, { tabs: tabRecs, urlSpace }, titles, names);
      if (sp) by.get(sp)!.push(t);
    }
    this.todayBySpace = by;
    // 未読（F-33）: タブのタイトルから読んだ件数があるものに印を出す
    const unreadBms = new Set([...byBookmark].filter(([, tab]) => parseUnread(tab.title)).map(([b]) => b));
    const spacesWithUnread = new Set<string>();
    for (const b of unreadBms) { const s = bookmarks.get(b)?.space; if (s) spacesWithUnread.add(s); }
    for (const [s, list] of by) if (list.some((tab) => parseUnread(tab.title))) spacesWithUnread.add(s);
    const folders = new Set<string>();
    const walk = (n: BNode): boolean => {
      let hit = false;
      for (const c of n.children ?? []) hit = (c.url !== undefined ? unreadBms.has(c.id) : walk(c)) || hit;
      if (hit) folders.add(n.id);
      return hit;
    };
    if (unreadBms.size) trees.forEach(walk);
    this.unreadSpaces = spacesWithUnread;
    this.unreadFolders = folders;
    // 切り替え中は、SW がまだ書き終えていない古い値で表示を戻さない
    if (!this.switching) {
      const saved = windows[String(windowId)] ?? lastSpace;
      // 名前を変えた直後は、SW が記録を付け替えるまで古い名前が残る。そのあいだは同じ ID のスペースを表示し続ける
      this.activeName = saved && names.includes(saved) ? saved
        : (this.spaces.find((x) => x.id === prevActiveId)?.name ?? names[0] ?? null);
    }
    this.loaded = true;
    return { hasState: !!windows[String(windowId)] };
  }

  async switchTo(name: string) {
    if (this.windowId === null || !this.spaces.some((s) => s.name === name)) return;
    this.activeName = name;
    this.switching++;
    this.error = '';
    try {
      await send('switchSpace', { windowId: this.windowId, space: name });
    } catch (e) {
      this.error = String(e);
    } finally {
      this.switching--;
      await this.refresh();
    }
  }

  step(dir: 1 | -1) {
    const next = this.spaces[this.activeIndex + dir];
    if (next) this.switchTo(next.name);
  }

  async setColor(space: string, color: TabColor) {
    await send('setSpaceColor', { space, color });
  }

  /** 今日のタブをまとめて閉じる（F-19）。5秒間は取り消せる */
  async clearToday(space: string) {
    const windowId = this.windowId;
    const tabs = this.todayBySpace.get(space) ?? [];
    if (windowId === null || tabs.length === 0) return;
    // 閉じる処理は SW に任せ、タブの切り替え・グループ操作とぶつからないよう順番に実行させる
    let urls: string[];
    try {
      ({ urls } = await send('closeTabs', { windowId, space, tabIds: tabs.map((tab) => tab.id!) }));
    } catch (e) { this.error = String(e); return; }
    toasts.show(t('cleared', { n: urls.length }), () =>
      send('reopenTabs', { windowId, space, urls }).catch((e) => (this.error = String(e))));
  }

  /** 検索結果を開く。開いたら検索を閉じる */
  openHit(h: Hit) {
    this.query = '';
    if (h.kind === 'bookmark') this.openBookmark(h.id);
    else if (this.windowId !== null) send('focusTab', { tabId: h.tabId, windowId: this.windowId }).then(() => this.focusBrowser(), (e) => (this.error = String(e)));
  }

  moveTabToSpace(tabId: number, space: string) {
    send('moveTabToSpace', { tabId, space }).catch((e) => (this.error = String(e)));
  }

  answerDuplicate(accept: boolean) {
    this.pendingDup = null;
    send('answerDuplicate', { accept }).catch((e) => (this.error = String(e)));
  }

  openBookmark(bookmarkId: string) {
    if (this.windowId === null) return;
    send('openBookmark', { bookmarkId, windowId: this.windowId }).then(() => this.focusBrowser(), (e) => (this.error = String(e)));
  }
  /** 専用ウィンドウ方式: ページを開いたら、すぐ操作できるようブラウザ側を前に出す */
  focusBrowser() {
    if (this.inWindow && this.windowId !== null) chrome.windows.update(this.windowId, { focused: true }).catch(() => {});
  }
  closeBookmark(bookmarkId: string) {
    send('closeBookmark', { bookmarkId }).catch((e) => (this.error = String(e)));
  }
  setFolderColor(path: string, color: string | null) {
    send('setFolderColor', { path, color }).catch((e) => (this.error = String(e)));
  }
  /** フォルダの開閉。ここはパネルだけが書くので、SW を通さず直接保存する */
  async toggleFolder(path: string) {
    const next = { ...this.expanded };
    if (next[path] ?? true) next[path] = false;
    else delete next[path]; // 開いている（既定）は保存しない
    this.expanded = next;
    await setSync('expanded', next);
  }

  /** 変化を受けたら読み直す（16ms にまとめる）。戻り値で解除 */
  subscribe(): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => { clearTimeout(timer); timer = setTimeout(() => this.refresh(), 16); };
    const evs = [
      chrome.bookmarks.onCreated, chrome.bookmarks.onRemoved, chrome.bookmarks.onChanged, chrome.bookmarks.onMoved,
      chrome.bookmarks.onChildrenReordered, chrome.tabs.onCreated, chrome.tabs.onRemoved, chrome.tabs.onUpdated,
      chrome.tabs.onMoved, chrome.tabs.onAttached, chrome.tabs.onDetached, chrome.tabGroups.onUpdated,
    ] as chrome.events.Event<() => void>[];
    evs.forEach((e) => e.addListener(later));
    const offSync = watch('sync', ['colors', 'expanded'], later);
    const offLocal = watch('local', ['windows', 'lastSpace', 'tabs', 'pendingDup'], later);
    // 初めて開いたウィンドウでは、表示中のスペースに合わせてタブを整える
    this.refresh().then(({ hasState }) => { if (!hasState && this.activeName) this.switchTo(this.activeName); });
    return () => { evs.forEach((e) => e.removeListener(later)); offSync(); offLocal(); clearTimeout(timer); };
  }
}

export const panel = new PanelState();
