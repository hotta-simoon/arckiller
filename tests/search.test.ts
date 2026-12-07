import { describe, expect, it } from 'vitest';
import { searchAll } from '../src/lib/logic/search';

const spaces = [
  { id: 's1', title: '仕事', children: [
    { id: 'f', title: 'Notion', children: [{ id: 'b1', title: '週次定例 議事録', url: 'https://notion.so/weekly' }] },
    { id: 'b2', title: 'Asana', url: 'https://app.asana.com/' },
  ] },
  { id: 's2', title: '個人', children: [{ id: 'b3', title: 'ＮＥＴＦＬＩＸ', url: 'https://www.netflix.com/' }] },
];
const tabs = [{ id: 1, title: 'Asana - My tasks', url: 'https://app.asana.com/0/1', windowId: 9 }];

describe('searchAll', () => {
  it('全スペースのブックマークとタブを、タイトルと URL で探す', () => {
    const hits = searchAll(spaces, tabs, 'asana');
    expect(hits.map((h) => (h.kind === 'bookmark' ? h.id : h.tabId))).toEqual(['b2', 1]);
  });
  it('語はすべて含むもの（AND）', () => {
    expect(searchAll(spaces, tabs, '議事録 notion').map((h) => h.title)).toEqual(['週次定例 議事録']);
    expect(searchAll(spaces, tabs, '議事録 asana')).toEqual([]);
  });
  it('全角・大文字の違いを無視し、スペース名とフォルダの道筋を返す', () => {
    const [h] = searchAll(spaces, tabs, 'netflix');
    expect(h).toMatchObject({ kind: 'bookmark', space: '個人', path: [] });
    expect(searchAll(spaces, tabs, 'weekly')[0]).toMatchObject({ space: '仕事', path: ['Notion'] });
  });
  it('空なら何も返さない', () => {
    expect(searchAll(spaces, tabs, '  ')).toEqual([]);
  });
});
