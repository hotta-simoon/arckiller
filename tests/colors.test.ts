import { describe, expect, it } from 'vitest';
import { assignMissingSpaceColors } from '../src/lib/colors';

describe('assignMissingSpaceColors', () => {
  it('色の無いスペースだけに、まだ使われていない色を割り当てる', () => {
    expect(assignMissingSpaceColors(['仕事', '個人', '調査'], { 仕事: 'blue' })).toEqual({ 個人: 'red', 調査: 'yellow' });
  });
  it('全部に色があれば何もしない', () => {
    expect(assignMissingSpaceColors(['仕事'], { 仕事: 'green' })).toEqual({});
  });
});
