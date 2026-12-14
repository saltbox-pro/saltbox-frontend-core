import { JobStore } from "./job-store";

const mockJobReturnsList = jest.fn();
const mockJobReturnData = jest.fn();

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    jobsApi: {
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
