export function buildMasterMinionRedirectPath(saltMaster: string, minionId: string): string {
  return `/core/masters/${saltMaster}/minion/${minionId}`;
}
