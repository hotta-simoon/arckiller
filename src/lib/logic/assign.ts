// タブがどのスペースか。tabId の記録 → 所属グループ名 → URL の順で探す

export interface AssignState {
  tabs: Readonly<Record<string, { space: string }>>;
  urlSpace: Readonly<Record<string, string>>;
}
export interface TabForAssign { id?: number; url?: string; groupId: number }

export function spaceOfTab(tab: TabForAssign, s: AssignState, groupTitles: ReadonlyMap<number, string>, spaceNames: readonly string[]): string | undefined {
  const byId = tab.id !== undefined ? s.tabs[String(tab.id)]?.space : undefined;
  if (byId && spaceNames.includes(byId)) return byId;
  const g = tab.groupId !== -1 ? groupTitles.get(tab.groupId) : undefined;
  if (g && spaceNames.includes(g)) return g;
  const byUrl = tab.url ? s.urlSpace[tab.url] : undefined;
  return byUrl && spaceNames.includes(byUrl) ? byUrl : undefined;
}
