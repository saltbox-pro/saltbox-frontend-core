import type {
  ConfigurationRevisionInfo,
  ConfigurationChange,
} from "@saltbox/saltbox-core-api-client-next";

export type HistoryRow = Omit<ConfigurationRevisionInfo, "changes"> & {
  first: boolean;
  change?: ConfigurationChange;
};

// Pagination counts revisions, so every change of a revision stays on the same page.
export function historyRows(revisions: ConfigurationRevisionInfo[]): HistoryRow[] {
  return revisions.flatMap<HistoryRow>(({ changes, ...version }) => {
    if (!changes.length) return [{ ...version, first: true }];
    return changes.map((change, index) => ({ ...version, change, first: index === 0 }));
  });
}

export function historyRowId({ revision, change }: HistoryRow) {
  return change
    ? [revision, change.section, change.source, change.name].join(".")
    : String(revision);
}
