import { describe, expect, it } from 'vitest';
import { joinPath, removePath, renamePath, resolveColor, splitPath } from '../src/lib/logic/paths';

describe('joinPath / splitPath', () => {
  it('名前の / をエスケープして往復できる', () => {
    const segs = ['仕事', 'A/B社', 'C\\D'];
    expect(splitPath(joinPath(segs))).toEqual(segs);
    expect(joinPath(['仕事', 'Notion'])).toBe('仕事/Notion');
  });
});

describe('renamePath', () => {
  it('対象とその配下だけを付け替える', () => {
    const m = { 仕事: 'blue', '仕事/Notion': 'red', 仕事2: 'green', 個人: 'grey' };
    expect(renamePath(m, '仕事', '本業')).toEqual({ 本業: 'blue', '本業/Notion': 'red', 仕事2: 'green', 個人: 'grey' });
  });
});

describe('removePath', () => {
  it('対象とその配下を消す', () => {
    expect(removePath({ a: 1, 'a/b': 2, ab: 3 }, 'a')).toEqual({ ab: 3 });
  });
});

describe('resolveColor', () => {
  const colors = { 仕事: 'blue', '仕事/クライアント': 'orange' };
  it('自分の色があればそれ', () => {
    expect(resolveColor(['仕事', 'クライアント'], colors)).toBe('orange');
  });
  it('未設定のサブフォルダは親の色を引き継ぐ', () => {
    expect(resolveColor(['仕事', 'クライアント', 'A社'], colors)).toBe('orange');
    expect(resolveColor(['仕事', 'Notion'], colors)).toBe('blue');
  });
  it('どこにも無ければ undefined', () => {
    expect(resolveColor(['個人'], colors)).toBeUndefined();
  });
});
