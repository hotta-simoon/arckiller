import { describe, expect, it } from 'vitest';
import { findDuplicate, isDedupeTarget, isExcluded } from '../src/lib/logic/url';

describe('isDedupeTarget', () => {
  it('http(s) と file だけを対象にする', () => {
    expect(isDedupeTarget('https://a.com/')).toBe(true);
    expect(isDedupeTarget('file:///tmp/a.html')).toBe(true);
    expect(isDedupeTarget('chrome://newtab/')).toBe(false);
    expect(isDedupeTarget('chrome-extension://x/sidepanel.html')).toBe(false);
    expect(isDedupeTarget(undefined)).toBe(false);
  });
});

describe('isExcluded', () => {
  it('ホスト名とサブドメインに一致する', () => {
    expect(isExcluded('https://mail.google.com/x', ['google.com'])).toBe(true);
    expect(isExcluded('https://google.com/', ['*.google.com'])).toBe(true);
    expect(isExcluded('https://notgoogle.com/', ['google.com'])).toBe(false);
  });
});

describe('findDuplicate', () => {
  const tabs = [
    { id: 1, url: 'https://a.com/page' },
    { id: 2, url: 'https://a.com/page?x=1' },
    { id: 3, pendingUrl: 'https://b.com/' },
  ];
  it('完全一致だけを重複とみなす', () => {
    expect(findDuplicate(tabs, 'https://a.com/page', 9)?.id).toBe(1);
    expect(findDuplicate(tabs, 'https://a.com/page/', 9)).toBeUndefined();
  });
  it('自分自身は除く', () => {
    expect(findDuplicate(tabs, 'https://a.com/page', 1)).toBeUndefined();
  });
  it('読み込み中のタブ（pendingUrl）も見る', () => {
    expect(findDuplicate(tabs, 'https://b.com/', 9)?.id).toBe(3);
  });
  it('除外サイトと対象外の URL は判定しない', () => {
    expect(findDuplicate(tabs, 'https://a.com/page', 9, ['a.com'])).toBeUndefined();
    expect(findDuplicate([{ id: 1, url: 'chrome://newtab/' }], 'chrome://newtab/', 2)).toBeUndefined();
  });
});

import { cleanupForDuplicate } from '../src/lib/logic/url';

describe('cleanupForDuplicate', () => {
  it('新規タブから開いたなら閉じる', () => {
    expect(cleanupForDuplicate('chrome://newtab/', 'https://a.com/')).toBe('close');
    expect(cleanupForDuplicate('', 'https://a.com/')).toBe('close');
  });
  it('普通のページから移動してきたなら戻る', () => {
    expect(cleanupForDuplicate('https://b.com/', 'https://a.com/')).toBe('back');
  });
  it('直前が分からないときは戻る（戻れなければ閉じる）', () => {
    expect(cleanupForDuplicate(undefined, 'https://a.com/')).toBe('back');
    expect(cleanupForDuplicate('https://a.com/', 'https://a.com/')).toBe('back');
  });
});
