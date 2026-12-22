import type { JobReturnModel } from "@saltbox/saltbox-core-api-client";

import { latestExecution } from "saltbox-core/shared/execution";

import { sortJobReturnsChronologically } from "./chronological-job-return-sort";

export function mergeJobReturn(current: JobReturnModel | undefined, event: JobReturnModel) {
  if (!current) return event;
  return latestExecution(current, {
    ...event,
    status: event.status ?? current.status,
    data: event.data ?? current.data,
  });
}

export function reconcileJobReturns(
  list: JobReturnModel[],
  previous: JobReturnModel[],
  pending: ReadonlyMap<string, JobReturnModel>
) {
  // При равном modified сначала применяем GET, затем события за время запроса.
  const rows = new Map(list.map((item) => [item.id, item]));
  for (const item of previous) {
    const listed = rows.get(item.id);
    if (listed) rows.set(item.id, latestExecution(item, listed));
    else if (pending.has(item.id)) rows.set(item.id, item);
  }
  for (const [id, event] of pending) {
    rows.set(id, mergeJobReturn(rows.get(id), event));
  }
  return sortJobReturnsChronologically([...rows.values()]);
}
