// 右クリックメニュー（F-22）。パネル内に自前で描く（contextMenus の権限は使わない）
export interface MenuItem {
  label: string;
  action?: () => unknown;
  danger?: boolean;
  /** 子の項目（「別のスペースへ移動」など）。字下げして並べる */
  children?: MenuItem[];
}

class Menu {
  open = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  show(e: MouseEvent, items: MenuItem[]) {
    e.preventDefault();
    e.stopPropagation();
    this.open = { x: e.clientX, y: e.clientY, items };
  }
  close() { this.open = null; }
}

export const menu = new Menu();
