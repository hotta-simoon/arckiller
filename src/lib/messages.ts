// パネル → Service Worker のメッセージ。種類ごとに返り値の型を決める
import type { TabColor } from './colors';

export interface MessageMap {
  ping: { req: Record<string, never>; res: { version: string; startedAt: number } };
  switchSpace: { req: { windowId: number; space: string }; res: { ms: number } };
  setSpaceColor: { req: { space: string; color: TabColor }; res: void };
  openBookmark: { req: { bookmarkId: string; windowId: number }; res: void };
  closeBookmark: { req: { bookmarkId: string }; res: void };
  setFolderColor: { req: { path: string; color: string | null }; res: void };
  reopenTabs: { req: { windowId: number; space: string; urls: string[] }; res: void };
  closeTabs: { req: { windowId: number; space: string; tabIds: number[] }; res: { urls: string[] } };
  answerDuplicate: { req: { accept: boolean }; res: void };
  bindTab: { req: { tabId: number; bookmarkId: string }; res: void };
  moveTabToSpace: { req: { tabId: number; space: string }; res: void };
  relinkBookmarks: { req: Record<string, never>; res: void };
  focusTab: { req: { tabId: number; windowId: number }; res: void };
  consumeFocusSearch: { req: { windowId: number }; res: boolean };
}

export type MessageType = keyof MessageMap;
export type Request<T extends MessageType = MessageType> = { type: T } & MessageMap[T]['req'];
export type Reply<T extends MessageType> = { ok: true; result: MessageMap[T]['res'] } | { ok: false; error: string };

export async function send<T extends MessageType>(type: T, req: MessageMap[T]['req']): Promise<MessageMap[T]['res']> {
  const r = (await chrome.runtime.sendMessage({ type, ...req })) as Reply<T> | undefined;
  if (!r) throw new Error(`no reply: ${type}`);
  if (!r.ok) throw new Error(r.error);
  return r.result;
}

export type Handlers = {
  [T in MessageType]: (req: Request<T>, sender: chrome.runtime.MessageSender) => Promise<MessageMap[T]['res']>;
};
