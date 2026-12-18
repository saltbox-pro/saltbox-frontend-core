import { JobStore } from "./job-store";

const mockJobRetrieve = jest.fn();
const mockJobReturnsList = jest.fn();
const mockJobReturnData = jest.fn();

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    jobsApi: {
      jobRetrieve: () => mockJobRetrieve(),
      jobReturnsList: () => mockJobReturnsList(),
      jobReturnData: () => mockJobReturnData(),
    },
  },
}));

it("invalidates only results whose status changed on list refresh", async () => {
  const store = new JobStore();
  const waiting = { id: "first", status: "waiting" };
  const completed = { id: "second", status: "success" };
  mockJobReturnsList
    .mockResolvedValueOnce({ data: [waiting, completed], total: 2 })
    .mockResolvedValueOnce({ data: [completed, { ...waiting, status: "success" }], total: 2 });
  mockJobReturnData
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce("unchanged")
    .mockResolvedValueOnce("ready");

  await store.loadJobReturns();
  await store.loadJobReturnData(waiting.id);
  await store.loadJobReturnData(completed.id);
  await store.loadJobReturns();

  expect(store.isJobReturnDataStale(waiting.id)).toBe(true);
  expect(store.getJobReturnData(waiting.id)).toBeUndefined();
  expect(store.isJobReturnDataStale(completed.id)).toBe(false);
  expect(store.getJobReturnData(completed.id)).toBe("unchanged");

  await store.loadJobReturnData(waiting.id);
  expect(store.getJobReturnData(waiting.id)).toBe("ready");
  expect(store.isJobReturnDataStale(waiting.id)).toBe(false);
});

it("stops the timer at the launch error even when the job never started on the master", async () => {
  const store = new JobStore();
  store.jobId = "job";
  const created = "2026-12-15T10:00:00Z";
  mockJobRetrieve.mockResolvedValueOnce({
    id: "job",
    status: "starting",
    created,
    modified: created,
    ttl: 60,
  });
  mockJobReturnsList.mockResolvedValueOnce({ data: [], total: 0 });

  await store.jobLoad.run();
  expect(store.jobStartTimestamp).toEqual(new Date(created));
  expect(store.isJobComplete).toBe(false);
  expect(store.actualJobDuration).toBeNull();

  store.updateFromJobs([
    { ...store.job, status: "launch_error", modified: "2026-12-15T10:01:02Z" },
  ]);
  expect(store.isJobComplete).toBe(true);
  expect(store.actualJobDuration).toBe(62);
});

it("measures time from creation and reflects late updates after timeout", async () => {
  const store = new JobStore();
  store.jobId = "job";
  mockJobRetrieve.mockResolvedValueOnce({
    id: "job",
    status: "running",
    stamp: "2026-12-15T10:00:00Z",
    created: "2026-12-15T09:59:58Z",
    modified: "2026-12-15T10:00:02Z",
    ttl: 30,
    minions_count: { total: 2, success: 1, waiting: 1 },
  });
  mockJobReturnsList.mockResolvedValueOnce({
    data: [{ id: "first", status: "success", duration_ms: 2000 }],
    total: 2,
  });

  await store.jobLoad.run();
  expect(store.isJobComplete).toBe(false);
  expect(store.actualJobDuration).toBeNull();

  store.updateFromJobs([
    {
      ...store.job,
      status: "finished",
      modified: "2026-12-15T10:00:31.500Z",
      minions_count: { total: 2, success: 1, timeout: 1, waiting: 0, failed: 0, ignored: 0 },
    },
  ]);
  expect(store.isJobComplete).toBe(true);
  expect(store.actualJobDuration).toBe(33.5);

  store.updateFromJobs([{ ...store.job, modified: "2026-12-15T10:05:00Z" }]);
  expect(store.actualJobDuration).toBe(302);
});

it("uses creation time when all clients timed out and no start stamp is available", async () => {
  const store = new JobStore();
  store.jobId = "job";
  mockJobRetrieve.mockResolvedValueOnce({
    status: "finished",
    created: "2026-12-15T10:00:00Z",
    modified: "2026-12-15T10:01:02Z",
    minions_count: { total: 1, timeout: 1 },
  });
  mockJobReturnsList.mockResolvedValueOnce({ data: [], total: 1 });

  await store.jobLoad.run();
  expect(store.actualJobDuration).toBe(62);
});
