export const MINION_DETAILS_TAB_KEYS = [
  "dashboard",
  "policies",
  "job-returns",
  "grains",
  "pillars",
  "extra-data",
] as const;

export type BuiltinMinionDetailsTabKey = (typeof MINION_DETAILS_TAB_KEYS)[number];

export type MinionDetailsTabKey = BuiltinMinionDetailsTabKey | (string & {});

export const DEFAULT_MINION_DETAILS_TAB: MinionDetailsTabKey = "dashboard";

export const MINION_DETAILS_DRAWER_TAB_KEYS = [
  "dashboard",
  "policies",
  "grains",
  "pillars",
  "extra-data",
] as const satisfies readonly BuiltinMinionDetailsTabKey[];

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

export function getMinionDetailsTabKeys(
  isInDrawer: boolean
): readonly BuiltinMinionDetailsTabKey[] {
  return isInDrawer ? MINION_DETAILS_DRAWER_TAB_KEYS : MINION_DETAILS_TAB_KEYS;
}

export function parseMinionDetailsTabKey(
  value: string | null | undefined,
  isInDrawer: boolean,
  extraKeys: readonly string[] = []
): MinionDetailsTabKey {
  const allowed = getMinionDetailsTabKeys(isInDrawer);

  if (value && (allowed as readonly string[]).includes(value)) {
    return value;
  }

  if (value && extraKeys.includes(value)) {
    return value;
  }

  return DEFAULT_MINION_DETAILS_TAB;
}

const TAB_DISPLAY_ORDER: readonly string[] = [
  "dashboard",
  "policies",
  "job-returns",
  "remote-desktop",
  "terminal",
  "file-manager",
  "services",
  "processes",
  "user-sessions",
  "network",
  "extra-data",
  "grains",
  "pillars",
];

export function orderMinionDetailsTabs<T extends { key: string }>(tabs: readonly T[]): T[] {
  const tabsByKey = new Map(tabs.map((tab) => [tab.key, tab]));
  const ordered: T[] = [];
  for (const key of TAB_DISPLAY_ORDER) {
    const tab = tabsByKey.get(key);
    if (tab) {
      ordered.push(tab);
      tabsByKey.delete(key);
    }
  }
  return ordered.concat([...tabsByKey.values()]);
}
