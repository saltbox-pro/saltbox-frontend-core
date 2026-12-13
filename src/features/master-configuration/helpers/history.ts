import type {
  ConfigurationRevisionInfo,
  ConfigurationChange,
} from "@saltbox/saltbox-core-api-client";

export type HistoryRow = Pick<ConfigurationRevisionInfo, "revision" | "confirmed_at"> & {
  first: boolean;
  change?: ConfigurationChange;
};

// Pagination counts revisions, so every change of a revision stays on the same page.
export function historyRows(revisions: ConfigurationRevisionInfo[]): HistoryRow[] {
  return revisions.flatMap<HistoryRow>(({ revision, confirmed_at, changes }) => {
    if (!changes.length) return [{ revision, confirmed_at, first: true }];
    return changes.map((change, index) => ({ revision, confirmed_at, change, first: index === 0 }));
  });
}

export function historyRowId({ revision, change }: HistoryRow) {
  return change
    ? [revision, change.section, change.source, change.name].join(".")
    : String(revision);
}
