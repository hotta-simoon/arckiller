// タブのタイトルから未読数を読み取る（F-32）。例: "(3) Messenger", "受信トレイ (12) - x@gmail.com - Gmail"
// 「映画 (2019)」のような年を拾わないよう、数字は 3 桁まで（"1,234" のカンマ区切りと "99+" は可）にする

const NUM = String.raw`(\d{1,3}(?:,\d{3})*)\+?`;
/** 先頭の "(3) " */
const LEADING = new RegExp(String.raw`^\s*[(（]${NUM}[)）]\s`);
/** 単語の後ろの " (12)"。直後は終わりか、" - " などの区切り */
const TRAILING = new RegExp(String.raw`\S\s*[(（]${NUM}[)）]\s*(?:$|[-–—|·:])`);

export function parseUnread(title: string | undefined | null): number | null {
  if (!title) return null;
  const m = LEADING.exec(title) ?? TRAILING.exec(title);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** バッジに出す文字。100 以上は "99+" */
export function badgeText(n: number): string {
  return n > 99 ? '99+' : String(n);
}
