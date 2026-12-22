import { mapBulkStopResult } from "./map-bulk-stop-result";
it("reconciles by id when the response is reordered or incomplete", () => {
  expect(
    mapBulkStopResult(
      ["p", "q", "r", "s"],
      [
        { id: "s", status: "running" },
        { id: "q", status: "stopping" },
        { id: "p", status: "created" },
      ]
    )
  ).toEqual({ succeeded: 1, skipped: 1, failedTaskIds: ["s"], missingTaskIds: ["r"] });
});
