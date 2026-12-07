import { describe, expect, it } from 'vitest';
import { spaceOfTab } from '../src/lib/logic/assign';

const names = ['仕事', '個人'];
const state = { tabs: { '10': { space: '仕事' } }, urlSpace: { 'https://x.com/': '個人' } };
const groups = new Map([[5, '個人'], [6, '関係ないグループ']]);

describe('spaceOfTab', () => {
  it('tabId の記録を最優先する', () => {
    expect(spaceOfTab({ id: 10, groupId: 5, url: 'https://x.com/' }, state, groups, names)).toBe('仕事');
  });
  it('次にグループ名（再起動後）', () => {
    expect(spaceOfTab({ id: 99, groupId: 5 }, state, groups, names)).toBe('個人');
  });
  it('スペース名でないグループは無視して URL で探す', () => {
    expect(spaceOfTab({ id: 99, groupId: 6, url: 'https://x.com/' }, state, groups, names)).toBe('個人');
  });
  it('消えたスペースの記録は使わない', () => {
    expect(spaceOfTab({ id: 10, groupId: -1 }, state, groups, ['個人'])).toBeUndefined();
  });
});
