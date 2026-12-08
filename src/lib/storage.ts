// storage.sync / storage.local の型付きアクセス。キーと既定値はここだけで決める
import type { TabColor } from './colors';

export type DedupeMode = 'auto' | 'ask' | 'off';
export interface Settings {
  dedupe: DedupeMode;
  /** 重複を許すサイト（ホスト名。サブドメインも含む） */
  dedupeExclude: string[];
  /** 表示方式。panel = Chrome のサイドパネル、window = 専用ウィンドウ（案A・既定） */
  display: 'panel' | 'window';
  /** 専用ウィンドウの幅（px） */
  sidebarWidth: number;
}

/** 端末間で同期する（容量 100KB・1項目 8KB） */
export interface SyncSchema {
  /** 「スペース名/フォルダ名」のパス → 色。スペースは9色のどれか、フォルダはパレットの色 */
  colors: Record<string, TabColor | string>;
  /** パス → フォルダを開いているか（F-08） */
  expanded: Record<string, boolean>;
  settings: Settings;
}

export interface TabRecord {
  space: string;
  bookmarkId?: string;
  /** ブックマークから開いたときの URL（F-11 元のURLに戻す） */
  originalUrl?: string;
  lastActive: number;
}

/** この端末だけ */
export interface LocalSchema {
  /** windowId → 表示中のスペース名 */
  windows: Record<string, string>;
  lastSpace: string | null;
  /** tabId → タブの記録 */
  tabs: Record<string, TabRecord>;
  /** URL → スペース名（再起動後の結び直し用） */
  urlSpace: Record<string, string>;
  /** bookmarkId → 直前のパス（ブックマークマネージャでの名前変更に色を追従させる） */
  pathById: Record<string, string>;
  /** 重複防止が「確認する」のとき、パネルに出す確認（F-16） */
  pendingDup: PendingDup | null;
  /** 専用ウィンドウ方式: ブラウザの windowId → サイドバーの windowId */
  sidebars: Record<string, number>;
}

export interface PendingDup {
  newTabId: number;
  existingTabId: number;
  url: string;
  title: string;
  prevUrl: string | null;
  at: number;
}

export const syncDefaults: SyncSchema = {
  colors: {},
  expanded: {},
  settings: { dedupe: 'auto', dedupeExclude: [], display: 'window', sidebarWidth: 240 },
};

export const localDefaults: LocalSchema = {
  windows: {},
  lastSpace: null,
  tabs: {},
  urlSpace: {},
  pathById: {},
  pendingDup: null,
  sidebars: {},
};

const clone = <T>(v: T): T => structuredClone(v);

export async function getSync<K extends keyof SyncSchema>(key: K): Promise<SyncSchema[K]> {
  const r = await chrome.storage.sync.get(key);
  return (r[key] as SyncSchema[K] | undefined) ?? clone(syncDefaults[key]);
}
export async function setSync<K extends keyof SyncSchema>(key: K, value: SyncSchema[K]) {
  await chrome.storage.sync.set({ [key]: value });
}

export async function getLocal<K extends keyof LocalSchema>(key: K): Promise<LocalSchema[K]> {
  const r = await chrome.storage.local.get(key);
  return (r[key] as LocalSchema[K] | undefined) ?? clone(localDefaults[key]);
}
export async function setLocal<K extends keyof LocalSchema>(key: K, value: LocalSchema[K]) {
  await chrome.storage.local.set({ [key]: value });
}

/** 指定キーの変化を受け取る。戻り値で解除 */
export function watch(area: 'sync' | 'local', keys: string[], cb: () => void): () => void {
  const fn = (changes: Record<string, chrome.storage.StorageChange>, a: string) => {
    if (a === area && keys.some((k) => k in changes)) cb();
  };
  chrome.storage.onChanged.addListener(fn);
  return () => chrome.storage.onChanged.removeListener(fn);
}
