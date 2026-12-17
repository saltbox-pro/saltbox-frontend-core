import type {
  ConfigurationRevisionInfo,
  MasterConfigurationHistoryRequest,
} from "@saltbox/saltbox-core-api-client";

import { fetchHistoryPage } from "./configuration-history";

function revisions(total: number) {
  const items: ConfigurationRevisionInfo[] = Array.from({ length: total }, (_, index) => ({
    revision: total - index,
    confirmed_at: "2026-12-13T12:41:00Z",
    changes: [],
  }));
  return jest.fn(async ({ skip = 0, limit = 10 }: MasterConfigurationHistoryRequest) => ({
    total,
    data: items.slice(skip, skip + limit),
  }));
}

it("requests the selected page of revisions without using the number of change rows", async () => {
  const masterConfigurationHistory = revisions(28);
  const { data, total } = await fetchHistoryPage(
    { masterConfigurationHistory },
    "lab",
    { pageIndex: 2, pageSize: 10 },
    new AbortController().signal
  );
  expect(data.map((item) => item.revision)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
  expect(total).toBe(28);
  expect(masterConfigurationHistory).toHaveBeenCalledTimes(1);
});

it("respects the Core request limit for the largest FastTable page", async () => {
  const masterConfigurationHistory = revisions(1217);
  const { data, total } = await fetchHistoryPage(
    { masterConfigurationHistory },
    "lab",
    { pageIndex: 1, pageSize: 1000 },
    new AbortController().signal
  );
  expect(total).toBe(1217);
  expect(data.map((row) => row.revision)).toEqual(Array.from({ length: 217 }, (_, i) => 217 - i));
  expect(
    masterConfigurationHistory.mock.calls.map(([params]) => [params.skip, params.limit])
  ).toEqual([
    [1000, 100],
    [1100, 100],
    [1200, 100],
  ]);
});

it("stops fetching when the user leaves history", async () => {
  const request = new AbortController();
  const masterConfigurationHistory = revisions(300);
  const result = fetchHistoryPage(
    { masterConfigurationHistory },
    "lab",
    { pageIndex: 0, pageSize: 1000 },
    request.signal
  );
  request.abort();
  await result;
  expect(masterConfigurationHistory).toHaveBeenCalledTimes(1);
});

it("keeps revisions unique when a new one arrives between requests", async () => {
  const initial = revisions(120);
  const updated = revisions(121);
  const masterConfigurationHistory = jest.fn((params: MasterConfigurationHistoryRequest) =>
    params.skip === 0 ? initial(params) : updated(params)
  );
  const { data } = await fetchHistoryPage(
    { masterConfigurationHistory },
    "lab",
    { pageIndex: 0, pageSize: 1000 },
    new AbortController().signal
  );
  expect(data.map((row) => row.revision)).toEqual(Array.from({ length: 120 }, (_, i) => 120 - i));
});

it("keeps the first page boundary when revisions arrive before the next page", async () => {
  const { data, total } = await fetchHistoryPage(
    { masterConfigurationHistory: revisions(251) },
    "lab",
    { pageIndex: 1, pageSize: 10 },
    new AbortController().signal,
    250
  );
  expect(total).toBe(250);
  expect(data.map((row) => row.revision)).toEqual([
    240, 239, 238, 237, 236, 235, 234, 233, 232, 231,
  ]);
});
