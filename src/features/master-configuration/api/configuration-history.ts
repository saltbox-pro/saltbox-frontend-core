import type { ConfigurationRevisionInfo, MastersApi } from "@saltbox/saltbox-core-api-client-next";
import type { PaginationState } from "@tanstack/react-table";

// FastTable offers 1,000 items per page. Core accepts up to 100 revisions per request.
const historyRequestLimit = 100;

export async function fetchHistoryPage(
  api: Pick<MastersApi, "masterConfigurationHistory">,
  masterId: string,
  { pageIndex, pageSize }: PaginationState,
  signal: AbortSignal
) {
  let skip = pageIndex * pageSize;
  const data: ConfigurationRevisionInfo[] = [];
  let total = 0;
  do {
    const page = await api.masterConfigurationHistory(
      {
        master_id: masterId,
        skip,
        limit: Math.min(historyRequestLimit, pageSize - data.length),
      },
      { signal }
    );
    total = page.total;
    // New revisions at the head can shift the next slice of the descending history.
    const lastRevision = data.at(-1)?.revision;
    skip += page.data.length;
    const older = page.data.filter(
      (row) => lastRevision === undefined || row.revision < lastRevision
    );
    if (!older.length) break;
    data.push(...older);
  } while (!signal.aborted && data.length < pageSize && skip < total);
  return { data, total };
}
