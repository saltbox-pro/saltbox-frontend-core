import type {
  CollectionTreeNodeSchema,
  MinionPolicyGroupSchema,
} from "@saltbox/saltbox-core-api-client";

import { buildPolicyTableRows } from "./flatten-policy-groups";
import { groupPoliciesByCollectionLevel } from "./group-policies-by-collection-level";

function makeGroup(
  collection: { id: string; slug: string; title: string },
  policyIds: string[]
): MinionPolicyGroupSchema {
  return {
    target_collection: collection,
    policies: policyIds.map((taskId) => ({
      id: `tm-${taskId}`,
      created: "2026-01-01T00:00:00Z",
      modified: "2026-01-01T00:00:00Z",
      obj_id: taskId,
      status: "pending",
      task: {
        id: taskId,
        description: "",
        created: "2026-01-01T00:00:00Z",
        parent_id: null,
        condition: null,
      },
      task_template: {
        id: `tpl-${taskId}`,
        title: `Policy ${taskId}`,
        name: `policy_${taskId}`,
      },
    })),
  } as MinionPolicyGroupSchema;
}

describe("groupPoliciesByCollectionLevel", () => {
  it("numbers the flat list across collections and restarts each layer block in API order", () => {
    const k = { id: "k", slug: "k", title: "K" };
    const l = { id: "l", slug: "l", title: "L" };
    const group = makeGroup(k, ["P", "Q", "R", "S"]);
    const [, , r, s] = group.policies;
    r.task.parent_id = "P";
    r.task.condition = "only_success";
    r.task.weight = 500;
    s.task.parent_id = "Q";
    s.task.condition = "any";
    s.task.weight = 10;
    const second = makeGroup(l, ["T", "U"]);
    second.policies[1].task.parent_id = "T";
    const groups = [group, second];

    const flat = buildPolicyTableRows(groups);
    const levels = groupPoliciesByCollectionLevel(groups, [{ ...k, children: [l] }]);

    expect(flat).toMatchObject([
      {
        id: "tm-P",
        position: 1,
        children: [{ id: "tm-R", position: 3, policy: { task: { condition: "only_success" } } }],
      },
      {
        id: "tm-Q",
        position: 2,
        children: [{ id: "tm-S", position: 4, policy: { task: { condition: "any" } } }],
      },
      { id: "tm-T", position: 5, children: [{ id: "tm-U", position: 6 }] },
    ]);
    expect(levels[0].blocks[0].rows).toEqual(flat.slice(0, 2));
    expect(levels[1].blocks[0].rows).toMatchObject([
      { id: "tm-T", position: 1, children: [{ id: "tm-U", position: 2 }] },
    ]);
  });

  it("groups blocks by tree depth and keeps API order within a level", () => {
    const tree: CollectionTreeNodeSchema[] = [
      {
        id: "root",
        title: "Root",
        slug: "root",
        children: [
          {
            id: "linux",
            title: "Linux",
            slug: "linux",
            parent_id: "root",
            children: [
              {
                id: "ubuntu",
                title: "Ubuntu",
                slug: "ubuntu",
                parent_id: "linux",
              },
            ],
          },
          {
            id: "windows",
            title: "Windows",
            slug: "windows",
            parent_id: "root",
          },
        ],
      },
    ];

    const groups = [
      makeGroup({ id: "root", slug: "root", title: "Root" }, ["p-root"]),
      makeGroup({ id: "linux", slug: "linux", title: "Linux" }, ["p-linux"]),
      makeGroup({ id: "windows", slug: "windows", title: "Windows" }, ["p-win"]),
      makeGroup({ id: "ubuntu", slug: "ubuntu", title: "Ubuntu" }, ["p-ubuntu"]),
    ];

    const levels = groupPoliciesByCollectionLevel(groups, tree);

    expect(levels.map((level) => level.level)).toEqual([0, 1, 2]);
    expect(levels[0].blocks.map((block) => block.collectionId)).toEqual(["root"]);
    expect(levels[1].blocks.map((block) => block.collectionId)).toEqual(["linux", "windows"]);
    expect(levels[2].blocks.map((block) => block.collectionId)).toEqual(["ubuntu"]);
  });

  it("falls back to level 0 when collection is missing from the tree", () => {
    const groups = [makeGroup({ id: "orphan", slug: "orphan", title: "Orphan" }, ["p-orphan"])];

    const levels = groupPoliciesByCollectionLevel(groups, []);

    expect(levels).toEqual([
      expect.objectContaining({
        level: 0,
        blocks: [expect.objectContaining({ collectionId: "orphan" })],
      }),
    ]);
  });

  it("skips groups without policies", () => {
    const groups = [
      makeGroup({ id: "root", slug: "root", title: "Root" }, []),
      makeGroup({ id: "linux", slug: "linux", title: "Linux" }, ["p-linux"]),
    ];

    const levels = groupPoliciesByCollectionLevel(groups, [
      {
        id: "root",
        title: "Root",
        slug: "root",
        children: [{ id: "linux", title: "Linux", slug: "linux", parent_id: "root" }],
      },
    ]);

    expect(levels).toHaveLength(1);
    expect(levels[0].level).toBe(1);
    expect(levels[0].blocks).toHaveLength(1);
  });
});
