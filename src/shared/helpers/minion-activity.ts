import type { MinionShortSchema } from "@saltbox/saltbox-core-api-client";

export type MinionActivityFlags = Pick<
  MinionShortSchema,
  "is_never_active" | "is_not_active" | "presence_status"
>;

export type MinionActivityStatus = "never-active" | "active" | "inactive" | "unknown";

export const isMinionNeverActive = (minion: MinionActivityFlags | null | undefined): boolean =>
  minion?.is_never_active === true;

export const getMinionActivityStatus = (minion: MinionActivityFlags): MinionActivityStatus => {
  if (isMinionNeverActive(minion)) return "never-active";
  switch (minion.presence_status) {
    case "online":
      return "active";
    case "offline":
      return "inactive";
    case "unknown":
      return "unknown";
    default:
      return minion.is_not_active === false ? "active" : "inactive";
  }
};
