// 色。スペースは Chrome のタブグループの9色、フォルダはその9色＋少しのパレット
export type TabColor = 'grey' | 'blue' | 'red' | 'yellow' | 'green' | 'pink' | 'purple' | 'cyan' | 'orange';

export const TAB_COLORS: TabColor[] = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange', 'grey'];

/** 画面に塗る色（タブグループの色味に合わせる） */
export const COLOR_CSS: Record<TabColor, string> = {
  grey: '#8a8d91', blue: '#3b78e7', red: '#d93025', yellow: '#f9ab00', green: '#188038',
  pink: '#d01884', purple: '#a142f4', cyan: '#007b83', orange: '#fa903e',
};

/** フォルダ用に足す色 */
export const EXTRA_FOLDER_COLORS = { brown: '#8d6e63', teal: '#26a69a', indigo: '#5c6bc0' } as const;
export type FolderColor = TabColor | keyof typeof EXTRA_FOLDER_COLORS;
export const FOLDER_COLORS: FolderColor[] = [...TAB_COLORS, ...(Object.keys(EXTRA_FOLDER_COLORS) as (keyof typeof EXTRA_FOLDER_COLORS)[])];

export function cssColor(c: FolderColor | string | undefined): string | undefined {
  if (!c) return undefined;
  return (COLOR_CSS as Record<string, string>)[c] ?? (EXTRA_FOLDER_COLORS as Record<string, string>)[c];
}

export function isTabColor(c: unknown): c is TabColor {
  return typeof c === 'string' && (TAB_COLORS as string[]).includes(c);
}

/** 色が未設定のスペースは、並び順で9色を順に割り当てる */
export function defaultSpaceColor(index: number): TabColor {
  return TAB_COLORS[((index % TAB_COLORS.length) + TAB_COLORS.length) % TAB_COLORS.length];
}

/**
 * 色が保存されていないスペースに色を決める。並び順で決めると並べ替えるたびに色が変わるため、
 * 一度決めた色は保存して固定する。まだ使われていない色を優先し、全部使われていれば順に回す
 */
export function assignMissingSpaceColors(names: readonly string[], colors: Readonly<Record<string, unknown>>): Record<string, TabColor> {
  const used = new Set(names.map((n) => colors[n]).filter(isTabColor));
  const out: Record<string, TabColor> = {};
  names.forEach((n, i) => {
    if (isTabColor(colors[n])) return;
    const free = TAB_COLORS.find((c) => !used.has(c));
    const c = free ?? defaultSpaceColor(i);
    used.add(c);
    out[n] = c;
  });
  return out;
}
