// ドラッグ＆ドロップの状態（F-10）
export type DragItem =
  | { kind: 'bookmark' | 'folder'; id: string }
  | { kind: 'tab'; tabId: number; url?: string; title?: string }
  | { kind: 'space'; id: string; /** Spaces フォルダの中での位置（お気に入りも数える） */ index: number };

export type DropPos = 'before' | 'after' | 'into';

class Dnd {
  drag = $state<DragItem | null>(null);
  over = $state<{ id: string; pos: DropPos } | null>(null);
  start(e: DragEvent, item: DragItem) {
    this.drag = item;
    e.dataTransfer?.setData('text/plain', 'url' in item && item.url ? item.url : '');
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }
  end() { this.drag = null; this.over = null; }
}

export const dnd = new Dnd();

/** 行の上での位置から、前・後ろ・中を決める（フォルダは真ん中で「中へ」） */
export function dropPos(e: DragEvent, folder: boolean): DropPos {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const y = (e.clientY - r.top) / r.height;
  if (folder) return y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'into';
  return y < 0.5 ? 'before' : 'after';
}
