import type { ConfigurationRevisionInfo, MastersApi } from "@saltbox/saltbox-core-api-client";
import type { PaginationState } from "@tanstack/react-table";

// FastTable offers 1,000 items per page. Core accepts up to 100 revisions per request.
const historyRequestLimit = 100;

export async function fetchHistoryPage(
  api: Pick<MastersApi, "masterConfigurationHistory">,
  masterId: string,
  { pageIndex, pageSize }: PaginationState,
  signal: AbortSignal,
  snapshotTotal?: number
) {
  let skip = pageIndex * pageSize;
  const data: ConfigurationRevisionInfo[] = [];
  let total = snapshotTotal;
  let shift = 0;
  do {
    const page = await api.masterConfigurationHistory(
      {
        master_id: masterId,
        skip,
        limit: Math.min(historyRequestLimit, pageSize - data.length),
      },
      { signal }
    );
    // Keep offsets relative to the head seen on the first page, including across chunks.
    total ??= page.total;
    const added = Math.max(0, page.total - total);
    data.push(...page.data.slice(Math.max(0, added - shift)));
    if (!page.data.length) break;
    shift = added;
    skip = pageIndex * pageSize + data.length + shift;
  } while (!signal.aborted && data.length < pageSize && skip < total + shift);
  return { data, total };
}
