import type {
  MinionPolicyGroupSchema,
  PolicyMinionForPolicySchema,
  PolicyMinionStatusCode,
} from "@saltbox/saltbox-core-api-client";

import { getPolicyWindow } from "./policy-window";

function policy(
  id: string,
  status: PolicyMinionStatusCode,
  finished?: string
): PolicyMinionForPolicySchema {
  return {
    id,
    status,
    obj_id: id,
    created: "2026-03-01T10:00:00Z",
    modified: "2026-03-01T10:00:00Z",
    finished_dt: finished,
    task: { id, created: "2026-03-01T10:00:00Z" },
  };
}

function group(id: string, ...policies: PolicyMinionForPolicySchema[]): MinionPolicyGroupSchema {
  return { target_collection: { id, slug: id, title: id }, policies };
}

describe("getPolicyWindow", () => {
  it("uses completion times above the current policy and Core order across groups below", () => {
    const groups = [
      group(
        "a",
        policy("2", "failed", "2026-03-01T10:02:00Z"),
        policy("1", "success", "2026-03-01T10:01:00Z"),
        policy("3", "success", "2026-03-01T13:03:00+03:00"),
        policy("current", "in_work"),
        policy("z", "blocked")
      ),
      group("b", policy("skip", "unreachable"), policy("b", "pending"), policy("a", "pending")),
    ];
    const { previous, current, upcoming } = getPolicyWindow(groups);
    expect(previous.map((item) => item.policy.id)).toEqual(["2", "3"]);
    expect(current?.policy.id).toBe("current");
    expect(upcoming.map((item) => item.policy.id)).toEqual(["z", "b"]);
    expect(upcoming[1].collection.id).toBe("b");
  });

  it("does not promote waiting policies to running when idle", () => {
    const { previous, current, upcoming } = getPolicyWindow([
      group("a", policy("1", "busy"), policy("2", "pending"), policy("3", "pending")),
    ]);
    expect(previous).toEqual([]);
    expect(current).toBeNull();
    expect(upcoming.map((item) => item.policy.id)).toEqual(["1", "2", "3"]);
  });

  it("does not wrap around to earlier pending policies at the end", () => {
    const result = getPolicyWindow([
      group("a", policy("prior", "pending"), policy("now", "in_work")),
    ]);
    expect(result.previous.map((item) => item.policy.id)).toEqual(["prior"]);
    expect(result.upcoming).toEqual([]);
  });

  it("keeps all results for a short queue with no completion times", () => {
    const result = getPolicyWindow([
      group("a", policy("1", "success"), policy("2", "success"), policy("3", "failed")),
    ]);
    expect(result.previous.map((item) => item.policy.id)).toEqual(["1", "2", "3"]);
    expect(result.current).toBeNull();
    expect(result.upcoming).toEqual([]);
  });

  it("shows a skipped policy as a result and never queues it", () => {
    const result = getPolicyWindow([group("a", policy("x", "unreachable"))]);
    expect(result.previous.map((item) => item.policy.id)).toEqual(["x"]);
    expect(result.upcoming).toEqual([]);
    expect(getPolicyWindow([])).toEqual({ previous: [], current: null, upcoming: [] });
  });

  it.each([
    { done: 0, running: false, ids: [0, 1, 2, 3, 4] },
    { done: 0, running: true, ids: [0, 1, 2, 3, 4] },
    { done: 1, running: true, ids: [0, 1, 2, 3, 4] },
    { done: 4, running: true, ids: [2, 3, 4, 5, 6] },
    { done: 4, running: false, ids: [2, 3, 4, 5, 6] },
    { done: 7, running: true, ids: [4, 5, 6, 7, 8] },
    { done: 8, running: true, ids: [4, 5, 6, 7, 8] },
    { done: 8, running: false, ids: [4, 5, 6, 7, 8] },
    { done: 9, running: false, ids: [4, 5, 6, 7, 8] },
  ])("fills five slots with $done finished and running=$running", ({ done, running, ids }) => {
    const items = Array.from({ length: 9 }, (_, i) =>
      policy(String(i), i < done ? "success" : i === done && running ? "in_work" : "pending")
    );
    const { previous, current, upcoming } = getPolicyWindow([
      group("one", ...items.slice(0, 4)),
      group("two", ...items.slice(4)),
    ]);
    const shown = [...previous, ...(current ? [current] : []), ...upcoming];
    expect(shown.map((item) => Number(item.policy.id))).toEqual(ids);
    expect(current?.policy.id).toBe(running ? String(done) : undefined);
  });
});
