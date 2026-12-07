// 右クリックメニューの中身（F-22）。行の種類ごとに組み立てる
import { t } from '../lib/i18n';
import type { BNode } from '../lib/bookmarks';
import type { Row } from '../lib/logic/tree';
import { bookmarkTab, copyUrl, createFolder, move, removeWithUndo } from './edit';
import type { MenuItem } from './menu.svelte';
import { panel, type SpaceInfo } from './state.svelte';

const otherSpaces = (current: string) => panel.spaces.filter((s) => s.name !== current);

function moveToSpaceItem(current: string, onPick: (s: SpaceInfo) => unknown): MenuItem[] {
  const others = otherSpaces(current);
  return others.length ? [{ label: t('moveToSpace'), children: others.map((s) => ({ label: s.name, action: () => onPick(s) })) }] : [];
}

export function bookmarkMenu(r: Extract<Row, { kind: 'bookmark' }>, space: SpaceInfo, isOpen: boolean): MenuItem[] {
  return [
    { label: t('open'), action: () => panel.openBookmark(r.id) },
    { label: t('copyUrl'), action: () => copyUrl(r.url) },
    { label: t('rename'), action: () => (panel.renaming = r.id) },
    ...(panel.rootId ? [{ label: t('addToFavorites'), action: () => move(r.id, panel.rootId!) }] : []),
    ...moveToSpaceItem(space.name, (s) => move(r.id, s.id)),
    ...(isOpen ? [{ label: t('closeTab'), action: () => panel.closeBookmark(r.id) }] : []),
    { label: t('remove'), danger: true, action: () => removeWithUndo(r.id) },
  ];
}

export function folderMenu(r: Extract<Row, { kind: 'folder' }>, space: SpaceInfo, pickColor: () => void): MenuItem[] {
  return [
    { label: t('rename'), action: () => (panel.renaming = r.id) },
    { label: t('newFolder'), action: async () => { const f = await createFolder(r.id); panel.renaming = f.id; } },
    { label: t('changeColor'), action: pickColor },
    ...moveToSpaceItem(space.name, (s) => move(r.id, s.id)),
    { label: t('remove'), danger: true, action: () => removeWithUndo(r.id) },
  ];
}

export function tabMenu(tab: chrome.tabs.Tab, space: SpaceInfo): MenuItem[] {
  return [
    ...(tab.url ? [{ label: t('copyUrl'), action: () => copyUrl(tab.url!) }] : []),
    { label: t('bookmarkIt'), action: () => bookmarkTab(tab, space.id) },
    ...(panel.rootId ? [{ label: t('addToFavorites'), action: () => bookmarkTab(tab, panel.rootId!) }] : []),
    ...moveToSpaceItem(space.name, (s) => panel.moveTabToSpace(tab.id!, s.name)),
    { label: t('closeTab'), action: () => chrome.tabs.remove(tab.id!) },
  ];
}

export function spaceMenu(space: SpaceInfo, pickColor: () => void): MenuItem[] {
  const i = panel.spaces.findIndex((s) => s.id === space.id);
  const root = space.node.parentId!;
  return [
    { label: t('rename'), action: () => (panel.renaming = space.id) },
    { label: t('newFolder'), action: async () => { const f = await createFolder(space.id); panel.renaming = f.id; } },
    { label: t('changeColor'), action: pickColor },
    // Spaces フォルダにはお気に入りも並ぶので、隣のスペースの実際の位置を使う
    ...(i > 0 ? [{ label: t('moveLeft'), action: () => move(space.id, root, panel.spaces[i - 1].node.index!) }] : []),
    ...(i < panel.spaces.length - 1 ? [{ label: t('moveRight'), action: () => move(space.id, root, panel.spaces[i + 1].node.index! + 1) }] : []),
    { label: t('remove'), danger: true, action: () => removeWithUndo(space.id) },
  ];
}

export function favoriteMenu(b: BNode, isOpen: boolean): MenuItem[] {
  const target = panel.active;
  return [
    { label: t('open'), action: () => panel.openBookmark(b.id) },
    { label: t('copyUrl'), action: () => copyUrl(b.url!) },
    { label: t('rename'), action: () => (panel.renaming = b.id) },
    ...(isOpen ? [{ label: t('closeTab'), action: () => panel.closeBookmark(b.id) }] : []),
    ...(target ? [{ label: t('removeFromFavorites'), action: () => move(b.id, target.id) }] : []),
    { label: t('remove'), danger: true, action: () => removeWithUndo(b.id) },
  ];
}
