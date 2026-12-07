// 取り消し（Undo）付きの通知。削除やクリアは確認ダイアログを出さず、これで数秒だけ戻せるようにする
export interface ToastItem { id: number; message: string; undo?: () => unknown }

const DURATION_MS = 5000;

class Toasts {
  current = $state<ToastItem | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private seq = 0;

  show(message: string, undo?: () => unknown) {
    clearTimeout(this.timer);
    const item = { id: ++this.seq, message, undo };
    this.current = item;
    this.timer = setTimeout(() => { if (this.current?.id === item.id) this.current = null; }, DURATION_MS);
  }

  async runUndo() {
    const item = this.current;
    if (!item?.undo) return;
    this.dismiss();
    await item.undo();
  }

  dismiss() {
    clearTimeout(this.timer);
    this.current = null;
  }
}

export const toasts = new Toasts();
