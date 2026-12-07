// 色・開閉状態のキー「スペース名/フォルダ名/…」。名前に / が入っても壊れないようエスケープする

export function escapeSegment(name: string): string {
  return name.replace(/\\/g, '\\\\').replace(/\//g, '\\/');
}

export function joinPath(segments: readonly string[]): string {
  return segments.map(escapeSegment).join('/');
}

export function splitPath(path: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < path.length; i++) {
    const c = path[i];
    if (c === '\\' && i + 1 < path.length) { cur += path[++i]; continue; }
    if (c === '/') { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur);
  return out;
}

const isUnder = (key: string, path: string) => key === path || key.startsWith(path + '/');

/** oldPath とその配下のキーを newPath に付け替えた新しいマップ */
export function renamePath<T>(map: Readonly<Record<string, T>>, oldPath: string, newPath: string): Record<string, T> {
  if (oldPath === newPath) return { ...map };
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(map)) {
    if (isUnder(k, oldPath)) out[newPath + k.slice(oldPath.length)] = v;
    else if (!(k in out)) out[k] = v;
  }
  return out;
}

/** path とその配下のキーを取り除いた新しいマップ */
export function removePath<T>(map: Readonly<Record<string, T>>, path: string): Record<string, T> {
  return Object.fromEntries(Object.entries(map).filter(([k]) => !isUnder(k, path)));
}

/** path の色。未設定なら親（最後はスペース）の色を引き継ぐ（F-14） */
export function resolveColor<T>(segments: readonly string[], colors: Readonly<Record<string, T>>): T | undefined {
  for (let n = segments.length; n > 0; n--) {
    const c = colors[joinPath(segments.slice(0, n))];
    if (c !== undefined) return c;
  }
  return undefined;
}
