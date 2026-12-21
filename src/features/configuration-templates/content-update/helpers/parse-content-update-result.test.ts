import { buildExecutionPagePath, resolveExecutionKind } from "saltbox-core/shared/execution";

import {
  parseContentUpdateCheckResult,
  parseContentUpdateApplyResult,
} from "./parse-content-update-result";
it("routes mixed template dependencies by type, including root policies", () => {
  const { dependant_tasks } = parseContentUpdateCheckResult({
    result: {
      token: "preview",
      dependant_tasks: [
        { id: "T", target_query: { active: true } },
        { id: "P", parent_id: null, condition: null },
        { id: "R", parent_id: "P", condition: "any", weight: 0 },
      ],
    },
  });
  expect(
    dependant_tasks.map((row) => buildExecutionPagePath(resolveExecutionKind(row), row.id))
  ).toEqual(["/core/task/T", "/core/policy/P", "/core/policy/R"]);
  expect(parseContentUpdateApplyResult({ stopped_tasks: ["T", "P", "R"] })).toEqual({
    stopped_tasks: ["T", "P", "R"],
  });
});
