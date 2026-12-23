const OVERVIEW_TAB_KEYS = ["dashboard", "policies", "job-returns"] as const;
const DATA_TAB_KEYS = ["extra-data", "grains", "pillars"] as const;

export const MINION_DETAILS_TAB_KEYS = [...OVERVIEW_TAB_KEYS, ...DATA_TAB_KEYS] as const;

export type BuiltinMinionDetailsTabKey = (typeof MINION_DETAILS_TAB_KEYS)[number];

export type MinionDetailsTabKey = BuiltinMinionDetailsTabKey | (string & {});

export const DEFAULT_MINION_DETAILS_TAB: MinionDetailsTabKey = "dashboard";

const NEVER_ACTIVE_MINION_TAB_KEYS = [
  "dashboard",
  "policies",
  "pillars",
  "extra-data",
] as const satisfies readonly BuiltinMinionDetailsTabKey[];

export function isMinionDetailsTabDisabled(key: string, isNeverActive: boolean): boolean {
  return isNeverActive && !(NEVER_ACTIVE_MINION_TAB_KEYS as readonly string[]).includes(key);
}

export function resolveMinionDetailsTabKey(
  key: MinionDetailsTabKey,
  isNeverActive: boolean
): MinionDetailsTabKey {
  return isMinionDetailsTabDisabled(key, isNeverActive) ? DEFAULT_MINION_DETAILS_TAB : key;
}

export function parseMinionDetailsTabKey(
  value: string | null | undefined,
  extraKeys: readonly string[] = []
): MinionDetailsTabKey {
  if (value && (MINION_DETAILS_TAB_KEYS as readonly string[]).includes(value)) {
    return value;
  }

  if (value && extraKeys.includes(value)) {
    return value;
  }

  return DEFAULT_MINION_DETAILS_TAB;
}

const TAB_GROUPS = [
  OVERVIEW_TAB_KEYS,
  ["remote-desktop", "terminal", "file-manager"],
  ["services", "processes", "user-sessions", "network"],
  DATA_TAB_KEYS,
] as const;

export function groupMinionDetailsTabs<T extends { key: string }>(tabs: readonly T[]): T[][] {
  const tabsByKey = new Map(tabs.map((tab) => [tab.key, tab]));
  const groups: T[][] = [];

  for (const keys of TAB_GROUPS) {
    const group: T[] = [];
    for (const key of keys) {
      const tab = tabsByKey.get(key);
      if (!tab) continue;
      group.push(tab);
      tabsByKey.delete(key);
    }
    if (group.length) groups.push(group);
  }

  if (tabsByKey.size) groups.push([...tabsByKey.values()]);
  return groups;
}
