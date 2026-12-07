import { describe, expect, it } from 'vitest';
import { flattenSpace, indexBookmarks, type TreeNode } from '../src/lib/logic/tree';

const space: TreeNode = {
  id: 's', title: '仕事', children: [
    { id: 'f1', title: 'Notion', children: [{ id: 'b1', title: '議事録', url: 'https://n.so/1' }] },
    { id: 'f2', title: 'クライアント', children: [
      { id: 'f3', title: 'A社', children: [{ id: 'b2', title: '', url: 'https://a.com/' }] },
    ] },
    { id: 'b3', title: 'Gmail', url: 'https://mail.google.com/' },
  ],
};

describe('flattenSpace', () => {
  it('フォルダとブックマークを深さ付きで並べる', () => {
    const rows = flattenSpace(space, { colors: {}, expanded: {} });
    expect(rows.map((r) => [r.kind, r.title, r.depth])).toEqual([
      ['folder', 'Notion', 0], ['bookmark', '議事録', 1],
      ['folder', 'クライアント', 0], ['folder', 'A社', 1], ['bookmark', 'https://a.com/', 2],
      ['bookmark', 'Gmail', 0],
    ]);
  });
  it('閉じたフォルダの中身は出さない', () => {
    const rows = flattenSpace(space, { colors: {}, expanded: { '仕事/クライアント': false } });
    expect(rows.map((r) => r.title)).toEqual(['Notion', '議事録', 'クライアント', 'Gmail']);
    const f = rows.find((r) => r.title === 'クライアント');
    expect(f && f.kind === 'folder' && f.count).toBe(1);
  });
  it('色は親から引き継ぎ、無ければスペースの色', () => {
    const rows = flattenSpace(space, { colors: { '仕事/クライアント': 'red' }, expanded: {}, spaceColor: 'blue' });
    const color = (t: string) => { const r = rows.find((x) => x.title === t); return r?.kind === 'folder' ? [r.color, r.ownColor] : null; };
    expect(color('クライアント')).toEqual(['red', true]);
    expect(color('A社')).toEqual(['red', false]);
    expect(color('Notion')).toEqual(['blue', false]);
  });
});

describe('indexBookmarks', () => {
  it('ブックマークIDからスペースとURLを引ける', () => {
    const m = indexBookmarks([space]);
    expect(m.get('b2')).toEqual({ space: '仕事', url: 'https://a.com/' });
    expect(m.size).toBe(3);
  });
});

import { diffPaths, folderPaths } from '../src/lib/logic/tree';

describe('folderPaths / diffPaths', () => {
  it('フォルダのパスを ID ごとに出す', () => {
    expect(folderPaths([space])).toEqual({ s: '仕事', f1: '仕事/Notion', f2: '仕事/クライアント', f3: '仕事/クライアント/A社' });
  });
  it('名前変更を浅い順に見つける', () => {
    const prev = { s: '仕事', f2: '仕事/クライアント', f3: '仕事/クライアント/A社' };
    const next = { s: '本業', f2: '本業/顧客', f3: '本業/顧客/A社' };
    expect(diffPaths(prev, next).renames).toEqual([['仕事', '本業'], ['仕事/クライアント', '本業/顧客'], ['仕事/クライアント/A社', '本業/顧客/A社']]);
  });
  it('消えたパスを出すが、同じパスが別の ID で残っていれば出さない', () => {
    const prev = { a: '仕事/X', b: '仕事/Y' };
    expect(diffPaths(prev, { c: '仕事/X' }).removed).toEqual(['仕事/Y']);
  });
  it('並び位置（parentId と index）を行に持つ', () => {
    const rows = flattenSpace(space, { colors: {}, expanded: {} });
    const b3 = rows.find((r) => r.id === 'b3')!;
    expect([b3.parentId, b3.index]).toEqual(['s', 2]);
  });
});

describe('guides', () => {
  it('祖先フォルダの色を浅い順に持つ', () => {
    const rows = flattenSpace(space, { colors: { '仕事/クライアント': 'red', '仕事/クライアント/A社': 'green' }, expanded: {}, spaceColor: 'blue' });
    expect(rows.find((r) => r.id === 'b2')?.guides).toEqual(['red', 'green']);
    expect(rows.find((r) => r.id === 'b3')?.guides).toEqual([]);
  });
});

describe('indexBookmarks with favorites', () => {
  it('Favorites はスペース名が空', () => {
    const m = indexBookmarks([space], [{ id: 'fav', title: 'Gmail', url: 'https://mail.google.com/' }]);
    expect(m.get('fav')).toEqual({ space: '', url: 'https://mail.google.com/' });
  });
});
