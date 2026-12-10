import { describe, expect, it } from 'vitest';
import { badgeText, parseUnread } from '../src/lib/logic/unread';

describe('parseUnread', () => {
  it.each([
    ['(3) Messenger', 3],
    ['(1) Facebook', 1],
    ['受信トレイ (12) - someone@example.com - Gmail', 12],
    ['Inbox (1,234) - someone@example.com - Gmail', 1234],
    ['Chat (5)', 5],
    ['（4） 通知', 4],
    ['(99+) X', 99],
  ])('%s → %d', (title, n) => expect(parseUnread(title)).toBe(n));

  it.each([
    ['Messenger'],
    ['受信トレイ - someone@example.com - Gmail'],
    ['Blade Runner (1982) - IMDb'],
    ['Movie (2019)'],
    ['(0) Messenger'],
    ['f(x) の微分'],
    [''],
    [undefined],
  ])('%s → null', (title) => expect(parseUnread(title)).toBeNull());
});

describe('badgeText', () => {
  it('caps at 99+', () => {
    expect(badgeText(7)).toBe('7');
    expect(badgeText(100)).toBe('99+');
  });
});
